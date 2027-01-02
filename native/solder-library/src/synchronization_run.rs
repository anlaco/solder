//! The queues, the notifiers and the occurrences of the Run (queue_table.rs, notifier_table.rs, occurrence_table.rs) inside the module (DT-130, DT-170): where their
//! tables are kept, the one lock they share, and the scheduler's functions a wait goes through (core/compiler/queue-waits.ts).

use alloc::boxed::Box;
use alloc::vec::Vec;

use crate::memory::{block_bytes, write_block};
use crate::notifier_table::{News, NotificationWaits, NotifierTable};
use crate::occurrence_table::OccurrenceTable;
use crate::ovi_references::OpenedReferences;
use crate::queue_table::{ElementWaits, QueueTable};
use crate::wait_record::{put_news, WaitRecord};
use crate::waits::{Waiter, Waits, Wake};

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    fn lock(address: u32);
    fn unlock(address: u32);
    fn begin_wait(timeout_ms: i32) -> u32;
    fn claim_wait(clump: u32, ticket: u32) -> i32;
    fn wake_wait(clump: u32, how: i32);
    fn current_clump() -> u32;
    #[link_name = "current_owner"]
    fn owner_of_the_clump() -> u32;
}

/// `SCHEDULER + HEADER.synchronizationLock`, `.synchronizationTables` and `.runGeneration` (core/compiler/scheduler-layout.ts).
const SCHEDULER: usize = 144;
const LOCK: usize = SCHEDULER + 136;
const TABLES: usize = SCHEDULER + 140;
const RUN_GENERATION: usize = SCHEDULER + 144;

const NO_TIMEOUT: i32 = -1;

/// The tables of one Run: the memory is kept from one Run to the next (core/runtime/runtime.mjs restoreState), and with
/// it the tables of the last, which the first of these functions in a new Run lets go of, as LabVIEW's queues and
/// notifiers end with the Run that obtained them.
#[derive(Default)]
pub struct TablesOfRun {
    generation: u32,
    pub queues: QueueTable,
    pub notifiers: NotifierTable,
    pub occurrences: OccurrenceTable,
    pub ovis: OpenedReferences,
    /// How many runs of the program have been owners of what they obtain (run_owners.rs).
    pub owners: u32,
}

impl TablesOfRun {
    fn of_next_run(self, generation: u32) -> Self {
        Self { generation, queues: self.queues.of_next_run(), notifiers: self.notifiers.of_next_run(), occurrences: self.occurrences.of_next_run(), ovis: self.ovis.of_next_run(), owners: 0 }
    }
}

/// Runs `operation` on the Run's tables, under their lock.
pub fn with_tables<T>(operation: impl FnOnce(&mut TablesOfRun) -> T) -> T {
    unsafe { lock(LOCK as u32) };
    let result = operation(unsafe { tables_of_this_run() });
    unsafe { unlock(LOCK as u32) };
    result
}

/// The run that owns what the calling clump obtains (core/compiler/pool-scheduler.ts, DT-190).
pub fn current_owner() -> u32 {
    unsafe { owner_of_the_clump() }
}

/// The number of the Run (scheduler-layout.ts).
pub fn run_generation() -> u32 {
    unsafe { *(RUN_GENERATION as *const u32) }
}

unsafe fn tables_of_this_run() -> &'static mut TablesOfRun {
    let held = TABLES as *mut *mut TablesOfRun;
    let generation = run_generation();
    let current = unsafe { *held };
    if !current.is_null() && unsafe { (*current).generation } == generation {
        return unsafe { &mut *current };
    }
    let last = if current.is_null() { TablesOfRun::default() } else { *unsafe { Box::from_raw(current) } };
    let fresh = Box::into_raw(Box::new(last.of_next_run(generation)));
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
}

impl ElementWaits for ModuleWaits {
    fn deliver(&mut self, waiter: Waiter, element: &[u8]) {
        unsafe { write_block(WaitRecord(waiter.record).value_cell(), element) };
    }
    fn element_of(&mut self, waiter: Waiter) -> Vec<u8> {
        unsafe { block_bytes(WaitRecord(waiter.record).value_cell()) }.to_vec()
    }
}

impl NotificationWaits for ModuleWaits {
    fn deliver(&mut self, waiter: Waiter, news: &News) {
        put_news(WaitRecord(waiter.record), core::slice::from_ref(news));
    }
}

/// The calling clump begins a wait with its record and timeout (a negative one for none, as measured): its waiter, to
/// register under the same lock in which it was found that it must wait.
pub fn begin_waiting(record: u32, timeout_ms: i32) -> Waiter {
    let ticket = unsafe { begin_wait(timeout_ms.max(NO_TIMEOUT)) };
    Waiter { clump: unsafe { current_clump() }, ticket, record }
}
