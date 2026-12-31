//! The events of a Run (DT-146): a queue for each Event Structure, first in, first out, and how many events hold the
//! panel locked. The rules are LabVIEW's, measured in labview-captures/reports/2026-12-22-event-structure-*.md. It runs
//! under the events' lock (event_run.rs), and knows of the scheduler only what [`EventWaits`] says.

use alloc::collections::VecDeque;
use alloc::vec::Vec;

/// Who handles an event: a row of the table the compiler writes for each source (core/compiler/event-layout.ts).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Handler {
    /// The Event Structure, by its number in the module, and its case.
    pub structure: u32,
    pub case: u32,
    /// Whether the panel stays locked from this event until its case ends.
    pub locks: bool,
    /// How many of this event may wait at once; 0 for any number.
    pub limit: u32,
    /// The refnum CtlRef gives, 0 for none.
    pub reference: u32,
    /// The cell of the bytes of the value's type, for a case that gives OldVal and NewVal as variants; 0 for none.
    pub value_type: u32,
}

/// What an event carries, whoever handles it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct EventData {
    /// Its number in the data node's Type.
    pub kind: u32,
    /// Its number in the data node's Source: LabVIEW's user interface, 0, for a panel event.
    pub source: u32,
    /// The millisecond timer when it happened.
    pub time: u32,
    /// OldVal and NewVal as flat bytes (core/compiler/flat-values.ts); empty for an event that has none.
    pub old: Vec<u8>,
    pub new: Vec<u8>,
    /// A filter event: its case says whether what the operator asked for is discarded.
    pub filter: bool,
}

/// An event in the queue of one structure.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct QueuedEvent {
    pub handler: Handler,
    pub data: EventData,
}

/// A parked clump that waits for an event: its scheduler ticket and where its event is written.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct EventWaiter {
    pub clump: u32,
    pub ticket: u32,
    pub record: u32,
}

/// What the table does to a waiting clump.
pub trait EventWaits {
    /// Whether this caller won the wait, which it then must end with [`EventWaits::hand_over`]; false when its timeout did.
    fn claim(&mut self, waiter: EventWaiter) -> bool;
    /// Writes the event where the waiter reads it, and wakes it.
    fn hand_over(&mut self, waiter: EventWaiter, event: &QueuedEvent);
}

#[derive(Default)]
struct StructureQueue {
    events: VecDeque<QueuedEvent>,
    waiter: Option<EventWaiter>,
    /// The case that runs was started by an event that locks the panel.
    holds_lock: bool,
    /// The case that runs answers a filter event, and whether it has said to discard it.
    answers: bool,
    discards: bool,
}

/// The operator asked to close the window, and the structures that have not been asked yet: they are asked one after
/// another, and the first that discards it ends the question (measured).
struct Asking {
    handlers: VecDeque<Handler>,
    data: EventData,
}

/// The queues of a Run's Event Structures, by their number in the module.
#[derive(Default)]
pub struct EventTable {
    structures: Vec<StructureQueue>,
    locks: u32,
    /// How many events have locked the panel since the Run began, wrapping.
    locks_taken: u32,
    /// There is one at most: its event locks the panel, and what the operator does next waits.
    asking: Option<Asking>,
    /// The last time the operator asked to close the window, the program let it.
    may_close: bool,
}

impl EventTable {
    /// How many events, waiting or being handled, hold the panel locked.
    pub fn locks(&self) -> u32 {
        self.locks
    }

    /// What the viewers are told of the lock, in one word: how many events hold it in its low 15 bits, whether the window
    /// may close in the next one, and in its high half how many ever took it, so that a lock taken and given back between
    /// two looks is seen too. `PANEL_LOCKS_HELD` and `PANEL_MAY_CLOSE` of core/compiler/panel-layout.ts.
    pub fn lock_word(&self) -> u32 {
        const HALF_BITS: u32 = 16;
        const MAY_CLOSE_BIT: u32 = HALF_BITS - 1;
        const MOST_HELD: u32 = (1 << MAY_CLOSE_BIT) - 1;
        self.locks_taken << HALF_BITS | u32::from(self.may_close) << MAY_CLOSE_BIT | self.locks.min(MOST_HELD)
    }

