//! The nine functions of Queue Operations (DT-130) as the compiled node calls them (core/compiler/nodes/queues.mjs):
//! each takes its inputs and the places of its outputs, and composes its error out (error_out.rs). Enqueue, Dequeue and
//! Preview may wait: their `_begin` answers WAITS after registering the clump, which then parks on `park_queue`, and
//! their `_step` takes how the wait ended (QUEUE_WAKE). Error codes and behaviour are LabVIEW's as measured
//! (labview-captures/reports/2026-12-10-queue-behaviour.md).

use alloc::vec::Vec;

use crate::error_out::{has_error, pass_on, pass_warning, source_of, write};
use crate::memory::{block_bytes, write_block};
use crate::queue_run::{begin_waiting, element, flat_list, put_element, with_table, ModuleWaits};
use crate::queue_table::{InvalidRefnum, ObtainError, Removal};

const DONE: i32 = 0;
const WAITS: i32 = 1;
const NO_TIMEOUT: i32 = -1;

/// How a wait ended: core/compiler/queue-waits.mjs QUEUE_WAKE.
const DELIVERED: i32 = 1;
const TIMED_OUT: i32 = 2;

/// LabVIEW's error codes of the queue functions (measured, see the module's report).
mod codes {
    /// A refnum that names no queue, or one released.
    pub const INVALID_REFNUM: i32 = 1;
    /// The queue was destroyed while the node waited on it.
    pub const RELEASED_WHILE_WAITING: i32 = 1122;
    /// Obtain Queue of a name that does not exist, not to be created.
    pub const NOT_FOUND: i32 = 1100;
    /// Obtain Queue of a name that exists with another element type.
    pub const OTHER_TYPE: i32 = 1094;
    /// Obtain Queue with max queue size 0 (a negative size is no limit, and is reported as given).
    pub const ZERO_SIZE: i32 = 1548;
}

const OBTAIN: &[u8] = b"Obtain Queue";
const ENQUEUE: &[u8] = b"Enqueue Element";
const ENQUEUE_AT_FRONT: &[u8] = b"Enqueue Element At Opposite End";
const LOSSY: &[u8] = b"Lossy Enqueue Element";
const DEQUEUE: &[u8] = b"Dequeue Element";
const PREVIEW: &[u8] = b"Preview Queue Element";
const FLUSH: &[u8] = b"Flush Queue";
const STATUS: &[u8] = b"Get Queue Status";
const RELEASE: &[u8] = b"Release Queue";

/// A waiting function's record after its element cell: its inputs and the places of its outputs, kept for its step.
#[derive(Clone, Copy)]
struct Record(u32);

impl Record {
    const ERROR_IN: u32 = 4;
    const ERROR_OUT: u32 = 8;
    const TIMED_OUT: u32 = 12;
    const CHAIN: u32 = 16;
    const VARIANT: u32 = 20;
    const DEFAULT_ELEMENT: u32 = 24;

    fn get(self, offset: u32) -> u32 {
        unsafe { *((self.0 + offset) as *const u32) }
    }
    fn set(self, offset: u32, value: u32) {
        unsafe { *((self.0 + offset) as *mut u32) = value };
    }
    fn keep(self, error_in: u32, error_out: u32, timed_out: u32, chain: i32, variant: bool, default_element: u32) {
        for (offset, value) in [(Self::ERROR_IN, error_in), (Self::ERROR_OUT, error_out), (Self::TIMED_OUT, timed_out), (Self::CHAIN, chain as u32), (Self::VARIANT, variant as u32), (Self::DEFAULT_ELEMENT, default_element)] {
            self.set(offset, value);
        }
    }
    /// The node's outputs when the operation ended without an error, timed out or not.
    fn finish(self, timed_out: bool) {
        self.set_timed_out(timed_out);
        unsafe { pass_warning(self.get(Self::ERROR_OUT), self.get(Self::ERROR_IN)) };
    }
    fn set_timed_out(self, timed_out: bool) {
        unsafe { *(self.get(Self::TIMED_OUT) as *mut u32) = timed_out as u32 };
    }
    fn default_element(self) -> Vec<u8> {
        unsafe { block_bytes(self.get(Self::DEFAULT_ELEMENT)) }.to_vec()
    }
    /// An error of the queue: timed out? is TRUE with it (measured for a refnum that names no queue and for a queue
    /// released while the node waited, reports/2026-12-10-queue-behaviour.md §5, §8).
    fn fail(self, function: &[u8], code: i32) {
        self.set_timed_out(true);
        unsafe { write(self.get(Self::ERROR_OUT), true, code, &source_of(function, None, self.get(Self::CHAIN) as i32)) };
    }
}

fn store_word(place: u32, value: u32) {
    unsafe { *(place as *mut u32) = value };
}

/// Writes an error of `code` from `function` into `error_out`.
fn raise(error_out: u32, function: &[u8], code: i32, chain: i32) {
    unsafe { write(error_out, true, code, &source_of(function, None, chain)) };
}

