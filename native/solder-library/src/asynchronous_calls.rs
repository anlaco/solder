//! What a reference opened for asynchronous calls keeps (DT-182): the clones of its calls, the outputs of those that ended, and who waits for
//! them; and Wait On Asynchronous Call, as its node calls it (core/compiler/nodes/asynchronous-calls.ts). Start Asynchronous Call asks
//! `ovi_reference_begin` (ovi_references.rs) and leaves the call to the scheduler.
//!
//! Measured: labview-captures/reports/2026-12-31-asynchronous-calls.md. The calls that end are collected in the order in which they end, and a Wait
//! with nothing started waits for ever, as a Wait on Notification does.

use alloc::collections::VecDeque;
use alloc::vec::Vec;

use crate::memory::write_block;
use crate::synchronization_run::{begin_waiting, with_tables, ModuleWaits};
use crate::wait_record::{passed_error, Kept, WaitRecord, DELIVERED, DONE, TIMED_OUT, WAITS};
use crate::waits::{Waiter, Waits, Wake};

const WAIT: &[u8] = b"Wait On Asynchronous Call";

/// LabVIEW's codes (measured).
mod codes {
    pub const TIMED_OUT: i32 = 123;
    pub const INVALID_REFNUM: i32 = 1026;
    pub const OTHER_CONNECTOR: i32 = 1031;
    pub const CLOSED_WHILE_WAITING: i32 = 1039;
    pub const NOT_PREPARED_TO_COLLECT: i32 = 1577;
}

/// What Start Asynchronous Call may do by a reference.
#[derive(Clone, Copy, PartialEq, Eq)]
pub enum Started {
    Never,
    /// "Call and forget": nobody asks for its outputs, and it goes on when the diagram that started it has ended.
    Forgotten,
    /// "Call and collect": Wait On Asynchronous Call gives its outputs.
    Collected,
}

pub struct Prepared {
    pub many_at_once: bool,
    pub started: Started,
    /// The clones that the calls it started have left, for the next ones.
    pub free_clones: Vec<u32>,
    /// The flat bytes of the outputs of each call that ended and nobody has collected.
    ended: VecDeque<Vec<u8>>,
    waiting: VecDeque<Waiter>,
    /// The runs of its calls to collect that ended, whose obtained refnums go with the reference (run_owners.rs).
    pub owners: Vec<u32>,
}

impl Prepared {
    pub fn new(many_at_once: bool, started: Started) -> Self {
        Self { many_at_once, started, free_clones: Vec::new(), ended: VecDeque::new(), waiting: VecDeque::new(), owners: Vec::new() }
    }

    pub fn deliver(&mut self, outputs: &[u8]) {
        if self.started != Started::Collected {
            return;
        }
        while let Some(waiter) = self.waiting.pop_front() {
            if ModuleWaits.claim(waiter) {
                unsafe { write_block(WaitRecord(waiter.record).value_cell(), outputs) };
                ModuleWaits.wake(waiter, Wake::Delivered);
                return;
            }
        }
        self.ended.push_back(outputs.to_vec());
    }

    /// The reference is closed: those that wait by it go on, with an error.
    pub fn let_go_of_waits(&mut self) {
        for waiter in self.waiting.drain(..) {
            if ModuleWaits.claim(waiter) {
                ModuleWaits.wake(waiter, Wake::Released);
            }
        }
    }
}

/// The first step of Wait On Asynchronous Call; `timeout` is its configuration's, in milliseconds.
#[unsafe(no_mangle)]
pub extern "C" fn asynchronous_wait_begin(record: u32, refnum: u32, signature: u32, timeout: i32, incoming: u32, outgoing: u32, timed_out: u32, default_value: u32, chain_index: i32) -> i32 {
    let node = WaitRecord(record);
    node.keep(Kept { error_in: incoming, error_out: outgoing, timed_out, chain: chain_index, variant: 0, default_value });
    node.put_default();
    if passed_error(incoming, outgoing) {
        return DONE;
    }
    let found = with_tables(|tables| match tables.ovis.prepared(refnum) {
        Err(_) if refnum & REFNUM_SLOT != 0 || refnum == 0 => Err(codes::INVALID_REFNUM),
        Ok((its_signature, _)) if its_signature != signature => Err(codes::OTHER_CONNECTOR),
        Ok((_, Some(prepared))) if prepared.started == Started::Collected => match prepared.ended.pop_front() {
            Some(outputs) => {
                node.put_value(&outputs);
                Ok(DONE)
            }
            None if timeout == 0 => Err(codes::TIMED_OUT),
            None => {
                // The node's own wait before this one may have timed out, and nobody took it away then.
                prepared.waiting.retain(|waiter| waiter.record != record);
                prepared.waiting.push_back(begin_waiting(record, timeout));
                Ok(WAITS)
            }
        },
        // A static reference is in no table: it is never prepared.
        _ => Err(codes::NOT_PREPARED_TO_COLLECT),
    });
    match found {
        Ok(DONE) => node.finish(false),
        Ok(_) => return WAITS,
        Err(code) => node.fail(WAIT, code),
    }
    DONE
}

/// The bits of a refnum that a static reference has at 0 (refnum_table.rs, ovi_references.rs).
const REFNUM_SLOT: u32 = 0xffff;

/// The last step: a call has ended, its time has, or the reference was closed.
#[unsafe(no_mangle)]
pub extern "C" fn asynchronous_wait_step(record: u32, how: i32) -> i32 {
    let node = WaitRecord(record);
    match how {
        DELIVERED => node.finish(false),
        TIMED_OUT => node.fail(WAIT, codes::TIMED_OUT),
        _ => node.fail(WAIT, codes::CLOSED_WHILE_WAITING),
    }
    DONE
}
