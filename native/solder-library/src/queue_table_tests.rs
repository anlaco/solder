//! The queue table's rules, apart from the scheduler: `Recorder` stands for it, holding each waiter's element and
//! whether its timeout already won its wait.

use super::*;
use crate::refnum_table::PROGRAM;
use alloc::collections::BTreeMap;
use alloc::vec;

#[derive(Default)]
struct Recorder {
    timed_out: Vec<u32>,
    claimed: Vec<u32>,
    woken: Vec<(u32, Wake)>,
    records: BTreeMap<u32, Vec<u8>>,
}

impl Waits for Recorder {
    fn claim(&mut self, waiter: Waiter) -> bool {
        if self.timed_out.contains(&waiter.ticket) || self.claimed.contains(&waiter.ticket) {
            return false;
        }
        self.claimed.push(waiter.ticket);
        true
    }
    fn wake(&mut self, waiter: Waiter, how: Wake) {
        self.woken.push((waiter.clump, how));
    }
}

impl ElementWaits for Recorder {
    fn deliver(&mut self, waiter: Waiter, element: &[u8]) {
        self.records.insert(waiter.record, element.to_vec());
    }
    fn element_of(&mut self, waiter: Waiter) -> Vec<u8> {
        self.records.remove(&waiter.record).unwrap_or_default()
    }
}

const DBL: u32 = 7;
const UNLIMITED: i32 = -1;
fn waiter(clump: u32) -> Waiter {
    Waiter { clump, ticket: clump + 100, record: clump + 1000 }
}

fn unnamed(table: &mut QueueTable, max_size: i32) -> u32 {
    table.obtain(b"", DBL, max_size, true, PROGRAM).unwrap().0
}

fn take(table: &mut QueueTable, refnum: u32, waits: &mut Recorder) -> Removal {
    table.remove(refnum, false, waits).unwrap()
}

#[test]
fn elements_come_out_in_order_and_one_at_the_opposite_end_first() {
    let (mut table, mut waits) = (QueueTable::new(), Recorder::default());
    let queue = unnamed(&mut table, UNLIMITED);
    for element in [1, 2] {
        table.enqueue(queue, vec![element], false, &mut waits).unwrap();
    }
    table.enqueue(queue, vec![9], true, &mut waits).unwrap();
    let out: Vec<_> = (0..3).map(|_| take(&mut table, queue, &mut waits)).collect();
    assert_eq!(out, [Removal::Element(vec![9]), Removal::Element(vec![1]), Removal::Element(vec![2])]);
    assert_eq!(take(&mut table, queue, &mut waits), Removal::Empty);
}

#[test]
fn a_full_queue_takes_nothing_and_a_lossy_enqueue_pushes_out_the_oldest() {
    let (mut table, mut waits) = (QueueTable::new(), Recorder::default());
    let queue = unnamed(&mut table, 2);
    assert!(table.enqueue(queue, vec![1], false, &mut waits).unwrap());
    assert!(table.enqueue(queue, vec![2], false, &mut waits).unwrap());
    assert!(!table.enqueue(queue, vec![3], false, &mut waits).unwrap());
    assert_eq!(table.enqueue_lossy(queue, vec![3], &mut waits).unwrap(), Some(vec![1]));
    assert_eq!(table.flush(queue, &mut waits).unwrap(), [vec![2], vec![3]]);
    assert_eq!(table.enqueue_lossy(queue, vec![4], &mut waits).unwrap(), None);
}

#[test]
fn an_element_goes_straight_to_the_oldest_clump_waiting_and_a_preview_leaves_it_in() {
    let (mut table, mut waits) = (QueueTable::new(), Recorder::default());
    let queue = unnamed(&mut table, UNLIMITED);
    table.wait_to_remove(queue, waiter(1), true).unwrap();
    table.wait_to_remove(queue, waiter(2), false).unwrap();
    table.wait_to_remove(queue, waiter(3), false).unwrap();
    table.enqueue(queue, vec![5], false, &mut waits).unwrap();
    assert_eq!(waits.woken, [(1, Wake::Delivered), (2, Wake::Delivered)]);
    assert_eq!((waits.records[&1001].clone(), waits.records[&1002].clone()), (vec![5], vec![5]));
    assert_eq!(table.status(queue, false).unwrap().0, Status { max_size: UNLIMITED, count: 0, pending_remove: 1, pending_insert: 0 });
}

#[test]
fn a_wait_its_timeout_won_is_passed_over_and_forgotten() {
    let (mut table, mut waits) = (QueueTable::new(), Recorder::default());
    let queue = unnamed(&mut table, UNLIMITED);
    table.wait_to_remove(queue, waiter(1), false).unwrap();
    table.wait_to_remove(queue, waiter(2), false).unwrap();
    waits.timed_out.push(waiter(1).ticket);
    table.enqueue(queue, vec![5], false, &mut waits).unwrap();
    assert_eq!(waits.woken, [(2, Wake::Delivered)]);
    table.wait_to_remove(queue, waiter(3), false).unwrap();
    table.forget(waiter(3).record);
    assert_eq!(table.status(queue, false).unwrap().0.pending_remove, 0);
}

