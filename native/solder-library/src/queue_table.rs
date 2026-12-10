//! LabVIEW's queues (DT-130), the table of one Run: each queue holds its elements as their flat bytes
//! (core/compiler/flat-values.mjs), so a queue holds any type, and the clumps that wait on it, to remove (Dequeue and
//! Preview on an empty queue) or to insert (Enqueue on a full one). A refnum names one Obtain of a queue: a named queue
//! obtained twice has two refnums, and lives until the last is released or one is released with force destroy.
//!
//! The table knows nothing of the scheduler: what it does to a waiting clump goes through `Waits`, whose `claim` says
//! whether this side won the wait (a timeout may have won it first) and whose `wake` resumes the clump. Each element
//! handed to a waiter goes through `Waits` too, into or out of the waiter's record.

use alloc::collections::VecDeque;
use alloc::vec::Vec;

/// A waiting clump: its id, the ticket of this wait, and the record of its node, where its element is.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Waiter {
    pub clump: u32,
    pub ticket: u32,
    pub record: u32,
}

/// How a waiting clump is told what happened, as core/compiler/queue-waits.mjs QUEUE_WAKE numbers it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(i32)]
pub enum Wake {
    Delivered = 1,
    Released = 3,
}

/// What the table does to waiting clumps (the scheduler's functions in the module; a record of calls in the tests).
pub trait Waits {
    /// Whether this caller won the wait, which it then must wake; false when its timeout already did.
    fn claim(&mut self, waiter: Waiter) -> bool;
    fn wake(&mut self, waiter: Waiter, how: Wake);
    /// Gives the element to a waiter that removes.
    fn deliver(&mut self, waiter: Waiter, element: &[u8]);
    /// The element of a waiter that inserts.
    fn element_of(&mut self, waiter: Waiter) -> Vec<u8>;
}

/// Why an operation did nothing: its refnum names no queue obtained and not released.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct InvalidRefnum;

/// Why Obtain Queue gave no refnum.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ObtainError {
    /// The named queue does not exist and was not to be created.
    NotFound,
    /// The named queue holds another type.
    OtherType,
}

/// What Get Queue Status reads.
#[derive(Debug, PartialEq, Eq)]
pub struct Status {
    pub max_size: i32,
    pub count: usize,
    pub pending_remove: usize,
    pub pending_insert: usize,
}

/// How a removal ends at once.
#[derive(Debug, PartialEq, Eq)]
pub enum Removal {
    Element(Vec<u8>),
    Empty,
}

/// What Lossy Enqueue Element pushed out of a full queue.
pub type Overflow = Option<Vec<u8>>;

#[derive(Clone, Copy, PartialEq, Eq)]
enum Removes {
    Dequeue,
    Preview,
}

#[derive(Clone, Copy, PartialEq, Eq)]
enum Inserts {
    Back,
    Front,
}

struct Queue {
    name: Vec<u8>,
    element_type: u32,
    /// The most elements it holds; -1 for no limit.
    max_size: i32,
    elements: VecDeque<Vec<u8>>,
    removers: VecDeque<(Waiter, Removes)>,
    inserters: VecDeque<(Waiter, Inserts)>,
    refnums: usize,
}

impl Queue {
    fn full(&self) -> bool {
        self.max_size >= 0 && self.elements.len() >= self.max_size as usize
    }
}

/// A refnum's slot index is in its low bits, a count of the slot's uses above, so a released refnum never names the
/// refnum that takes its slot next.
const SLOT_BITS: u32 = 16;
const SLOT_MASK: u32 = (1 << SLOT_BITS) - 1;
/// The slots a table has at most: one fewer than the index bits name, since a refnum is never 0 (LabVIEW's Not A Refnum).
const MOST_SLOTS: usize = SLOT_MASK as usize;

/// The queues of one Run and the refnums that name them.
#[derive(Default)]
pub struct QueueTable {
    queues: Vec<Option<Queue>>,
    /// For each refnum slot: its refnum and the index of its queue.
    refnums: Vec<Option<(u32, usize)>>,
    uses: u32,
}

impl QueueTable {
    pub fn new() -> Self {
        Self::default()
    }

    /// Obtain Queue: a new refnum of the named queue, or of a new queue (always for an empty name); and whether the
    /// queue is new.
    pub fn obtain(&mut self, name: &[u8], element_type: u32, max_size: i32, create: bool) -> Result<(u32, bool), ObtainError> {
        let existing = if name.is_empty() { None } else { self.named(name) };
        let (index, created) = match existing {
            Some(index) if self.queue(index).element_type != element_type => return Err(ObtainError::OtherType),
            Some(index) => (index, false),
            // Unnamed too: create if not found? F on no name is error 1100 (measured, reports/2026-12-10-queue-behaviour.md §7).
            None if !create => return Err(ObtainError::NotFound),
            None => (self.new_queue(name, element_type, max_size), true),
        };
        self.queue_mut(index).refnums += 1;
        Ok((self.new_refnum(index), created))
    }

