//! What the functions of queues and notifiers (queue_exports.rs, notifier_exports.rs) share: the record of a node that may
//! wait, which its first step fills and its last one reads, and how they write their outputs.

use alloc::vec::Vec;

use crate::error_out::{has_error, pass_on, pass_warning, source_of, write};
use crate::memory::{block_bytes, write_block};
use crate::notifier_table::News;

/// What a first step answers: the node ended, or its clump waits, registered, and parks on `park_queue`.
pub const DONE: i32 = 0;
pub const WAITS: i32 = 1;

/// How a wait ended: core/compiler/queue-waits.ts QUEUE_WAKE.
pub const DELIVERED: i32 = 1;
pub const TIMED_OUT: i32 = 2;

/// LabVIEW's error codes that queues and notifiers share (measured, reports/2026-12-10-queue-behaviour.md and
/// 2026-12-26-synchronization.md).
pub mod codes {
    /// A refnum that names nothing, or one released.
    pub const INVALID_REFNUM: i32 = 1;
    /// The refnum was released while the node waited by it.
    pub const RELEASED_WHILE_WAITING: i32 = 1122;
    /// An Obtain of a name that does not exist, not to be created.
    pub const NOT_FOUND: i32 = 1100;
    /// An Obtain of a name that exists with another type.
    pub const OTHER_TYPE: i32 = 1094;
}

/// The record of a node that may wait, at its address (core/compiler/nodes/synchronization-emission.ts WAIT_RECORD): the cell
/// of the flat bytes it waits for or inserts, then its inputs and the places of its outputs, kept for its last step.
#[derive(Clone, Copy)]
pub struct WaitRecord(pub u32);

/// What a first step keeps in the record.
pub struct Kept {
    pub error_in: u32,
    pub error_out: u32,
    pub timed_out: u32,
    pub chain: i32,
    /// Which of the functions that share these steps the node is.
    pub variant: u32,
    /// The cell of the flat bytes the node gives when the wait brings none.
    pub default_value: u32,
}

impl WaitRecord {
    const VALUE_CELL: u32 = 0;
    const ERROR_IN: u32 = 4;
    const ERROR_OUT: u32 = 8;
    const TIMED_OUT: u32 = 12;
    const CHAIN: u32 = 16;
    const VARIANT: u32 = 20;
    const DEFAULT_VALUE: u32 = 24;
    /// Of a wait on several notifiers: the cell of the flat list of their refnums, those wired and then those answered.
    const REFNUMS_CELL: u32 = 28;

    fn get(self, offset: u32) -> u32 {
        unsafe { *((self.0 + offset) as *const u32) }
    }
    pub fn keep(self, kept: Kept) {
        let Kept { error_in, error_out, timed_out, chain, variant, default_value } = kept;
        for (offset, value) in [(Self::ERROR_IN, error_in), (Self::ERROR_OUT, error_out), (Self::TIMED_OUT, timed_out), (Self::CHAIN, chain as u32), (Self::VARIANT, variant), (Self::DEFAULT_VALUE, default_value)] {
            store_word(self.0 + offset, value);
        }
    }
    pub fn variant(self) -> u32 {
        self.get(Self::VARIANT)
    }
    pub fn value_cell(self) -> u32 {
        self.0 + Self::VALUE_CELL
    }
    pub fn refnums_cell(self) -> u32 {
        self.0 + Self::REFNUMS_CELL
    }
    /// The flat bytes of the element or notification in the record.
    pub fn value(self) -> Vec<u8> {
        unsafe { block_bytes(self.value_cell()) }.to_vec()
    }
    pub fn put_value(self, bytes: &[u8]) {
        unsafe { write_block(self.value_cell(), bytes) };
    }
    pub fn put_default(self) {
        unsafe { write_block(self.value_cell(), block_bytes(self.get(Self::DEFAULT_VALUE))) };
    }
    pub fn set_timed_out(self, timed_out: bool) {
        store_word(self.get(Self::TIMED_OUT), timed_out as u32);
    }
    /// The node's outputs when the operation ended without an error, timed out or not.
    pub fn finish(self, timed_out: bool) {
        self.set_timed_out(timed_out);
        unsafe { pass_warning(self.get(Self::ERROR_OUT), self.get(Self::ERROR_IN)) };
    }
    /// An error of the object waited on: timed out? is TRUE with it (measured for a refnum that names nothing and for one
    /// released while the node waited, reports/2026-12-10-queue-behaviour.md §5, §8, and 2026-12-26-synchronization.md).
    pub fn fail(self, function: &[u8], code: i32) {
        self.set_timed_out(true);
        raise(self.get(Self::ERROR_OUT), function, code, self.get(Self::CHAIN) as i32);
    }
}

pub fn store_word(place: u32, value: u32) {
    unsafe { *(place as *mut u32) = value };
}

/// Writes an error of `code` from `function` into `error_out`.
pub fn raise(error_out: u32, function: &[u8], code: i32, chain: i32) {
    unsafe { write(error_out, true, code, &source_of(function, None, chain)) };
}

/// An error in passes on and the function does nothing (measured for every function but the two that release).
pub fn passed_error(error_in: u32, error_out: u32) -> bool {
    let has = unsafe { has_error(error_in) };
    if has {
        unsafe { pass_on(error_out, error_in) };
    }
    has
}

/// A list of flat values as core/compiler/flat-values.ts `unflattenListFrom` reads it: the count, then each.
pub fn flat_list<Element: AsRef<[u8]>>(elements: &[Element]) -> Vec<u8> {
    let mut list = (elements.len() as u32).to_le_bytes().to_vec();
    for element in elements {
        list.extend_from_slice(element.as_ref());
    }
    list
}

/// A notifier Wait's answer, into its record: the notification, or for a wait on several the lists of refnums and of
/// notifications. Nothing changes a wait on one that found no news, which holds the default already.
pub fn put_news(node: WaitRecord, news: &[News]) {
    if node.variant() & SEVERAL != 0 {
        let refnums: Vec<[u8; 4]> = news.iter().map(|one| one.refnum.to_le_bytes()).collect();
        let notifications: Vec<&[u8]> = news.iter().map(|one| one.notification.as_slice()).collect();
        unsafe { write_block(node.refnums_cell(), &flat_list(&refnums)) };
        node.put_value(&flat_list(&notifications));
    } else if let Some(one) = news.first() {
        node.put_value(&one.notification);
    }
}

/// The bits of a notifier Wait's variant (core/compiler/nodes/notifiers.ts WAIT_KIND).
pub const SEVERAL: u32 = 1;
pub const WITH_HISTORY: u32 = 2;
