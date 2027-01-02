//! The rules of user events and registrations (DT-185), each measured in LabVIEW unless it says otherwise
//! (labview-captures/reports/2027-01-01-dynamic-events.md), apart from the scheduler, which `Recorder` stands for.

use super::*;
use crate::refnum_table::PROGRAM;
use crate::event_registrations::{Registered, SourceChange};
use alloc::vec;

const USER_EVENT: u32 = 1000;
const STRUCTURE: u32 = 64;
const OTHER_STRUCTURE: u32 = 128;
const CASES: &[DynamicCase] = &[DynamicCase { source: 0, kind: USER_EVENT, case: 1 }, DynamicCase { source: 1, kind: USER_EVENT, case: 2 }];

#[derive(Default)]
struct Recorder {
    timed_out: Vec<u32>,
    handed: Vec<(u32, u8)>,
}

impl EventWaits for Recorder {
    fn claim(&mut self, waiter: EventWaiter) -> bool {
        !self.timed_out.contains(&waiter.ticket)
    }
    fn hand_over(&mut self, waiter: EventWaiter, event: &QueuedEvent) {
        self.handed.push((waiter.clump, event.data.new[0]));
    }
}

fn data(kind: u32, time: u32, value: u8) -> EventData {
    EventData { kind, source: 25, time, old: vec![], new: vec![value], value_type: 0, filter: false }
}
fn source(events: &[u32]) -> SourceChange {
    SourceChange::Listen(events.iter().map(|&refnum| Registered { object: EventObject::UserEvent(refnum), refnum }).collect())
}
fn listening(registration: u32) -> Listening {
    Listening { registration, cases: CASES }
}
fn waiter(clump: u32) -> EventWaiter {
    EventWaiter { clump, ticket: clump + 100, record: 0 }
}

/// A table with user events and what the tests do to it.
struct Bench {
    table: EventTable,
    waits: Recorder,
}

impl Bench {
    fn new() -> Self {
        Self { table: EventTable::default(), waits: Recorder::default() }
    }
    fn event(&mut self) -> u32 {
        self.table.registrations.create_user_event(PROGRAM)
    }
    fn register(&mut self, sources: Vec<SourceChange>) -> u32 {
        self.table.registrations.register(0, sources, PROGRAM)
    }
    fn generate_at(&mut self, time: u32, event: u32, value: u8, high_priority: bool) {
        self.table.raise_dynamic(EventObject::UserEvent(event), &data(USER_EVENT, time, value), high_priority, &mut self.waits);
    }
    fn generate(&mut self, event: u32, value: u8) {
        self.generate_at(0, event, value, false);
    }
    fn change_control(&mut self, value: u8) {
        let handler = Handler { structure: STRUCTURE, case: 0, locks: true, limit: 0, reference: 0, value_type: 0 };
        self.table.raise([handler].into_iter(), &data(67, 0, value), &mut self.waits);
    }
    /// What the structure takes until there is nothing: each case and value.
    fn taken(&mut self, registration: u32) -> Vec<(u32, u8)> {
        core::iter::from_fn(|| {
            let event = self.table.take(STRUCTURE, listening(registration))?;
            self.table.finish(STRUCTURE, &mut self.waits);
            Some((event.handler.case, event.data.new[0]))
        }).collect()
    }
}

#[test]
fn every_registration_gets_what_came_after_it_and_nothing_before() {
    let mut bench = Bench::new();
    let event = bench.event();
    bench.generate(event, 1);
    let first = bench.register(vec![source(&[event])]);
    bench.generate(event, 2);
    let second = bench.register(vec![source(&[event])]);
    bench.generate(event, 3);
    assert_eq!(bench.taken(first), [(1, 2), (1, 3)]);
    assert_eq!(bench.taken(second), [(1, 3)]);
}

#[test]
fn high_priority_goes_first_and_the_rest_in_the_order_it_came_panel_events_too() {
    let mut bench = Bench::new();
    let event = bench.event();
    let registration = bench.register(vec![source(&[event])]);
    bench.generate(event, 1);
    bench.generate(event, 2);
    bench.change_control(10);
    bench.generate_at(0, event, 3, true);
    bench.change_control(11);
    bench.generate(event, 4);
    bench.generate_at(0, event, 5, true);
    assert_eq!(bench.taken(registration), [(1, 3), (1, 5), (1, 1), (1, 2), (0, 10), (0, 11), (1, 4)]);
}

