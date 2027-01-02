//! The Run's events (event_table.rs) inside the module (DT-146): where they are kept, their lock, the scheduler's
//! functions a wait goes through (core/compiler/queue-waits.ts), and what the compiled code calls.

use alloc::boxed::Box;
use alloc::vec::Vec;

use crate::event_registrations::EventObject;
use crate::event_table::{DynamicCase, EventData, EventTable, EventWaiter, EventWaits, Handler, Listening, QueuedEvent};
use crate::memory::{block_bytes, write_block};

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    fn lock(address: u32);
    fn unlock(address: u32);
    fn begin_wait(timeout_ms: i32) -> u32;
    fn claim_wait(clump: u32, ticket: u32) -> i32;
    fn wake_wait(clump: u32, how: i32);
    fn current_clump() -> u32;
}

/// `SCHEDULER + HEADER` fields (core/compiler/scheduler-layout.ts).
const SCHEDULER: usize = 144;
const RUN_GENERATION: usize = SCHEDULER + 144;
const EVENT_LOCK: usize = SCHEDULER + 160;
const EVENT_TABLE: usize = SCHEDULER + 164;
const PANEL_LOCKS: usize = SCHEDULER + 172;

const DONE: i32 = 0;
const WAITS: i32 = 1;
const NO_TIMEOUT: i32 = -1;
/// How a wait ended: core/compiler/queue-waits.ts QUEUE_WAKE.
const DELIVERED: i32 = 1;
const TIMED_OUT: i32 = 2;
/// Timeout's number in the data node's Type (core/model/event-structure.ts EVENT_TYPE_ITEMS).
const TIMEOUT_KIND: u32 = 1;
const LABVIEW_UI: u32 = 0;

/// What an Event Structure's clump reads of its event: `EVENT_RECORD` of core/compiler/event-layout.ts.
mod record {
    pub const CASE: u32 = 0;
    pub const KIND: u32 = 4;
    pub const SOURCE: u32 = 8;
    pub const TIME: u32 = 12;
    pub const REFERENCE: u32 = 16;
    pub const OLD: u32 = 20;
    pub const NEW: u32 = 24;
    /// The case Timeout runs, which the compiler writes; -1 when none handles it.
    pub const TIMEOUT_CASE: u32 = 28;
    pub const VALUE_TYPE: u32 = 32;
}

/// A table of handlers: `EVENT_HANDLERS` of core/compiler/event-layout.ts. Its head says how many rows it has, the state of the
/// control whose Value Change a program may register for (0 for none), and the cell of the bytes of its value's type.
#[repr(C)]
struct HandlersHead {
    count: u32,
    object: u32,
    value_type: u32,
}
const HANDLER_WORDS: usize = 6;

fn word(address: u32) -> u32 {
    unsafe { *(address as usize as *const u32) }
}
fn set_word(address: u32, value: u32) {
    unsafe { *(address as usize as *mut u32) = value }
}

fn head(table: u32) -> &'static HandlersHead {
    unsafe { &*(table as usize as *const HandlersHead) }
}

/// The handlers of the table at `table`.
fn handlers(table: u32) -> impl Iterator<Item = Handler> {
    let first = table as usize + size_of::<HandlersHead>();
    let rows = unsafe { core::slice::from_raw_parts(first as *const u32, head(table).count as usize * HANDLER_WORDS) };
    rows.chunks_exact(HANDLER_WORDS).map(|row| Handler { structure: row[0], case: row[1], locks: row[2] != 0, limit: row[3], reference: row[4], value_type: row[5] })
}

/// The cases of the table at `table`, its count first: `DYNAMIC_CASES` of core/compiler/event-layout.ts; none for 0.
fn dynamic_cases(table: u32) -> &'static [DynamicCase] {
    if table == 0 {
        return &[];
    }
    unsafe { core::slice::from_raw_parts((table as usize + size_of::<u32>()) as *const DynamicCase, word(table) as usize) }
}

/// The events of one Run: the memory is kept from one Run to the next, and with it the last one's, let go here, since
/// an event of a Run never reaches the next (measured).
struct EventsOfRun {
    generation: u32,
    table: EventTable,
}

/// The Run's events, and `operation` over them; the lock on the panel follows. The events' lock is held.
fn with_events<T>(operation: impl FnOnce(&mut EventTable) -> T) -> T {
    let held = EVENT_TABLE as *mut *mut EventsOfRun;
    let generation = word(RUN_GENERATION as u32);
    let current = unsafe { *held };
    if current.is_null() || unsafe { (*current).generation } != generation {
        let table = if current.is_null() { EventTable::default() } else { unsafe { Box::from_raw(current) }.table.of_next_run() };
        unsafe { *held = Box::into_raw(Box::new(EventsOfRun { generation, table })) };
    }
    let events = unsafe { &mut **held };
    let result = operation(&mut events.table);
    unsafe { core::sync::atomic::AtomicU32::from_ptr(PANEL_LOCKS as *mut u32) }.store(events.table.lock_word(), core::sync::atomic::Ordering::SeqCst);
    result
}

/// Runs `operation` under the events' lock, in which a value changes and its event is raised.
pub fn with_events_locked<T>(operation: impl FnOnce() -> T) -> T {
    unsafe { lock(EVENT_LOCK as u32) };
    let result = operation();
    unsafe { unlock(EVENT_LOCK as u32) };
    result
}

