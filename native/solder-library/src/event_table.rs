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
}

/// The queues of a Run's Event Structures, by their number in the module.
#[derive(Default)]
pub struct EventTable {
    structures: Vec<StructureQueue>,
    locks: u32,
    /// How many events have locked the panel since the Run began, wrapping.
    locks_taken: u32,
}

impl EventTable {
    /// How many events, waiting or being handled, hold the panel locked.
    pub fn locks(&self) -> u32 {
        self.locks
    }

    /// What the viewers are told of the lock, in one word: how many events hold it in its low half, and in its high half how
    /// many ever took it, so that a lock taken and given back between two looks is seen too.
    pub fn lock_word(&self) -> u32 {
        const HALF_BITS: u32 = 16;
        const LOW_HALF: u32 = (1 << HALF_BITS) - 1;
        self.locks_taken << HALF_BITS | self.locks.min(LOW_HALF)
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
            self.structure(handler.structure).holds_lock = handler.locks;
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
        queue.holds_lock = event.handler.locks;
        Some(event)
    }

    /// `structure` found nothing, and its clump parks.
    pub fn wait(&mut self, structure: u32, waiter: EventWaiter) {
        self.structure(structure).waiter = Some(waiter);
    }

    /// The case of `structure` ended, and with it the lock its event held.
    pub fn finish(&mut self, structure: u32) {
        let queue = self.structure(structure);
        let held = core::mem::take(&mut queue.holds_lock);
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

#[cfg(test)]
#[path = "event_table_tests.rs"]
mod tests;
