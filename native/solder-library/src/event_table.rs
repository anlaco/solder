//! The events of a Run (DT-146): a queue for each Event Structure, first in, first out, and how many events hold the
//! panel locked. The rules are LabVIEW's, measured in labview-captures/reports/2026-12-22-event-structure-*.md. It runs
//! under the events' lock (event_run.rs), and knows of the scheduler only what [`EventWaits`] says.
//!
//! A structure with a registration refnum wired (DT-185) takes from two queues, its own and the registration's
//! (event_registrations.rs), always the oldest event of both, and before any those of high priority.

use alloc::collections::{BTreeMap, VecDeque};
use alloc::vec::Vec;

use crate::event_registrations::{DynamicEvent, EventObject, Registrations};
use crate::refnum_table::InvalidRefnum;

/// Who handles an event: a row of the table the compiler writes for each source (core/compiler/event-layout.ts).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Handler {
    /// The Event Structure, by the address of its record, which each clone of its OVI has of its own, and its case.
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
    /// The cell of the bytes of the values' type, for a registration's case that gives them as variants; 0 for none.
    pub value_type: u32,
    /// A filter event: its case says whether what the operator asked for is discarded.
    pub filter: bool,
}

/// An event in the queue of one structure.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct QueuedEvent {
    /// Its place among all the events of the Run.
    pub sequence: u64,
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

/// The case of a structure that handles the events of one source of the registration wired to it: a row of a table the
/// compiler writes (core/compiler/event-layout.ts).
#[repr(C)]
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct DynamicCase {
    pub source: u32,
    pub kind: u32,
    pub case: u32,
}

/// What a structure takes its next event from, besides its own queue: the registration wired to it, 0 for none, and the
/// cases it has for its events.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub struct Listening {
    pub registration: u32,
    pub cases: &'static [DynamicCase],
}

impl Listening {
    /// The event as the structure gets it; none when no case of it handles it, and then it is lost (measured).
    fn handled(&self, structure: u32, event: DynamicEvent) -> Option<QueuedEvent> {
        let DynamicEvent { sequence, source, origin, data } = event;
        let case = self.cases.iter().find(|case| case.source == source && case.kind == data.kind)?.case;
        let handler = Handler { structure, case, locks: false, limit: 0, reference: origin.refnum, value_type: data.value_type };
        Some(QueuedEvent { sequence, handler, data })
    }
}

/// What Flush Event Queue discards.
#[derive(Clone, Copy, Debug)]
pub struct Flush {
    /// The structure whose own queue is flushed too; none to leave it.
    pub structure: Option<u32>,
    /// The number in Type of the events it takes, and the user event; none for any.
    pub kind: Option<u32>,
    pub user_event: Option<u32>,
    /// Only what happened before this moment of the millisecond timer; none for any time.
    pub before: Option<u32>,
    /// How many of them stay, the newest.
    pub keep: usize,
}

