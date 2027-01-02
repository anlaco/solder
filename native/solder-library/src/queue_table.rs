//! LabVIEW's queues (DT-130), those of one Run: each holds its elements as their flat bytes (core/compiler/flat-values.ts),
//! so a queue holds any type, and the clumps that wait on it, to remove (Dequeue and Preview on an empty queue) or to
//! insert (Enqueue on a full one). Refnums and names are refnum_table.rs's; the waits, waits.rs's, and each element handed
//! to a waiter goes through `ElementWaits`, into or out of the waiter's record.

use alloc::collections::VecDeque;
use alloc::vec::Vec;

use crate::refnum_table::{InvalidRefnum, ObtainError, RefnumTable};
use crate::waits::{Waiter, Waits, Wake};

/// The waits of a queue: what passes between it and a waiter's record.
pub trait ElementWaits: Waits {
    /// Gives the element to a waiter that removes.
    fn deliver(&mut self, waiter: Waiter, element: &[u8]);
    /// The element of a waiter that inserts.
    fn element_of(&mut self, waiter: Waiter) -> Vec<u8>;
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

/// A clump waiting on a queue: the refnum it waits by, whose release ends its wait, and what it waits to do.
struct Pending<Action> {
    waiter: Waiter,
    refnum: u32,
    action: Action,
}

struct Queue {
    /// The most elements it holds; -1 for no limit.
    max_size: i32,
    elements: VecDeque<Vec<u8>>,
    removers: VecDeque<Pending<Removes>>,
    inserters: VecDeque<Pending<Inserts>>,
}

impl Queue {
    fn new(max_size: i32) -> Self {
        Self { max_size, elements: VecDeque::new(), removers: VecDeque::new(), inserters: VecDeque::new() }
    }

    fn full(&self) -> bool {
        self.max_size >= 0 && self.elements.len() >= self.max_size as usize
    }

    fn insert(&mut self, element: Vec<u8>, inserts: Inserts) {
        match inserts {
            Inserts::Back => self.elements.push_back(element),
            Inserts::Front => self.elements.push_front(element),
        }
    }

    /// Hands what the queue holds to the clumps waiting to remove, oldest wait first; a preview takes a copy.
    fn serve_removers(&mut self, waits: &mut impl ElementWaits) {
        while !self.elements.is_empty() {
            let Some(Pending { waiter, action, .. }) = self.removers.pop_front() else { return };
            if !waits.claim(waiter) {
                continue;
            }
            let element = if action == Removes::Preview { self.elements.front().cloned() } else { self.elements.pop_front() };
            waits.deliver(waiter, &element.unwrap_or_default());
            waits.wake(waiter, Wake::Delivered);
            if action == Removes::Dequeue {
                self.serve_inserters(waits);
            }
        }
    }

    /// Lets the clumps waiting to insert put their elements in while there is room, oldest wait first.
    fn serve_inserters(&mut self, waits: &mut impl ElementWaits) {
        while !self.full() {
            let Some(Pending { waiter, action, .. }) = self.inserters.pop_front() else { return };
            if !waits.claim(waiter) {
                continue;
            }
            let element = waits.element_of(waiter);
            self.insert(element, action);
            waits.wake(waiter, Wake::Delivered);
            self.serve_removers(waits);
        }
    }

    /// The waits `ends` picks by their refnum end released.
    fn end_waits(&mut self, waits: &mut impl Waits, ends: impl Fn(u32) -> bool) {
        let ended = self.removers.iter().map(|pending| (pending.waiter, pending.refnum)).chain(self.inserters.iter().map(|pending| (pending.waiter, pending.refnum)));
        for (waiter, _) in ended.filter(|(_, refnum)| ends(*refnum)) {
            if waits.claim(waiter) {
                waits.wake(waiter, Wake::Released);
            }
        }
        self.removers.retain(|pending| !ends(pending.refnum));
        self.inserters.retain(|pending| !ends(pending.refnum));
    }
}

/// The queues of one Run.
#[derive(Default)]
pub struct QueueTable {
    queues: RefnumTable<Queue>,
}

impl QueueTable {
    pub fn new() -> Self {
        Self::default()
    }

    /// The queues of the next Run, which has none of this one's.
    pub fn of_next_run(&self) -> Self {
        Self { queues: self.queues.of_next_run() }
    }

    /// Obtain Queue: a new refnum of the named queue, or of a new queue (always for an empty name); and whether the
    /// queue is new.
    pub fn obtain(&mut self, name: &[u8], element_type: u32, max_size: i32, create: bool, owner: u32) -> Result<(u32, bool), ObtainError> {
        self.queues.obtain(name, element_type, create, owner, || Queue::new(max_size))
    }

    /// Enqueue Element (or At Opposite End): the element goes in, or the queue is full and nothing changed.
    pub fn enqueue(&mut self, refnum: u32, element: Vec<u8>, at_front: bool, waits: &mut impl ElementWaits) -> Result<bool, InvalidRefnum> {
        let queue = self.queues.object_mut(refnum)?;
        if queue.full() {
            return Ok(false);
        }
        queue.insert(element, if at_front { Inserts::Front } else { Inserts::Back });
        queue.serve_removers(waits);
        Ok(true)
    }

