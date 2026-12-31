//! The clumps that wait on an object of the Run, a queue (DT-130), a notifier or an occurrence (DT-170), as its table sees them. The tables know
//! nothing of the scheduler: what they do to a waiting clump goes through `Waits`, whose `claim` says whether this side won the wait
//! (its timeout, or another object it waits on too, may have won it first) and whose `wake` resumes the clump.

/// A waiting clump: its id, the ticket of this wait, and the record of its node, where what it waits for goes.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Waiter {
    pub clump: u32,
    pub ticket: u32,
    pub record: u32,
}

/// How a waiting clump is told what happened, as core/compiler/queue-waits.ts QUEUE_WAKE numbers it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
#[repr(i32)]
pub enum Wake {
    Delivered = 1,
    Released = 3,
}

/// What a table does to waiting clumps (the scheduler's functions in the module; a record of calls in the tests).
pub trait Waits {
    /// Whether this caller won the wait, which it then must wake.
    fn claim(&mut self, waiter: Waiter) -> bool;
    fn wake(&mut self, waiter: Waiter, how: Wake);
}