#[test]
fn an_array_is_one_source_and_an_event_in_two_sources_comes_once_by_the_first() {
    let mut bench = Bench::new();
    let (one, two, three) = (bench.event(), bench.event(), bench.event());
    let registration = bench.register(vec![source(&[one, two]), source(&[three, one])]);
    [(one, 1), (two, 2), (three, 3), (two, 4)].into_iter().for_each(|(event, value)| bench.generate(event, value));
    assert_eq!(bench.taken(registration), [(1, 1), (1, 2), (2, 3), (1, 4)]);
}

#[test]
fn registering_again_changes_source_by_source_and_keeps_what_still_listens() {
    let mut bench = Bench::new();
    let (one, two, three) = (bench.event(), bench.event(), bench.event());
    let registration = bench.register(vec![source(&[one]), source(&[two])]);
    bench.generate(one, 1);
    bench.generate(two, 2);
    assert_eq!(bench.table.registrations.register(registration, vec![source(&[three]), SourceChange::Keep], PROGRAM), registration);
    [(one, 3), (two, 4), (three, 5)].into_iter().for_each(|(event, value)| bench.generate(event, value));
    assert_eq!(bench.taken(registration), [(2, 2), (2, 4), (1, 5)]);
    bench.generate(three, 6);
    bench.table.registrations.register(registration, vec![source(&[three]), source(&[])], PROGRAM);
    bench.generate(two, 7);
    assert_eq!(bench.taken(registration), [(1, 6)]);
}

#[test]
fn what_was_sent_before_a_destroy_arrives_and_before_an_unregister_does_not() {
    let mut bench = Bench::new();
    let event = bench.event();
    let registration = bench.register(vec![source(&[event])]);
    bench.generate(event, 1);
    bench.table.registrations.destroy_user_event(event);
    assert!(!bench.table.registrations.is_user_event(event));
    assert_eq!(bench.taken(registration), [(1, 1)]);
    let event = bench.event();
    bench.table.registrations.register(registration, vec![source(&[event])], PROGRAM);
    bench.generate(event, 2);
    assert_eq!(bench.table.registrations.unregister(registration), Ok(()));
    assert_eq!(bench.table.registrations.unregister(registration), Err(InvalidRefnum));
    assert_eq!(bench.taken(registration), []);
    assert_ne!(bench.table.registrations.register(registration, vec![source(&[event])], PROGRAM), registration, "one that is gone makes another");
}

#[test]
fn an_event_no_case_handles_is_lost_and_wakes_nobody() {
    let mut bench = Bench::new();
    let (handled, unhandled) = (bench.event(), bench.event());
    let registration = bench.register(vec![source(&[handled]), source(&[]), source(&[unhandled])]);
    bench.generate(unhandled, 1);
    assert_eq!(bench.taken(registration), []);
    bench.table.wait(STRUCTURE, waiter(7), listening(registration));
    bench.generate(unhandled, 2);
    assert_eq!(bench.waits.handed, []);
    bench.generate(handled, 3);
    assert_eq!(bench.waits.handed, [(7, 3)]);
    assert_eq!(bench.taken(registration), []);
}

#[test]
fn each_event_of_one_registration_goes_to_one_structure_the_one_that_waited_longest() {
    // Decided in DT-185: LabVIEW gives no fixed result.
    let mut bench = Bench::new();
    let event = bench.event();
    let registration = bench.register(vec![source(&[event])]);
    bench.table.wait(OTHER_STRUCTURE, waiter(1), listening(registration));
    bench.table.wait(STRUCTURE, waiter(2), listening(registration));
    (1..=3).for_each(|value| bench.generate(event, value));
    assert_eq!(bench.waits.handed, [(1, 1), (2, 2)]);
    assert_eq!(bench.taken(registration), [(1, 3)]);
}