    /// Lossy Enqueue Element: the element goes in; a full queue first lets go of its oldest, which is given back.
    pub fn enqueue_lossy(&mut self, refnum: u32, element: Vec<u8>, waits: &mut impl ElementWaits) -> Result<Overflow, InvalidRefnum> {
        let queue = self.queues.object_mut(refnum)?;
        let overflow = if queue.full() { queue.elements.pop_front() } else { None };
        // A queue of size 0 holds nothing: what comes in goes out at once.
        if queue.max_size == 0 {
            return Ok(Some(element));
        }
        queue.elements.push_back(element);
        queue.serve_removers(waits);
        Ok(overflow)
    }

    /// Dequeue Element (or Preview Queue Element, which leaves the element in).
    pub fn remove(&mut self, refnum: u32, preview: bool, waits: &mut impl ElementWaits) -> Result<Removal, InvalidRefnum> {
        let queue = self.queues.object_mut(refnum)?;
        let Some(front) = queue.elements.front() else { return Ok(Removal::Empty) };
        if preview {
            return Ok(Removal::Element(front.clone()));
        }
        let element = queue.elements.pop_front().unwrap_or_default();
        queue.serve_inserters(waits);
        Ok(Removal::Element(element))
    }

    /// The clump of `waiter` waits to remove from the queue of `refnum`, found empty under the same lock.
    pub fn wait_to_remove(&mut self, refnum: u32, waiter: Waiter, preview: bool) -> Result<(), InvalidRefnum> {
        let action = if preview { Removes::Preview } else { Removes::Dequeue };
        self.queues.object_mut(refnum)?.removers.push_back(Pending { waiter, refnum, action });
        Ok(())
    }

    /// The clump of `waiter` waits to insert the element in its record, the queue found full under the same lock.
    pub fn wait_to_insert(&mut self, refnum: u32, waiter: Waiter, at_front: bool) -> Result<(), InvalidRefnum> {
        let action = if at_front { Inserts::Front } else { Inserts::Back };
        self.queues.object_mut(refnum)?.inserters.push_back(Pending { waiter, refnum, action });
        Ok(())
    }

    /// The wait of `record` ended by its timeout: it leaves the queue that held it.
    pub fn forget(&mut self, record: u32) {
        for queue in self.queues.objects_mut() {
            queue.removers.retain(|pending| pending.waiter.record != record);
            queue.inserters.retain(|pending| pending.waiter.record != record);
        }
    }

    /// Flush Queue: every element, oldest first, taken out.
    pub fn flush(&mut self, refnum: u32, waits: &mut impl ElementWaits) -> Result<Vec<Vec<u8>>, InvalidRefnum> {
        let queue = self.queues.object_mut(refnum)?;
        let elements = queue.elements.drain(..).collect();
        queue.serve_inserters(waits);
        Ok(elements)
    }

    /// Get Queue Status, and the elements (copies) when `with_elements`.
    pub fn status(&self, refnum: u32, with_elements: bool) -> Result<(Status, Vec<Vec<u8>>, &[u8]), InvalidRefnum> {
        let queue = self.queues.object(refnum)?;
        let status = Status { max_size: queue.max_size, count: queue.elements.len(), pending_remove: queue.removers.len(), pending_insert: queue.inserters.len() };
        let elements = if with_elements { queue.elements.iter().cloned().collect() } else { Vec::new() };
        Ok((status, elements, self.queues.name(refnum)?))
    }

    /// Release Queue: the refnum stops naming the queue, and the clumps that wait by it are woken released, though another
    /// refnum keeps the queue (measured, reports/2026-12-26-synchronization.md); the queue goes when its last refnum does,
    /// or at once with `force`, and then every wait on it ends. Gives the name and, when the queue went, its elements.
    pub fn release(&mut self, refnum: u32, force: bool, waits: &mut impl Waits) -> Result<(Vec<u8>, Vec<Vec<u8>>), InvalidRefnum> {
        let name = self.queues.name(refnum)?.to_vec();
        self.queues.object_mut(refnum)?.end_waits(waits, |waited_by| waited_by == refnum);
        let Some(mut queue) = self.queues.release(refnum, force)? else { return Ok((name, Vec::new())) };
        queue.end_waits(waits, |_| true);
        Ok((name, queue.elements.into_iter().collect()))
    }

    pub fn is_owner(&self, owner: u32) -> bool {
        self.queues.is_owner(owner)
    }

    /// The run `owner` has ended: every refnum it obtained is released (DT-190).
    pub fn release_owned(&mut self, owner: u32, waits: &mut impl Waits) {
        for refnum in self.queues.owned_by(owner) {
            let _ = self.release(refnum, false, waits);
        }
    }
}

#[cfg(test)]
#[path = "queue_table_tests.rs"]
mod tests;
