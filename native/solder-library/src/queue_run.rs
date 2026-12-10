//! The queue table of the Run (queue_table.rs) inside the module (DT-130): where it is kept, its lock, and the
//! scheduler's functions a wait goes through (core/compiler/queue-waits.mjs). A queue node's record (core/compiler/
//! nodes/queues.mjs) holds the cell of its element's flat bytes, which a waiter on the other side of the queue reads or
//! writes.

use alloc::boxed::Box;
use alloc::vec::Vec;

use crate::memory::{block_bytes, write_block};
use crate::queue_table::{QueueTable, Waiter, Waits, Wake};

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    fn lock(address: u32);
    fn unlock(address: u32);
    fn begin_wait(timeout_ms: i32) -> u32;
    fn claim_wait(clump: u32, ticket: u32) -> i32;
    fn wake_wait(clump: u32, how: i32);
    fn current_clump() -> u32;
}

/// `SCHEDULER + HEADER.queueLock`, `.queueTable` and `.runGeneration` (core/compiler/pool-scheduler.mjs).
const SCHEDULER: usize = 144;
const QUEUE_LOCK: usize = SCHEDULER + 136;
const QUEUE_TABLE: usize = SCHEDULER + 140;
const RUN_GENERATION: usize = SCHEDULER + 144;

/// A queue node's record: the cell of its element's flat bytes (core/compiler/nodes/queues.mjs `QUEUE_RECORD`).
pub const ELEMENT_CELL: u32 = 0;

/// The table of one Run: the memory is kept from one Run to the next (core/runtime/runtime.mjs restoreState), and with
/// it the table of the last, which the first queue function of a new Run lets go of, as LabVIEW's queues end with the
/// Run that obtained them.
struct TableOfRun {
    generation: u32,
    table: QueueTable,
}

/// Runs `operation` on the Run's queue table, under its lock.
pub fn with_table<T>(operation: impl FnOnce(&mut QueueTable) -> T) -> T {
    unsafe { lock(QUEUE_LOCK as u32) };
    let table = unsafe { table_of_this_run() };
    let result = operation(&mut table.table);
    unsafe { unlock(QUEUE_LOCK as u32) };
    result
}

unsafe fn table_of_this_run() -> &'static mut TableOfRun {
    let held = QUEUE_TABLE as *mut *mut TableOfRun;
    let generation = unsafe { *(RUN_GENERATION as *const u32) };
    let current = unsafe { *held };
    if !current.is_null() && unsafe { (*current).generation } == generation {
        return unsafe { &mut *current };
    }
    if !current.is_null() {
        drop(unsafe { Box::from_raw(current) });
    }
    let fresh = Box::into_raw(Box::new(TableOfRun { generation, table: QueueTable::new() }));
    unsafe { *held = fresh };
    unsafe { &mut *fresh }
}

/// The scheduler's functions in the module.
pub struct ModuleWaits;

impl Waits for ModuleWaits {
    fn claim(&mut self, waiter: Waiter) -> bool {
        unsafe { claim_wait(waiter.clump, waiter.ticket) != 0 }
    }
    fn wake(&mut self, waiter: Waiter, how: Wake) {
        unsafe { wake_wait(waiter.clump, how as i32) };
    }
    fn deliver(&mut self, waiter: Waiter, element: &[u8]) {
        unsafe { write_block(waiter.record + ELEMENT_CELL, element) };
    }
    fn element_of(&mut self, waiter: Waiter) -> Vec<u8> {
        unsafe { block_bytes(waiter.record + ELEMENT_CELL) }.to_vec()
    }
}

/// The calling clump begins a wait with its record and timeout (-1 for none): its waiter, to register under the same
/// lock in which its queue was found empty or full.
pub fn begin_waiting(record: u32, timeout_ms: i32) -> Waiter {
    let ticket = unsafe { begin_wait(timeout_ms) };
    Waiter { clump: unsafe { current_clump() }, ticket, record }
}

/// The element's flat bytes in the record.
pub fn element(record: u32) -> Vec<u8> {
    unsafe { block_bytes(record + ELEMENT_CELL) }.to_vec()
}

/// Writes `bytes` as the record's element.
pub fn put_element(record: u32, bytes: &[u8]) {
    unsafe { write_block(record + ELEMENT_CELL, bytes) };
}

/// A list of flat values as core/compiler/flat-values.mjs `unflattenListFrom` reads it: the count, then each.
pub fn flat_list(elements: &[Vec<u8>]) -> Vec<u8> {
    let mut list = (elements.len() as u32).to_le_bytes().to_vec();
    for element in elements {
        list.extend_from_slice(element);
    }
    list
}