    /// Enqueue Element (or At Opposite End): the element goes in, or the queue is full and nothing changed.
    pub fn enqueue(&mut self, refnum: u32, element: Vec<u8>, at_front: bool, waits: &mut impl Waits) -> Result<bool, InvalidRefnum> {
        let index = self.index_of(refnum)?;
        if self.queue(index).full() {
            return Ok(false);
        }
        self.insert(index, element, if at_front { Inserts::Front } else { Inserts::Back });
        self.serve_removers(index, waits);
        Ok(true)
    }

    /// Lossy Enqueue Element: the element goes in; a full queue first lets go of its oldest, which is given back.
    pub fn enqueue_lossy(&mut self, refnum: u32, element: Vec<u8>, waits: &mut impl Waits) -> Result<Overflow, InvalidRefnum> {
        let index = self.index_of(refnum)?;
        let queue = self.queue_mut(index);
        let overflow = if queue.full() { queue.elements.pop_front() } else { None };
        // A queue of size 0 holds nothing: what comes in goes out at once.
        if queue.max_size == 0 {
            return Ok(Some(element));
        }
        queue.elements.push_back(element);
        self.serve_removers(index, waits);
        Ok(overflow)
    }

    /// Dequeue Element (or Preview Queue Element, which leaves the element in).
    pub fn remove(&mut self, refnum: u32, preview: bool, waits: &mut impl Waits) -> Result<Removal, InvalidRefnum> {
        let index = self.index_of(refnum)?;
        let queue = self.queue_mut(index);
        let Some(front) = queue.elements.front() else { return Ok(Removal::Empty) };
        if preview {
            return Ok(Removal::Element(front.clone()));
        }
        let element = queue.elements.pop_front().unwrap_or_default();
        self.serve_inserters(index, waits);
        Ok(Removal::Element(element))
    }

    /// The clump of `waiter` waits to remove from the queue of `refnum`, found empty under the same lock.
    pub fn wait_to_remove(&mut self, refnum: u32, waiter: Waiter, preview: bool) -> Result<(), InvalidRefnum> {
        let index = self.index_of(refnum)?;
        self.queue_mut(index).removers.push_back((waiter, if preview { Removes::Preview } else { Removes::Dequeue }));
        Ok(())
    }

    /// The clump of `waiter` waits to insert the element in its record, the queue found full under the same lock.
    pub fn wait_to_insert(&mut self, refnum: u32, waiter: Waiter, at_front: bool) -> Result<(), InvalidRefnum> {
        let index = self.index_of(refnum)?;
        self.queue_mut(index).inserters.push_back((waiter, if at_front { Inserts::Front } else { Inserts::Back }));
        Ok(())
    }

    /// The wait of `record` ended by its timeout: it leaves the queue that held it.
    pub fn forget(&mut self, record: u32) {
        for queue in self.queues.iter_mut().flatten() {
            queue.removers.retain(|(waiter, _)| waiter.record != record);
            queue.inserters.retain(|(waiter, _)| waiter.record != record);
        }
    }

    /// Flush Queue: every element, oldest first, taken out.
    pub fn flush(&mut self, refnum: u32, waits: &mut impl Waits) -> Result<Vec<Vec<u8>>, InvalidRefnum> {
        let index = self.index_of(refnum)?;
        let elements = self.queue_mut(index).elements.drain(..).collect();
        self.serve_inserters(index, waits);
        Ok(elements)
    }

    /// Get Queue Status, and the elements (copies) when `with_elements`.
    pub fn status(&self, refnum: u32, with_elements: bool) -> Result<(Status, Vec<Vec<u8>>, &[u8]), InvalidRefnum> {
        let queue = self.queue(self.index_of(refnum)?);
        let status = Status { max_size: queue.max_size, count: queue.elements.len(), pending_remove: queue.removers.len(), pending_insert: queue.inserters.len() };
        let elements = if with_elements { queue.elements.iter().cloned().collect() } else { Vec::new() };
        Ok((status, elements, &queue.name))
    }

    /// Release Queue: the refnum stops naming the queue; the queue goes when its last refnum does, or at once with
    /// `force`, and then its waiters are woken released. Gives the name and, when the queue went, its elements.
    pub fn release(&mut self, refnum: u32, force: bool, waits: &mut impl Waits) -> Result<(Vec<u8>, Vec<Vec<u8>>), InvalidRefnum> {
        let index = self.index_of(refnum)?;
        self.refnums[(refnum & SLOT_MASK) as usize - 1] = None;
        let queue = self.queue_mut(index);
        queue.refnums -= 1;
        let name = queue.name.clone();
        if queue.refnums > 0 && !force {
            return Ok((name, Vec::new()));
        }
        Ok((name, self.destroy(index, waits)))
    }

