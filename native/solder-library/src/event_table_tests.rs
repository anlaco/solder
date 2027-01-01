//! The event table's rules, apart from the scheduler, which `Recorder` stands for.

use super::*;
use alloc::vec;

const VALUE_CHANGE: u32 = 67;

#[derive(Default)]
struct Recorder {
    timed_out: Vec<u32>,
    handed: Vec<(u32, u32, Vec<u8>)>,
}

impl EventWaits for Recorder {
    fn claim(&mut self, waiter: EventWaiter) -> bool {
        !self.timed_out.contains(&waiter.ticket)
    }
    fn hand_over(&mut self, waiter: EventWaiter, event: &QueuedEvent) {
        self.handed.push((waiter.clump, event.handler.case, event.data.new.clone()));
    }
}

const PLAIN: Handler = Handler { structure: 0, case: 1, locks: false, limit: 0, reference: 0, value_type: 0 };

fn change(new: u8) -> EventData {
    EventData { kind: VALUE_CHANGE, source: 0, time: 0, old: vec![], new: vec![new], value_type: 0, filter: false }
}
fn waiter(clump: u32) -> EventWaiter {
    EventWaiter { clump, ticket: clump + 100, record: 0 }
}
fn raise(table: &mut EventTable, handlers: &[Handler], new: u8) {
    table.raise(handlers.iter().copied(), &change(new), &mut Recorder::default());
}
fn taken(table: &mut EventTable, structure: u32) -> Vec<u8> {
    core::iter::from_fn(|| table.take(structure, Listening::default()).inspect(|_| table.finish(structure, &mut Recorder::default()))).map(|event| event.data.new[0]).collect()
}

#[test]
fn events_come_out_in_the_order_they_happened_whatever_their_case() {
    let mut table = EventTable::default();
    let other = Handler { case: 2, ..PLAIN };
    for (handler, value) in [(PLAIN, 1), (PLAIN, 2), (other, 3), (PLAIN, 4), (other, 5)] {
        raise(&mut table, &[handler], value);
    }
    assert_eq!(taken(&mut table, 0), [1, 2, 3, 4, 5]);
}

#[test]
fn each_structure_gets_every_event_in_a_queue_of_its_own() {
    let mut table = EventTable::default();
    let handlers = [PLAIN, Handler { structure: 3, ..PLAIN }];
    (1..=3).for_each(|value| raise(&mut table, &handlers, value));
    assert_eq!(taken(&mut table, 3), [1, 2, 3]);
    assert_eq!(taken(&mut table, 0), [1, 2, 3]);
}

#[test]
fn a_structure_that_waits_is_handed_the_event_and_it_is_not_queued() {
    let mut table = EventTable::default();
    let mut waits = Recorder::default();
    table.wait(0, waiter(7), Listening::default());
    table.raise([PLAIN].into_iter(), &change(1), &mut waits);
    table.raise([PLAIN].into_iter(), &change(2), &mut waits);
    assert_eq!(waits.handed, [(7, 1, vec![1])]);
    assert_eq!(taken(&mut table, 0), [2]);
}

#[test]
fn an_event_that_meets_a_timeout_stays_for_the_next_time() {
    let mut table = EventTable::default();
    let mut waits = Recorder { timed_out: vec![107], ..Recorder::default() };
    table.wait(0, waiter(7), Listening::default());
    table.raise([PLAIN].into_iter(), &change(1), &mut waits);
    assert!(waits.handed.is_empty());
    assert_eq!(taken(&mut table, 0), [1]);
}

#[test]
fn a_limit_keeps_the_newest_and_touches_no_other_event() {
    let mut table = EventTable::default();
    let one = Handler { limit: 1, ..PLAIN };
    let two = Handler { case: 2, limit: 2, ..PLAIN };
    let any = Handler { case: 3, ..PLAIN };
    for (handler, value) in [(any, 1), (one, 2), (two, 3), (one, 4), (two, 5), (any, 6), (two, 7)] {
        raise(&mut table, &[handler], value);
    }
    assert_eq!(taken(&mut table, 0), [1, 4, 5, 6, 7]);
}