#[test]
fn an_event_that_meets_a_timeout_goes_to_the_next_that_waits_or_stays() {
    let mut bench = Bench::new();
    let event = bench.event();
    let registration = bench.register(vec![source(&[event])]);
    bench.table.wait(OTHER_STRUCTURE, waiter(1), listening(registration));
    bench.table.wait(STRUCTURE, waiter(2), listening(registration));
    bench.waits.timed_out = vec![101];
    bench.generate(event, 1);
    bench.generate(event, 2);
    assert_eq!(bench.waits.handed, [(2, 1)]);
    assert_eq!(bench.taken(registration), [(1, 2)]);
}

const ALL: Flush = Flush { structure: None, kind: None, user_event: None, before: None, keep: 0 };

#[test]
fn a_flush_keeps_the_newest_of_what_it_takes_across_events_and_queues() {
    let mut bench = Bench::new();
    let (one, two) = (bench.event(), bench.event());
    let registration = bench.register(vec![source(&[one]), source(&[two])]);
    bench.generate(one, 1);
    bench.change_control(2);
    bench.generate(two, 3);
    bench.generate(one, 4);
    assert_eq!(bench.table.flush(registration, Flush { user_event: Some(one), keep: 1, ..ALL }), Ok(1));
    assert_eq!(bench.table.flush(registration, Flush { keep: 1, ..ALL }), Ok(1));
    assert_eq!(bench.table.locks(), 1);
    assert_eq!(bench.table.flush(registration, Flush { structure: Some(STRUCTURE), keep: 1, ..ALL }), Ok(1));
    assert_eq!(bench.table.locks(), 0, "an event that is discarded gives back its lock");
    assert_eq!(bench.taken(registration), [(1, 4)]);
    assert_eq!(bench.table.flush(99, ALL), Err(InvalidRefnum));
}

#[test]
fn a_flush_by_time_takes_only_what_is_older_also_when_the_timer_wraps() {
    let mut bench = Bench::new();
    let event = bench.event();
    let registration = bench.register(vec![source(&[event])]);
    bench.generate_at(u32::MAX - 5, event, 1, false);
    bench.generate_at(3, event, 2, false);
    bench.generate_at(9, event, 3, false);
    assert_eq!(bench.table.flush(registration, Flush { before: Some(9), ..ALL }), Ok(2));
    assert_eq!(bench.taken(registration), [(1, 3)]);
}

#[test]
fn a_flush_leaves_a_question_to_the_program() {
    let mut bench = Bench::new();
    let registration = bench.register(vec![]);
    let handler = Handler { structure: STRUCTURE, case: 0, locks: true, limit: 0, reference: 0, value_type: 0 };
    bench.table.ask([handler].into_iter(), EventData { filter: true, ..data(48, 0, 1) }, &mut bench.waits);
    assert_eq!(bench.table.flush(registration, Flush { structure: Some(STRUCTURE), ..ALL }), Ok(0));
    assert_eq!(bench.taken(registration), [(0, 1)]);
}

#[test]
fn a_refnum_of_one_run_names_nothing_in_the_next() {
    let mut bench = Bench::new();
    let event = bench.event();
    let registration = bench.register(vec![source(&[event])]);
    bench.generate(event, 1);
    bench.table = bench.table.of_next_run();
    let new = bench.event();
    assert_ne!(new, event);
    assert!(!bench.table.registrations.is_user_event(event));
    assert_eq!(bench.taken(registration), []);
}

#[test]
fn the_end_of_a_run_takes_its_user_events_and_its_registrations() {
    const RUN: u32 = 1;
    let mut registrations = Registrations::default();
    let (ours, its) = (registrations.create_user_event(PROGRAM), registrations.create_user_event(RUN));
    let listens = |event| vec![SourceChange::Listen(vec![Registered { object: EventObject::UserEvent(event), refnum: event }])];
    let kept = registrations.register(0, listens(ours), PROGRAM);
    let gone = registrations.register(0, listens(ours), RUN);
    registrations.release_owned(RUN);
    assert!(registrations.is_user_event(ours) && !registrations.is_user_event(its));
    assert!(registrations.registration(kept).is_ok() && registrations.registration(gone).is_err());
    assert_eq!(registrations.listening_to(EventObject::UserEvent(ours)).len(), 1);
}