impl Flush {
    fn takes(&self, data: &EventData, object: Option<EventObject>) -> bool {
        // A question to the program is not thrown away: the window that asked would wait for ever. Not measured.
        !data.filter
            && self.kind.is_none_or(|kind| kind == data.kind)
            && self.user_event.is_none_or(|refnum| object == Some(EventObject::UserEvent(refnum)))
            // The timer wraps: a moment is before another when the way from it is the shorter one.
            && self.before.is_none_or(|moment| (data.time.wrapping_sub(moment) as i32) < 0)
    }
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
    waiter: Option<(EventWaiter, Listening)>,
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

/// The queues of a Run's Event Structures, by the address of their record.
#[derive(Default)]
pub struct EventTable {
    structures: BTreeMap<u32, StructureQueue>,
    pub registrations: Registrations,
    /// How many events there have been.
    events: u64,
    locks: u32,
    /// How many events have locked the panel since the Run began, wrapping.
    locks_taken: u32,
    /// There is one at most: its event locks the panel, and what the operator does next waits.
    asking: Option<Asking>,
    /// The last time the operator asked to close the window, the program let it.
    may_close: bool,
}

impl EventTable {
    /// The table of the Run after this one's: no event of a Run reaches the next (measured).
    pub fn of_next_run(&self) -> Self {
        Self { registrations: self.registrations.of_next_run(), ..Self::default() }
    }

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
                self.raise_for(handler, data, waits);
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
            self.raise_for(handler, data.clone(), waits);
        }
    }

    fn next_sequence(&mut self) -> u64 {
        self.events += 1;
        self.events
    }

    fn raise_for(&mut self, handler: Handler, data: EventData, waits: &mut impl EventWaits) {
        let event = QueuedEvent { sequence: self.next_sequence(), handler, data };
        self.locks += u32::from(handler.locks);
        self.locks_taken = self.locks_taken.wrapping_add(u32::from(handler.locks));
        let waiting = self.structure(handler.structure).waiter.take();
        if let Some((waiter, _)) = waiting.filter(|&(waiter, _)| waits.claim(waiter)) {
            self.structure(handler.structure).begin(&event);
            return waits.hand_over(waiter, &event);
        }
        if handler.limit > 0 {
            self.make_room(handler);
        }
        self.structure(handler.structure).events.push_back(event);
    }

    /// An event of `object` happened: each registration that listens to it gets it.
    pub fn raise_dynamic(&mut self, object: EventObject, data: &EventData, high_priority: bool, waits: &mut impl EventWaits) {
        for (registration, source, origin) in self.registrations.listening_to(object) {
            let event = DynamicEvent { sequence: self.next_sequence(), source, origin, data: data.clone() };
            self.offer(registration, event, high_priority, waits);
        }
    }

    /// Hands `event` to the structure that has waited longest on `registration`, or queues it: each event of a registration
    /// goes to one structure (DT-185; with several, LabVIEW has no fixed result).
    fn offer(&mut self, registration: u32, event: DynamicEvent, high_priority: bool, waits: &mut impl EventWaits) {
        while let Some(structure) = self.first_listener(registration) {
            let Some((waiter, listening)) = self.structure(structure).waiter else { continue };
            let Some(handled) = listening.handled(structure, event.clone()) else {
                // It is lost, and the structure goes on waiting, its time still running (measured): it keeps its turn.
                return self.listen_first(registration, structure);
            };
            self.structure(structure).waiter = None;
            if waits.claim(waiter) {
                self.structure(structure).begin(&handled);
                return waits.hand_over(waiter, &handled);
            }
        }
        if let Ok(registration) = self.registrations.registration(registration) {
            registration.push(event, high_priority);
        }
    }

    /// Takes out the first structure that waits on `registration`, and those before it that no longer do.
    fn first_listener(&mut self, registration: u32) -> Option<u32> {
        loop {
            let structure = self.registrations.registration(registration).ok()?.listeners.pop_front()?;
            if self.structure(structure).waiter.is_some_and(|(_, listening)| listening.registration == registration) {
                return Some(structure);
            }
        }
    }

    fn listen_first(&mut self, registration: u32, structure: u32) {
        if let Ok(registration) = self.registrations.registration(registration) {
            registration.listeners.push_front(structure);
        }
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
    pub fn take(&mut self, structure: u32, listening: Listening) -> Option<QueuedEvent> {
        let event = loop {
            let own = self.structure(structure).events.front().map(|event| event.sequence);
            let registration = self.registrations.registration(listening.registration).ok();
            let comes_first = |(event, high_priority): (&DynamicEvent, bool)| high_priority || own.is_none_or(|own| event.sequence < own);
            match registration.filter(|registration| registration.front().is_some_and(comes_first)) {
                Some(registration) => {
                    let handled = registration.take_front().and_then(|event| listening.handled(structure, event));
                    if let Some(event) = handled {
                        break event;
                    }
                }
                None => break self.structure(structure).events.pop_front()?,
            }
        };
        self.structure(structure).begin(&event);
        Some(event)
    }

    /// `structure` found nothing, and its clump parks.
    pub fn wait(&mut self, structure: u32, waiter: EventWaiter, listening: Listening) {
        self.structure(structure).waiter = Some((waiter, listening));
        if let Ok(registration) = self.registrations.registration(listening.registration) {
            registration.listeners.retain(|&listener| listener != structure);
            registration.listeners.push_back(structure);
        }
    }

    /// Discards what `flush` says of `registration`, and gives how many events went.
    pub fn flush(&mut self, registration: u32, flush: Flush) -> Result<u32, InvalidRefnum> {
        let mut taken: Vec<u64> = self.registrations.registration(registration)?.events().filter(|event| flush.takes(&event.data, Some(event.origin.object))).map(|event| event.sequence).collect();
        if let Some(structure) = flush.structure {
            taken.extend(self.structure(structure).events.iter().filter(|event| flush.takes(&event.data, None)).map(|event| event.sequence));
        }
        taken.sort_unstable();
        taken.truncate(taken.len().saturating_sub(flush.keep));
        let stays = |sequence: u64| taken.binary_search(&sequence).is_err();
        self.registrations.registration(registration)?.retain(|event| stays(event.sequence));
        if let Some(structure) = flush.structure {
            let events = &mut self.structure(structure).events;
            let locks = events.iter().filter(|event| event.handler.locks && !stays(event.sequence)).count();
            events.retain(|event| stays(event.sequence));
            self.locks -= locks as u32;
        }
        Ok(taken.len() as u32)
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

    fn structure(&mut self, record: u32) -> &mut StructureQueue {
        self.structures.entry(record).or_default()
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
#[cfg(test)]
#[path = "event_registrations_tests.rs"]
mod registrations_tests;