    fn destroy(&mut self, index: usize, waits: &mut impl Waits) -> Vec<Vec<u8>> {
        for slot in self.refnums.iter_mut() {
            if matches!(slot, Some((_, queue)) if *queue == index) {
                *slot = None;
            }
        }
        let mut queue = self.queues[index].take().expect("a queue a refnum names exists");
        let waiters = queue.removers.drain(..).map(|(waiter, _)| waiter).chain(queue.inserters.drain(..).map(|(waiter, _)| waiter));
        for waiter in waiters.collect::<Vec<_>>() {
            if waits.claim(waiter) {
                waits.wake(waiter, Wake::Released);
            }
        }
        queue.elements.into_iter().collect()
    }

    /// Hands what the queue holds to the clumps waiting to remove, oldest wait first; a preview takes a copy.
    fn serve_removers(&mut self, index: usize, waits: &mut impl Waits) {
        loop {
            let queue = self.queue_mut(index);
            let (Some(front), Some(&(waiter, removes))) = (queue.elements.front(), queue.removers.front()) else { return };
            queue.removers.pop_front();
            if !waits.claim(waiter) {
                continue;
            }
            let element = if removes == Removes::Preview { front.clone() } else { queue.elements.pop_front().unwrap_or_default() };
            waits.deliver(waiter, &element);
            waits.wake(waiter, Wake::Delivered);
            if removes == Removes::Dequeue {
                self.serve_inserters(index, waits);
            }
        }
    }

    /// Lets the clumps waiting to insert put their elements in while there is room, oldest wait first.
    fn serve_inserters(&mut self, index: usize, waits: &mut impl Waits) {
        loop {
            let queue = self.queue_mut(index);
            if queue.full() {
                return;
            }
            let Some((waiter, inserts)) = queue.inserters.pop_front() else { return };
            if !waits.claim(waiter) {
                continue;
            }
            let element = waits.element_of(waiter);
            self.insert(index, element, inserts);
            waits.wake(waiter, Wake::Delivered);
            self.serve_removers(index, waits);
        }
    }

    fn insert(&mut self, index: usize, element: Vec<u8>, inserts: Inserts) {
        let elements = &mut self.queue_mut(index).elements;
        match inserts {
            Inserts::Back => elements.push_back(element),
            Inserts::Front => elements.push_front(element),
        }
    }

    fn named(&self, name: &[u8]) -> Option<usize> {
        self.queues.iter().position(|queue| matches!(queue, Some(queue) if queue.name == name))
    }

    fn new_queue(&mut self, name: &[u8], element_type: u32, max_size: i32) -> usize {
        let queue = Queue { name: name.to_vec(), element_type, max_size, elements: VecDeque::new(), removers: VecDeque::new(), inserters: VecDeque::new(), refnums: 0 };
        place_in_free_slot(&mut self.queues, queue)
    }

    fn new_refnum(&mut self, queue: usize) -> u32 {
        self.uses = self.uses.wrapping_add(1);
        let slot = place_in_free_slot(&mut self.refnums, (0, queue));
        assert!(slot < MOST_SLOTS, "a Run holds at most {MOST_SLOTS} queue refnums at once");
        let refnum = (self.uses << SLOT_BITS) | (slot as u32 + 1);
        self.refnums[slot] = Some((refnum, queue));
        refnum
    }

    fn index_of(&self, refnum: u32) -> Result<usize, InvalidRefnum> {
        let slot = (refnum & SLOT_MASK) as usize;
        match self.refnums.get(slot.wrapping_sub(1)) {
            Some(Some((held, queue))) if *held == refnum => Ok(*queue),
            _ => Err(InvalidRefnum),
        }
    }

    fn queue(&self, index: usize) -> &Queue {
        self.queues[index].as_ref().expect("a queue a refnum names exists")
    }

    fn queue_mut(&mut self, index: usize) -> &mut Queue {
        self.queues[index].as_mut().expect("a queue a refnum names exists")
    }
}

fn place_in_free_slot<T>(slots: &mut Vec<Option<T>>, value: T) -> usize {
    match slots.iter().position(Option::is_none) {
        Some(free) => {
            slots[free] = Some(value);
            free
        }
        None => {
            slots.push(Some(value));
            slots.len() - 1
        }
    }
}

#[cfg(test)]
#[path = "queue_table_tests.rs"]
mod tests;