#[test]
fn room_made_by_a_dequeue_lets_the_oldest_waiting_insert_in() {
    let (mut table, mut waits) = (QueueTable::new(), Recorder::default());
    let queue = unnamed(&mut table, 1);
    table.enqueue(queue, vec![1], false, &mut waits).unwrap();
    waits.records.insert(waiter(4).record, vec![2]);
    table.wait_to_insert(queue, waiter(4), false).unwrap();
    assert_eq!(take(&mut table, queue, &mut waits), Removal::Element(vec![1]));
    assert_eq!(waits.woken, [(4, Wake::Delivered)]);
    assert_eq!(take(&mut table, queue, &mut waits), Removal::Element(vec![2]));
}

#[test]
fn a_named_queue_is_one_queue_with_a_refnum_for_each_obtain_until_the_last_release() {
    let (mut table, mut waits) = (QueueTable::new(), Recorder::default());
    let (first, created) = table.obtain(b"Q", DBL, UNLIMITED, true, PROGRAM).unwrap();
    let (second, created_again) = table.obtain(b"Q", DBL, UNLIMITED, true, PROGRAM).unwrap();
    assert!(created && !created_again && first != second);
    table.enqueue(first, vec![1], false, &mut waits).unwrap();
    assert_eq!(table.release(first, false, &mut waits).unwrap(), (b"Q".to_vec(), vec![]));
    assert_eq!(table.enqueue(first, vec![2], false, &mut waits), Err(InvalidRefnum));
    assert_eq!(take(&mut table, second, &mut waits), Removal::Element(vec![1]));
    assert_eq!(table.obtain(b"Q", 8, UNLIMITED, true, PROGRAM), Err(ObtainError::OtherType));
    assert_eq!(table.obtain(b"R", DBL, UNLIMITED, false, PROGRAM), Err(ObtainError::NotFound));
}

#[test]
fn a_destroyed_queue_wakes_its_waiters_released_and_its_refnums_name_nothing() {
    let (mut table, mut waits) = (QueueTable::new(), Recorder::default());
    let (first, _) = table.obtain(b"Q", DBL, UNLIMITED, true, PROGRAM).unwrap();
    let (second, _) = table.obtain(b"Q", DBL, UNLIMITED, true, PROGRAM).unwrap();
    table.wait_to_remove(second, waiter(1), false).unwrap();
    table.release(first, true, &mut waits).unwrap();
    assert_eq!(waits.woken, [(1, Wake::Released)]);
    assert_eq!(table.status(second, false).err(), Some(InvalidRefnum));
    let reused = unnamed(&mut table, UNLIMITED);
    assert_ne!(reused, first, "a released refnum never names the next queue in its slot");
    assert_eq!(table.status(first, false).err(), Some(InvalidRefnum));
}

#[test]
fn no_refnum_is_zero_and_a_refnum_never_obtained_names_nothing() {
    let (mut table, mut waits) = (QueueTable::new(), Recorder::default());
    let queue = unnamed(&mut table, UNLIMITED);
    assert_ne!(queue, 0);
    assert_eq!(table.remove(0, false, &mut waits), Err(InvalidRefnum));
    assert_eq!(table.remove(queue + 1, false, &mut waits), Err(InvalidRefnum));
}

#[test]
fn releasing_a_refnum_ends_the_waits_by_it_though_another_keeps_the_queue() {
    let (mut table, mut waits) = (QueueTable::new(), Recorder::default());
    let (first, _) = table.obtain(b"Q", DBL, 1, true, PROGRAM).unwrap();
    let (second, _) = table.obtain(b"Q", DBL, 1, true, PROGRAM).unwrap();
    table.wait_to_remove(first, waiter(1), false).unwrap();
    table.wait_to_remove(second, waiter(2), false).unwrap();
    table.wait_to_insert(first, waiter(3), false).unwrap();
    table.release(first, false, &mut waits).unwrap();
    assert_eq!(waits.woken, [(1, Wake::Released), (3, Wake::Released)]);
    assert_eq!(table.status(second, false).unwrap().0, Status { max_size: 1, count: 0, pending_remove: 1, pending_insert: 0 });
}

#[test]
fn the_end_of_a_run_releases_what_it_obtained_and_nothing_else() {
    const RUN: u32 = 1;
    let mut table = QueueTable::new();
    let (ours, _) = table.obtain(b"Q", DBL, UNLIMITED, true, PROGRAM).unwrap();
    let (its, _) = table.obtain(b"Q", DBL, UNLIMITED, true, RUN).unwrap();
    let (alone, _) = table.obtain(b"R", DBL, UNLIMITED, true, RUN).unwrap();
    table.release_owned(RUN, &mut Recorder::default());
    assert!(table.status(ours, false).is_ok());
    assert!(table.status(its, false).is_err() && table.status(alone, false).is_err());
    assert_eq!(table.obtain(b"R", DBL, UNLIMITED, false, PROGRAM), Err(ObtainError::NotFound));
}