/// An error in passes on and the function does nothing (measured for every queue function but Release Queue).
fn passed_error(error_in: u32, error_out: u32) -> bool {
    let has = unsafe { has_error(error_in) };
    if has {
        unsafe { pass_on(error_out, error_in) };
    }
    has
}

#[unsafe(no_mangle)]
pub extern "C" fn queue_obtain(name_cell: u32, element_type: u32, create: i32, error_in: u32, max_size: i32, refnum_place: u32, created_place: u32, error_out: u32, chain: i32) {
    store_word(refnum_place, 0);
    store_word(created_place, 0);
    if passed_error(error_in, error_out) {
        return;
    }
    if max_size == 0 {
        return raise(error_out, OBTAIN, codes::ZERO_SIZE, chain);
    }
    let name = unsafe { block_bytes(name_cell) };
    match with_table(|table| table.obtain(name, element_type, max_size, create != 0)) {
        Ok((refnum, created)) => {
            store_word(refnum_place, refnum);
            store_word(created_place, created as u32);
            unsafe { pass_warning(error_out, error_in) };
        }
        Err(ObtainError::NotFound) => raise(error_out, OBTAIN, codes::NOT_FOUND, chain),
        Err(ObtainError::OtherType) => raise(error_out, OBTAIN, codes::OTHER_TYPE, chain),
    }
}

/// How a function that may wait ends its first step.
enum Outcome {
    Done,
    Removed(Vec<u8>),
    TimedOut,
    Waits,
}

/// Ends a first step: its outputs written, or WAITS.
fn conclude(node: Record, record: u32, function: &[u8], outcome: Result<Outcome, InvalidRefnum>) -> i32 {
    match outcome {
        Ok(Outcome::Waits) => return WAITS,
        Ok(Outcome::Done) => node.finish(false),
        Ok(Outcome::Removed(bytes)) => {
            put_element(record, &bytes);
            node.finish(false);
        }
        Ok(Outcome::TimedOut) => node.finish(true),
        Err(InvalidRefnum) => node.fail(function, codes::INVALID_REFNUM),
    }
    DONE
}

/// Enqueue Element, or At Opposite End: the element's flat bytes are in the record.
#[unsafe(no_mangle)]
pub extern "C" fn queue_enqueue_begin(record: u32, refnum: u32, timeout: i32, error_in: u32, timed_out: u32, error_out: u32, at_front: i32, chain: i32) -> i32 {
    let (node, at_front) = (Record(record), at_front != 0);
    node.keep(error_in, error_out, timed_out, chain, at_front, 0);
    if passed_error(error_in, error_out) {
        node.set_timed_out(false);
        return DONE;
    }
    let outcome = with_table(|table| {
        if table.enqueue(refnum, element(record), at_front, &mut ModuleWaits)? {
            return Ok(Outcome::Done);
        }
        if timeout == 0 {
            return Ok(Outcome::TimedOut);
        }
        table.wait_to_insert(refnum, begin_waiting(record, timeout.max(NO_TIMEOUT)), at_front)?;
        Ok(Outcome::Waits)
    });
    conclude(node, record, if at_front { ENQUEUE_AT_FRONT } else { ENQUEUE }, outcome)
}

#[unsafe(no_mangle)]
pub extern "C" fn queue_enqueue_step(record: u32, how: i32) -> i32 {
    let node = Record(record);
    let function = if node.get(Record::VARIANT) != 0 { ENQUEUE_AT_FRONT } else { ENQUEUE };
    end_wait(node, how, function);
    DONE
}

/// Dequeue Element, or Preview Queue Element: the element's flat bytes go into the record, the default when none.
#[unsafe(no_mangle)]
pub extern "C" fn queue_remove_begin(record: u32, refnum: u32, timeout: i32, error_in: u32, timed_out: u32, error_out: u32, preview: i32, default_element: u32, chain: i32) -> i32 {
    let (node, preview) = (Record(record), preview != 0);
    node.keep(error_in, error_out, timed_out, chain, preview, default_element);
    put_element(record, &node.default_element());
    if passed_error(error_in, error_out) {
        node.set_timed_out(false);
        return DONE;
    }
    let outcome = with_table(|table| match table.remove(refnum, preview, &mut ModuleWaits)? {
        Removal::Element(bytes) => Ok(Outcome::Removed(bytes)),
        Removal::Empty if timeout == 0 => Ok(Outcome::TimedOut),
        Removal::Empty => {
            table.wait_to_remove(refnum, begin_waiting(record, timeout.max(NO_TIMEOUT)), preview)?;
            Ok(Outcome::Waits)
        }
    });
    conclude(node, record, if preview { PREVIEW } else { DEQUEUE }, outcome)
}

#[unsafe(no_mangle)]
pub extern "C" fn queue_remove_step(record: u32, how: i32) -> i32 {
    let node = Record(record);
    let function = if node.get(Record::VARIANT) != 0 { PREVIEW } else { DEQUEUE };
    if how != DELIVERED {
        put_element(record, &node.default_element());
    }
    end_wait(node, how, function);
    DONE
}