    /// The operator asks to close the window: the first of `handlers` is asked, and the rest when it answers. With none
    /// the window may close.
    pub fn ask(&mut self, handlers: impl Iterator<Item = Handler>, data: EventData, waits: &mut impl EventWaits) {
        self.may_close = false;
        // The word changes each time it is asked, whatever the answer was before.
        self.locks_taken = self.locks_taken.wrapping_add(1);
        self.asking = Some(Asking { handlers: handlers.collect(), data });
        self.ask_next(waits);
    }

    fn ask_next(&mut self, waits: &mut impl EventWaits) {
        let Some(asking) = &mut self.asking else { return };
        match asking.handlers.pop_front() {
            Some(handler) => {
                let data = asking.data.clone();
                self.raise_for(QueuedEvent { handler, data }, waits);
            }
            None => {
                self.asking = None;
                self.may_close = true;
            }
        }
    }

    /// The case of `structure` says whether the event it filters is discarded.
    pub fn discard(&mut self, structure: u32, discards: bool) {
        self.structure(structure).discards = discards;
    }

    /// An event happened: each structure of `handlers` gets it, at once if it waits.
    pub fn raise(&mut self, handlers: impl Iterator<Item = Handler>, data: &EventData, waits: &mut impl EventWaits) {
        for handler in handlers {
            self.raise_for(QueuedEvent { handler, data: data.clone() }, waits);
        }
    }

    fn raise_for(&mut self, event: QueuedEvent, waits: &mut impl EventWaits) {
        let handler = event.handler;
        self.locks += u32::from(handler.locks);
        self.locks_taken = self.locks_taken.wrapping_add(u32::from(handler.locks));
        let waiter = self.structure(handler.structure).waiter.take().filter(|&waiter| waits.claim(waiter));
        if let Some(waiter) = waiter {
            self.structure(handler.structure).begin(&event);
            return waits.hand_over(waiter, &event);
        }
        if handler.limit > 0 {
            self.make_room(handler);
        }
        self.structure(handler.structure).events.push_back(event);
    }

    /// Lets the oldest of this event go until one more fits its limit (measured with a limit of 1: the newest stays).
    fn make_room(&mut self, handler: Handler) {
        let events = &mut self.structure(handler.structure).events;
        let is_same = |event: &QueuedEvent| event.handler == handler;
        let excess = (events.iter().filter(|event| is_same(event)).count() + 1).saturating_sub(handler.limit as usize);
        let mut dropped = 0;
        events.retain(|event| {
            let drop = dropped < excess && is_same(event);
            dropped += usize::from(drop);
            !drop
        });
        self.locks -= if handler.locks { dropped as u32 } else { 0 };
    }

    /// The next event of `structure`, whose case begins; none when nothing waits.
    pub fn take(&mut self, structure: u32) -> Option<QueuedEvent> {
        let queue = self.structure(structure);
        let event = queue.events.pop_front()?;
        queue.begin(&event);
        Some(event)
    }

    /// `structure` found nothing, and its clump parks.
    pub fn wait(&mut self, structure: u32, waiter: EventWaiter) {
        self.structure(structure).waiter = Some(waiter);
    }

    /// The case of `structure` ended, and with it the lock its event held; a filter event goes to the next structure
    /// that handles it, whose lock is taken before this one is given back.
    pub fn finish(&mut self, structure: u32, waits: &mut impl EventWaits) {
        let queue = self.structure(structure);
        let held = core::mem::take(&mut queue.holds_lock);
        let answered = core::mem::take(&mut queue.answers);
        let discards = core::mem::take(&mut queue.discards);
        if answered && discards {
            self.asking = None;
        } else if answered {
            self.ask_next(waits);
        }
        self.locks -= u32::from(held);
    }

    fn structure(&mut self, number: u32) -> &mut StructureQueue {
        let index = number as usize;
        if index >= self.structures.len() {
            self.structures.resize_with(index + 1, StructureQueue::default);
        }
        &mut self.structures[index]
    }
}

impl StructureQueue {
    /// The case of `event` begins.
    fn begin(&mut self, event: &QueuedEvent) {
        self.holds_lock = event.handler.locks;
        self.answers = event.data.filter;
        self.discards = false;
    }
}

#[cfg(test)]
#[path = "event_table_tests.rs"]
mod tests;
