//! LabVIEW's occurrences (DT-170 §4), those of one Run: each holds the number of its last Set and the clumps that wait on it, and
//! carries no data. What a Wait node remembers was measured (labview-captures/reports/2026-12-26-synchronization.md): the last
//! occurrence it waited on and the Set it found there. So, unlike a notifier's, a node that waits on one, on another and on the first
//! again is answered each time.

use alloc::vec::Vec;

use crate::refnum_table::{PROGRAM, InvalidRefnum, RefnumTable};
use crate::remembered::{Remembered, SendNumber};
use crate::waits::{Waiter, Waits, Wake};

/// An occurrence has neither name nor data type, by which a refnum table tells the objects of the other kinds apart.
const NO_NAME: &[u8] = b"";
const NO_DATA_TYPE: u32 = 0;
/// The number of an occurrence that nobody has set.
const NEVER_SET: SendNumber = 0;

#[derive(Default)]
struct Occurrence {
    /// The number of its last Set.
    set: SendNumber,
    waiters: Vec<Waiter>,
}

/// The occurrences of one Run. None of them is released: there is one for each Generate Occurrence node.
#[derive(Default)]
pub struct OccurrenceTable {
    occurrences: RefnumTable<Occurrence>,
    /// The refnum each Generate Occurrence gave, by the node's record.
    generated: Vec<(u32, u32)>,
    sets: SendNumber,
    /// The Set each Wait node found in the occurrence it waited on last. Sets are numbered over the whole Run, so the number tells the
    /// occurrence too.
    remembered: Remembered,
}

impl OccurrenceTable {
    pub fn new() -> Self {
        Self::default()
    }

    /// The occurrences of the next Run: each Generate Occurrence keeps the one it has, so a refnum that the program kept still names
    /// it, but none is set and no node remembers any (DT-170, "Differences from LabVIEW").
    pub fn of_next_run(mut self) -> Self {
        for occurrence in self.occurrences.objects_mut() {
            *occurrence = Occurrence::default();
        }
        Self { occurrences: self.occurrences, generated: self.generated, ..Self::default() }
    }

    /// Generate Occurrence: the occurrence of the node of `record`, the same every time it runs (measured in a loop).
    pub fn generate(&mut self, record: u32) -> u32 {
        if let Some((_, refnum)) = self.generated.iter().find(|(node, _)| *node == record) {
            return *refnum;
        }
        let Ok((refnum, _)) = self.occurrences.obtain(NO_NAME, NO_DATA_TYPE, true, PROGRAM, Occurrence::default) else {
            unreachable!("an object without a name is always created");
        };
        self.generated.push((record, refnum));
        refnum
    }

    /// Set Occurrence: every clump that waits on it goes on.
    pub fn set(&mut self, refnum: u32, waits: &mut impl Waits) -> Result<(), InvalidRefnum> {
        let occurrence = self.occurrences.object_mut(refnum)?;
        self.sets += 1;
        occurrence.set = self.sets;
        for waiter in core::mem::take(&mut occurrence.waiters) {
            if waits.claim(waiter) {
                self.remembered.set(waiter.record, self.sets);
                waits.wake(waiter, Wake::Delivered);
            }
        }
        Ok(())
    }

    /// The first step of a Wait: whether the node of `record` finds a Set it has not had from this occurrence since it began to wait on
    /// it; never with `ignore_previous`. The node remembers what it found though it ignored it, and a refnum of nothing makes it forget
    /// (both measured).
    pub fn is_news(&mut self, refnum: u32, record: u32, ignore_previous: bool) -> Result<bool, InvalidRefnum> {
        let found = self.occurrences.object(refnum).map(|occurrence| occurrence.set);
        let had = self.remembered.of(record);
        self.remembered.set(record, found.unwrap_or(NEVER_SET));
        found.map(|set| !ignore_previous && set != NEVER_SET && set != had)
    }

    /// The clump of `waiter` waits on the occurrence, found without news under the same lock.
    pub fn wait(&mut self, refnum: u32, waiter: Waiter) -> Result<(), InvalidRefnum> {
        self.occurrences.object_mut(refnum)?.waiters.push(waiter);
        Ok(())
    }

    /// The wait of `record` timed out: its occurrence holds it no more.
    pub fn forget(&mut self, record: u32) {
        for occurrence in self.occurrences.objects_mut() {
            occurrence.waiters.retain(|waiter| waiter.record != record);
        }
    }
}

#[cfg(test)]
#[path = "occurrence_table_tests.rs"]
mod tests;