/// The outputs of a node whose wait ended: delivered, timed out (its waiter leaves the queue), or its queue destroyed.
fn end_wait(node: Record, how: i32, function: &[u8]) {
    match how {
        DELIVERED => node.finish(false),
        TIMED_OUT => {
            with_table(|table| table.forget(node.0));
            node.finish(true);
        }
        _ => node.fail(function, codes::RELEASED_WHILE_WAITING),
    }
}

/// Lossy Enqueue Element: the element's flat bytes are in the record; the overflow element's go into `overflow_cell`.
#[unsafe(no_mangle)]
pub extern "C" fn queue_lossy(record: u32, refnum: u32, error_in: u32, overflow_cell: u32, overflowed: u32, error_out: u32, default_element: u32, chain: i32) {
    unsafe { write_block(overflow_cell, block_bytes(default_element)) };
    store_word(overflowed, 0);
    if passed_error(error_in, error_out) {
        return;
    }
    match with_table(|table| table.enqueue_lossy(refnum, element(record), &mut ModuleWaits)) {
        Ok(overflow) => {
            if let Some(bytes) = overflow {
                unsafe { write_block(overflow_cell, &bytes) };
                store_word(overflowed, 1);
            }
            unsafe { pass_warning(error_out, error_in) };
        }
        Err(InvalidRefnum) => raise(error_out, LOSSY, codes::INVALID_REFNUM, chain),
    }
}

/// Flush Queue: the elements taken out, as a list, into `remaining_cell`.
#[unsafe(no_mangle)]
pub extern "C" fn queue_flush(refnum: u32, error_in: u32, remaining_cell: u32, error_out: u32, chain: i32) {
    unsafe { write_block(remaining_cell, &flat_list(&[])) };
    if passed_error(error_in, error_out) {
        return;
    }
    match with_table(|table| table.flush(refnum, &mut ModuleWaits)) {
        Ok(elements) => {
            unsafe { write_block(remaining_cell, &flat_list(&elements)) };
            unsafe { pass_warning(error_out, error_in) };
        }
        Err(InvalidRefnum) => raise(error_out, FLUSH, codes::INVALID_REFNUM, chain),
    }
}

/// Get Queue Status's places: max queue size, elements (a list), queue name, # elements, # pending remove and insert.
#[unsafe(no_mangle)]
pub extern "C" fn queue_status(refnum: u32, return_elements: i32, error_in: u32, places: u32, elements_cell: u32, name_cell: u32, error_out: u32, chain: i32) {
    const MAX_SIZE: u32 = 0;
    const COUNT: u32 = 4;
    const PENDING_REMOVE: u32 = 8;
    const PENDING_INSERT: u32 = 12;
    for offset in [MAX_SIZE, COUNT, PENDING_REMOVE, PENDING_INSERT] {
        store_word(places + offset, 0);
    }
    unsafe { write_block(elements_cell, &flat_list(&[])) };
    unsafe { write_block(name_cell, &[]) };
    if passed_error(error_in, error_out) {
        return;
    }
    let answer = with_table(|table| table.status(refnum, return_elements != 0).map(|(status, elements, name)| (status, flat_list(&elements), name.to_vec())));
    match answer {
        Ok((status, elements, name)) => {
            store_word(places + MAX_SIZE, status.max_size as u32);
            store_word(places + COUNT, status.count as u32);
            store_word(places + PENDING_REMOVE, status.pending_remove as u32);
            store_word(places + PENDING_INSERT, status.pending_insert as u32);
            unsafe { write_block(elements_cell, &elements) };
            unsafe { write_block(name_cell, &name) };
            unsafe { pass_warning(error_out, error_in) };
        }
        Err(InvalidRefnum) => raise(error_out, STATUS, codes::INVALID_REFNUM, chain),
    }
}

/// Release Queue: the queue's name and, when the queue went, its elements as a list. It releases even with an error in,
/// which passes on unchanged (measured, reports/2026-12-10-queue-behaviour.md §6).
#[unsafe(no_mangle)]
pub extern "C" fn queue_release(refnum: u32, force: i32, error_in: u32, name_cell: u32, remaining_cell: u32, error_out: u32, chain: i32) {
    unsafe { write_block(name_cell, &[]) };
    unsafe { write_block(remaining_cell, &flat_list(&[])) };
    let incoming_error = unsafe { has_error(error_in) };
    match with_table(|table| table.release(refnum, force != 0, &mut ModuleWaits)) {
        Ok((name, elements)) => {
            unsafe { write_block(name_cell, &name) };
            unsafe { write_block(remaining_cell, &flat_list(&elements)) };
            unsafe { pass_warning(error_out, error_in) };
        }
        Err(InvalidRefnum) if !incoming_error => raise(error_out, RELEASE, codes::INVALID_REFNUM, chain),
        Err(InvalidRefnum) => {}
    }
    if incoming_error {
        unsafe { pass_on(error_out, error_in) };
    }
}