/// Runs `operation` on the Run's events, under their lock.
pub fn locked<T>(operation: impl FnOnce(&mut EventTable) -> T) -> T {
    with_events_locked(|| with_events(operation))
}

/// Whether the run `owner` has a user event or a registration.
pub fn is_owner(owner: u32) -> bool {
    word(EVENT_TABLE as u32) != 0 && locked(|events| events.registrations.is_owner(owner))
}

/// The run `owner` has ended: the user events and the registrations it obtained go (DT-190). Nothing is made for a program with no events.
pub fn release_owned(owner: u32) {
    if word(EVENT_TABLE as u32) != 0 {
        locked(|events| events.registrations.release_owned(owner));
    }
}

fn put_event(at: u32, event: &QueuedEvent) {
    for (field, value) in [(record::CASE, event.handler.case), (record::KIND, event.data.kind), (record::SOURCE, event.data.source), (record::TIME, event.data.time), (record::REFERENCE, event.handler.reference), (record::VALUE_TYPE, event.handler.value_type)] {
        set_word(at + field, value);
    }
    unsafe {
        write_block(at + record::OLD, &event.data.old);
        write_block(at + record::NEW, &event.data.new);
    }
}

fn put_timeout(at: u32, now: u32) {
    for (field, value) in [(record::CASE, word(at + record::TIMEOUT_CASE)), (record::KIND, TIMEOUT_KIND), (record::SOURCE, LABVIEW_UI), (record::TIME, now), (record::REFERENCE, 0)] {
        set_word(at + field, value);
    }
}

/// The scheduler's functions in the module.
pub struct ModuleWaits;

impl EventWaits for ModuleWaits {
    fn claim(&mut self, waiter: EventWaiter) -> bool {
        unsafe { claim_wait(waiter.clump, waiter.ticket) != 0 }
    }
    fn hand_over(&mut self, waiter: EventWaiter, event: &QueuedEvent) {
        put_event(waiter.record, event);
        unsafe { wake_wait(waiter.clump, DELIVERED) };
    }
}

/// An event of number `kind` happened at `time`, for the handlers of the table at `table`; `old` and `new` are the cells of
/// OldVal's and NewVal's flat bytes. The caller holds the events' lock, in which it changed the value (DT-146 §2).
#[unsafe(no_mangle)]
pub extern "C" fn event_raise(table: u32, kind: u32, time: u32, old: u32, new: u32) {
    let data = unsafe { EventData { kind, source: LABVIEW_UI, time, old: block_bytes(old).to_vec(), new: block_bytes(new).to_vec(), value_type: head(table).value_type, filter: false } };
    let object = head(table).object;
    with_events(|events| {
        events.raise(handlers(table), &data, &mut ModuleWaits);
        // After the structures' own (measured). Only a control's Value Change says whose it is.
        if object != 0 {
            events.raise_dynamic(EventObject::ValueChange(object), &data, false, &mut ModuleWaits);
        }
    });
}

/// The operator asks to close the window, an event of number `kind` at `time` that the handlers of the table at `table`
/// may discard, one after another (DT-146). The answer is in the word of the panel's lock.
#[unsafe(no_mangle)]
pub extern "C" fn event_ask(table: u32, kind: u32, time: u32) {
    let data = EventData { kind, source: LABVIEW_UI, time, old: Vec::new(), new: Vec::new(), value_type: 0, filter: true };
    locked(|events| events.ask(handlers(table), data, &mut ModuleWaits));
}

/// What the case of `structure` gives to Discard?.
#[unsafe(no_mangle)]
pub extern "C" fn event_discard(structure: u32, discards: i32) {
    locked(|events| events.discard(structure, discards != 0));
}

/// The Event Structure whose record is at `at` waits for its next event, its own or one of the registration wired to it, 0 for none,
/// that one of `cases` handles, for `timeout` milliseconds (less than 0, for ever): DONE with
/// the event in the record at `at`, or WAITS, and its clump then parks on `park_queue`.
#[unsafe(no_mangle)]
pub extern "C" fn event_begin(at: u32, timeout: i32, now: u32, registration: u32, cases: u32) -> i32 {
    let listening = Listening { registration, cases: dynamic_cases(cases) };
    locked(|events| {
        if let Some(event) = events.take(at, listening) {
            put_event(at, &event);
            return DONE;
        }
        if timeout == 0 {
            put_timeout(at, now);
            return DONE;
        }
        let ticket = unsafe { begin_wait(timeout.max(NO_TIMEOUT)) };
        events.wait(at, EventWaiter { clump: unsafe { current_clump() }, ticket, record: at }, listening);
        WAITS
    })
}

/// How the wait ended: the event is in the record already, or the time ran out.
#[unsafe(no_mangle)]
pub extern "C" fn event_step(at: u32, how: i32, now: u32) {
    if how == TIMED_OUT {
        put_timeout(at, now);
    }
}

/// The case of `structure` ended.
#[unsafe(no_mangle)]
pub extern "C" fn event_end(structure: u32) {
    locked(|events| events.finish(structure, &mut ModuleWaits));
}