#[test]
fn the_panel_is_locked_from_the_event_until_its_case_ends_in_every_structure() {
    let mut table = EventTable::default();
    let locking = Handler { locks: true, ..PLAIN };
    raise(&mut table, &[locking, Handler { structure: 1, ..locking }, Handler { structure: 2, ..PLAIN }], 1);
    assert_eq!(table.locks(), 2);
    table.take(0, Listening::default());
    assert_eq!(table.locks(), 2);
    table.finish(0, &mut Recorder::default());
    assert_eq!(table.locks(), 1);
    table.finish(0, &mut Recorder::default());
    assert_eq!(table.locks(), 1, "a case that held no lock gives none back");
    table.take(1, Listening::default());
    table.finish(1, &mut Recorder::default());
    assert_eq!(table.locks(), 0);
}

#[test]
fn an_event_that_a_limit_drops_gives_its_lock_back() {
    let mut table = EventTable::default();
    let handler = Handler { locks: true, limit: 1, ..PLAIN };
    (1..=5).for_each(|value| raise(&mut table, &[handler], value));
    assert_eq!(table.locks(), 1);
    assert_eq!(taken(&mut table, 0), [5]);
    assert_eq!(table.locks(), 0);
}

#[test]
fn an_event_handed_to_a_waiter_holds_the_lock_until_its_case_ends() {
    let mut table = EventTable::default();
    table.wait(0, waiter(1), Listening::default());
    raise(&mut table, &[Handler { locks: true, ..PLAIN }], 1);
    assert_eq!(table.locks(), 1);
    table.finish(0, &mut Recorder::default());
    assert_eq!(table.locks(), 0);
}

#[test]
fn a_lock_taken_and_given_back_between_two_looks_is_seen() {
    let mut table = EventTable::default();
    let before = table.lock_word();
    raise(&mut table, &[Handler { locks: true, ..PLAIN }], 1);
    let held = table.lock_word();
    taken(&mut table, 0);
    let after = table.lock_word();
    assert_eq!([before, held, after].map(|word| word & 0xffff), [0, 1, 0]);
    assert_ne!(before, after);
}

const PANEL_CLOSE_QUESTION: u32 = 48;
const MAY_CLOSE: u32 = 1 << 15;
const LOCKING: Handler = Handler { locks: true, ..PLAIN };

fn ask(table: &mut EventTable, structures: &[u32]) {
    let handlers = structures.iter().map(|&structure| Handler { structure, ..LOCKING });
    table.ask(handlers, EventData { kind: PANEL_CLOSE_QUESTION, source: 0, time: 0, old: vec![], new: vec![], value_type: 0, filter: true }, &mut Recorder::default());
}
/// `structure` runs its case, which answers `discards`; whether there was an event for it.
fn answer(table: &mut EventTable, structure: u32, discards: bool) -> bool {
    let asked = table.take(structure, Listening::default()).is_some();
    table.discard(structure, discards);
    table.finish(structure, &mut Recorder::default());
    asked
}
fn may_close(table: &EventTable) -> bool {
    table.lock_word() & MAY_CLOSE != 0
}

#[test]
fn a_question_goes_to_one_structure_after_another_and_the_first_that_discards_ends_it() {
    let mut table = EventTable::default();
    ask(&mut table, &[0, 1]);
    assert!(!answer(&mut table, 1, false), "the second is not asked before the first answers");
    assert!(answer(&mut table, 0, false));
    assert_eq!((table.locks(), may_close(&table)), (1, false), "the panel does not open between the two");
    assert!(answer(&mut table, 1, false));
    assert_eq!((table.locks(), may_close(&table)), (0, true));

    ask(&mut table, &[0, 1]);
    assert!(!may_close(&table), "asked again, the last answer does not count");
    assert!(answer(&mut table, 0, true));
    assert!(!answer(&mut table, 1, false));
    assert_eq!((table.locks(), may_close(&table)), (0, false));
}

#[test]
fn a_question_nobody_handles_lets_the_window_close_and_is_told_each_time() {
    let mut table = EventTable::default();
    ask(&mut table, &[]);
    let first = table.lock_word();
    ask(&mut table, &[]);
    assert!(may_close(&table));
    assert_ne!(table.lock_word(), first);
}

#[test]
fn a_question_handed_to_a_structure_that_waits_is_answered_by_its_case_and_by_no_other() {
    let mut table = EventTable::default();
    table.wait(0, waiter(1), Listening::default());
    ask(&mut table, &[0]);
    table.discard(1, true);
    table.finish(1, &mut Recorder::default());
    assert!(!may_close(&table));
    table.finish(0, &mut Recorder::default());
    assert!(may_close(&table));
}
