//! The occurrence table's rules, apart from the scheduler, each as measured in LabVIEW 2026 Q3
//! (labview-captures/reports/2026-12-26-synchronization.md). `Recorder` stands for the scheduler.

use super::*;
use alloc::string::String;

#[derive(Default)]
struct Recorder {
    claimed: Vec<u32>,
    woken: Vec<(u32, Wake)>,
}

impl Waits for Recorder {
    fn claim(&mut self, waiter: Waiter) -> bool {
        let is_free = !self.claimed.contains(&waiter.ticket);
        self.claimed.push(waiter.ticket);
        is_free
    }
    fn wake(&mut self, waiter: Waiter, how: Wake) {
        self.woken.push((waiter.clump, how));
    }
}

const NODE: u32 = 1000;
const NOT_A_REFNUM: u32 = 0;

fn waiter(clump: u32) -> Waiter {
    Waiter { clump, ticket: clump + 100, record: clump + 1000 }
}

/// What one Wait node finds turn by turn in the occurrences `order` names, "s" for set and "-" for a timeout: a, b and c are set as
/// `sets` says, d never is and n is Not a Refnum.
fn turns(sets: &str, order: &str) -> String {
    let (mut table, mut waits) = (OccurrenceTable::new(), Recorder::default());
    let occurrences = [1, 2, 3, 4].map(|record| table.generate(record));
    let named = |letter: u8| if letter == b'n' { NOT_A_REFNUM } else { occurrences[(letter - b'a') as usize] };
    for letter in sets.bytes() {
        table.set(named(letter), &mut waits).unwrap();
    }
    order.bytes().map(|letter| if table.is_news(named(letter), NODE, false).unwrap_or(false) { 's' } else { '-' }).collect()
}

#[test]
fn a_wait_remembers_the_occurrence_it_waited_on_last_and_answers_any_other_again() {
    assert_eq!(turns("abc", "caabbac"), "ss-s-ss");
    assert_eq!(turns("abc", "abcab"), "sssss");
}

#[test]
fn an_occurrence_never_set_or_a_refnum_of_nothing_in_between_makes_it_answer_again() {
    assert_eq!(turns("ab", "adab"), "s-ss");
    assert_eq!(turns("ab", "anab"), "s-ss");
}

#[test]
fn two_sets_are_one_and_another_node_gets_it_too() {
    assert_eq!(turns("aa", "aa"), "s-");
    let mut table = OccurrenceTable::new();
    let occurrence = table.generate(1);
    table.set(occurrence, &mut Recorder::default()).unwrap();
    assert_eq!([NODE, NODE + 1].map(|node| table.is_news(occurrence, node, false)), [Ok(true), Ok(true)]);
}

#[test]
fn what_a_wait_ignores_is_seen_and_a_set_after_it_is_news() {
    let mut table = OccurrenceTable::new();
    let occurrence = table.generate(1);
    table.set(occurrence, &mut Recorder::default()).unwrap();
    assert_eq!([true, false, false].map(|ignore| table.is_news(occurrence, NODE, ignore)), [Ok(false); 3]);
    table.set(occurrence, &mut Recorder::default()).unwrap();
    assert_eq!(table.is_news(occurrence, NODE, false), Ok(true));
}

#[test]
fn a_generate_gives_the_same_occurrence_each_time_and_another_node_another() {
    let mut table = OccurrenceTable::new();
    let [first, again, other] = [1, 1, 2].map(|record| table.generate(record));
    assert_eq!(first, again);
    assert_ne!(first, other);
}

#[test]
fn one_set_wakes_every_wait_on_it_once_and_none_of_them_answers_it_again() {
    let (mut table, mut waits) = (OccurrenceTable::new(), Recorder::default());
    let [set, other] = [1, 2].map(|record| table.generate(record));
    for (clump, occurrence) in [(1, set), (2, set), (3, other)] {
        table.wait(occurrence, waiter(clump)).unwrap();
    }
    table.set(set, &mut waits).unwrap();
    assert_eq!(waits.woken, [(1, Wake::Delivered), (2, Wake::Delivered)]);
    assert_eq!(table.is_news(set, waiter(1).record, false), Ok(false));
}

#[test]
fn a_wait_its_timeout_won_is_passed_over_by_the_set_which_is_still_news_to_it() {
    let (mut table, mut waits) = (OccurrenceTable::new(), Recorder::default());
    let occurrence = table.generate(1);
    table.wait(occurrence, waiter(1)).unwrap();
    waits.claimed.push(waiter(1).ticket);
    table.set(occurrence, &mut waits).unwrap();
    assert!(waits.woken.is_empty());
    assert_eq!(table.is_news(occurrence, waiter(1).record, false), Ok(true));
}

#[test]
fn a_wait_that_timed_out_leaves_its_occurrence() {
    let (mut table, mut waits) = (OccurrenceTable::new(), Recorder::default());
    let occurrence = table.generate(1);
    table.wait(occurrence, waiter(1)).unwrap();
    table.forget(waiter(1).record);
    table.set(occurrence, &mut waits).unwrap();
    assert!(waits.claimed.is_empty());
}

#[test]
fn a_set_of_nothing_does_nothing() {
    let mut table = OccurrenceTable::new();
    assert_eq!(table.set(NOT_A_REFNUM, &mut Recorder::default()), Err(InvalidRefnum));
}

#[test]
fn in_the_next_run_a_node_keeps_its_occurrence_not_set_and_remembers_nothing() {
    let (mut table, mut waits) = (OccurrenceTable::new(), Recorder::default());
    let kept = table.generate(1);
    table.set(kept, &mut waits).unwrap();
    assert_eq!(table.is_news(kept, NODE, false), Ok(true));
    let mut next = table.of_next_run();
    assert_eq!(next.is_news(kept, NODE, false), Ok(false), "it begins unset");
    let other = next.generate(2);
    assert_eq!((next.generate(1), other != kept), (kept, true));
    next.set(kept, &mut waits).unwrap();
    assert_eq!(next.is_news(kept, NODE, false), Ok(true), "the first Set of this Run is not taken for the last one's");
}
