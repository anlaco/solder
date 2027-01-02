//! The notifier table's rules, apart from the scheduler, each as measured in LabVIEW 2026 Q3
//! (labview-captures/reports/2026-12-26-synchronization.md). `Recorder` stands for the scheduler.

use super::*;
use crate::refnum_table::PROGRAM;
use alloc::vec;

#[derive(Default)]
struct Recorder {
    claimed: Vec<u32>,
    woken: Vec<(u32, Wake)>,
    delivered: Vec<(u32, News)>,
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

impl NotificationWaits for Recorder {
    fn deliver(&mut self, waiter: Waiter, news: &News) {
        self.delivered.push((waiter.clump, news.clone()));
    }
}

const DBL: u32 = 7;
const NODE: u32 = 1000;
const PLAIN: WaitKind = WaitKind { several: false, history: false };
const HISTORY: WaitKind = WaitKind { several: false, history: true };
const MULTIPLE: WaitKind = WaitKind { several: true, history: false };
const MULTIPLE_HISTORY: WaitKind = WaitKind { several: true, history: true };
const KINDS: [WaitKind; 4] = [PLAIN, HISTORY, MULTIPLE, MULTIPLE_HISTORY];

fn waiter(clump: u32) -> Waiter {
    Waiter { clump, ticket: clump + 100, record: clump + 1000 }
}

fn unnamed(table: &mut NotifierTable) -> u32 {
    table.obtain(b"", DBL, true, PROGRAM).unwrap().0
}

/// Notifiers a, b and c, each sent its number in that order.
fn three_sent(table: &mut NotifierTable) -> [u32; 3] {
    [1, 2, 3].map(|value| {
        let refnum = unnamed(table);
        table.send(refnum, vec![value], &mut Recorder::default()).unwrap();
        refnum
    })
}

/// What one node of `kind` answers turn by turn, waiting on the notifiers each turn's letters name; "-" for a timeout.
fn turns(kind: WaitKind, order: &str) -> String {
    let mut table = NotifierTable::new();
    let refnums = three_sent(&mut table);
    let answers = order.split(' ').map(|letters| {
        let waited: Vec<u32> = letters.bytes().map(|letter| refnums[(letter - b'a') as usize]).collect();
        let news = table.news(&waited, NODE, kind, false).unwrap();
        let named: String = news.iter().map(|one| char::from(b'a' + one.notification[0] - 1)).collect();
        if named.is_empty() { "-".into() } else { named }
    });
    answers.collect::<Vec<String>>().join(" ")
}

#[test]
fn a_wait_remembers_one_number_that_of_the_notifier_it_waited_on_last() {
    assert_eq!(turns(PLAIN, "c a a b b a c"), "c - - b - - c");
    assert_eq!(turns(PLAIN, "a b c a b"), "a b c - b");
    assert_eq!(turns(PLAIN, "b a b a b"), "b - b - b");
}

#[test]
fn with_notifier_history_a_wait_remembers_a_number_for_each_notifier() {
    assert_eq!(turns(HISTORY, "c a a b b a c"), "c a - b - - -");
}

#[test]
fn a_wait_on_several_remembers_the_greatest_it_answered_and_with_history_one_for_each() {
    assert_eq!(turns(MULTIPLE, "bb aa ca ab bb cc"), "bb - c - - -");
    assert_eq!(turns(MULTIPLE_HISTORY, "bb aa ca ab bb cc"), "bb aa c - - -");
}

#[test]
fn a_notifier_never_sent_is_remembered_as_older_than_all_and_one_cancelled_as_it_was_sent() {
    let mut table = NotifierTable::new();
    let [first, second] = [unnamed(&mut table), unnamed(&mut table)];
    let mut waits = Recorder::default();
    table.send(first, vec![1], &mut waits).unwrap();
    let answers = |table: &mut NotifierTable, node| [first, second, first].map(|refnum| table.news(&[refnum], node, PLAIN, false).unwrap().len());
    assert_eq!(answers(&mut table, NODE), [1, 0, 1]);
    table.send(second, vec![2], &mut waits).unwrap();
    assert_eq!(table.cancel(second), Ok(Some(vec![2])));
    assert_eq!(answers(&mut table, NODE + 1), [1, 0, 0]);
}

#[test]
fn what_a_wait_ignores_is_seen_unless_it_waits_on_several() {
    for (kind, answered) in [(PLAIN, 0), (HISTORY, 0), (MULTIPLE, 1), (MULTIPLE_HISTORY, 1)] {
        let mut table = NotifierTable::new();
        let [first, ..] = three_sent(&mut table);
        assert!(table.news(&[first], NODE, kind, true).unwrap().is_empty());
        assert_eq!(table.news(&[first], NODE, kind, false).unwrap().len(), answered, "{kind:?}");
    }
}

#[test]
fn one_send_wakes_every_wait_once_and_none_of_them_answers_it_again() {
    let (mut table, mut waits) = (NotifierTable::new(), Recorder::default());
    let [first, second] = [unnamed(&mut table), unnamed(&mut table)];
    for (clump, kind) in KINDS.into_iter().enumerate() {
        let refnums: &[u32] = if kind.several { &[second, first, first] } else { &[first] };
        table.wait(refnums, waiter(clump as u32), kind).unwrap();
    }
    assert_eq!(table.status(first).unwrap().waiting, KINDS.len());
    table.send(first, vec![6], &mut waits).unwrap();
    assert_eq!(waits.woken, [0, 1, 2, 3].map(|clump| (clump, Wake::Delivered)));
    assert!(waits.delivered.iter().all(|(_, news)| *news == News { refnum: first, notification: vec![6] }));
    assert_eq!((table.status(first).unwrap().waiting, table.status(second).unwrap().waiting), (0, 0));
    table.send(second, vec![7], &mut waits).unwrap();
    assert_eq!(waits.woken.len(), KINDS.len(), "the second Send finds nobody waiting");
    for (clump, kind) in KINDS.into_iter().enumerate() {
        assert!(table.news(&[first], waiter(clump as u32).record, kind, false).unwrap().is_empty(), "{kind:?}");
    }
}

#[test]
fn a_send_takes_the_place_of_the_one_before_and_a_cancel_leaves_nothing() {
    let (mut table, mut waits) = (NotifierTable::new(), Recorder::default());
    let notifier = unnamed(&mut table);
    for value in [1, 2] {
        table.send(notifier, vec![value], &mut waits).unwrap();
    }
    assert_eq!(table.status(notifier).unwrap().notification, Some(vec![2]));
    assert_eq!(table.cancel(notifier), Ok(Some(vec![2])));
    assert_eq!(table.cancel(notifier), Ok(None));
    assert!(table.news(&[notifier], NODE, PLAIN, false).unwrap().is_empty());
}

#[test]
fn releasing_a_refnum_ends_the_waits_by_it_and_force_every_wait() {
    let (mut table, mut waits) = (NotifierTable::new(), Recorder::default());
    let [first, second, third] = [0; 3].map(|_| table.obtain(b"N", DBL, true, PROGRAM).unwrap().0);
    let other = unnamed(&mut table);
    table.send(first, vec![7], &mut waits).unwrap();
    table.wait(&[first], waiter(1), PLAIN).unwrap();
    table.wait(&[second], waiter(2), PLAIN).unwrap();
    table.wait(&[other, first], waiter(3), MULTIPLE).unwrap();
    assert_eq!(table.release(first, false, &mut waits), Ok((b"N".to_vec(), Some(vec![7]))));
    assert_eq!(waits.woken, [(1, Wake::Released), (3, Wake::Released)]);
    assert_eq!((table.status(second).unwrap().waiting, table.status(other).unwrap().waiting), (1, 0));
    table.release(third, true, &mut waits).unwrap();
    assert_eq!(waits.woken.last(), Some(&(2, Wake::Released)));
    assert_eq!(table.status(second), Err(InvalidRefnum));
}

#[test]
fn one_released_among_several_or_none_at_all_is_an_error() {
    let (mut table, mut waits) = (NotifierTable::new(), Recorder::default());
    let [first, second, _] = three_sent(&mut table);
    table.release(second, false, &mut waits).unwrap();
    assert_eq!(table.news(&[first, second], NODE, MULTIPLE, false), Err(InvalidRefnum));
    assert_eq!(table.news(&[], NODE, MULTIPLE, false), Err(InvalidRefnum));
    assert_eq!(table.news(&[first], NODE, MULTIPLE, false).unwrap().len(), 1, "the error left no trace");
}

#[test]
fn a_wait_its_timeout_won_is_passed_over_by_the_send_and_remembers_nothing_of_it() {
    let (mut table, mut waits) = (NotifierTable::new(), Recorder::default());
    let notifier = unnamed(&mut table);
    table.wait(&[notifier], waiter(1), PLAIN).unwrap();
    waits.claimed.push(waiter(1).ticket);
    table.send(notifier, vec![5], &mut waits).unwrap();
    assert!(waits.woken.is_empty() && waits.delivered.is_empty());
    assert_eq!(table.news(&[notifier], waiter(1).record, PLAIN, false).unwrap().len(), 1, "it was given nothing, so it is still news");
}
