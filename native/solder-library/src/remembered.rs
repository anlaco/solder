//! What a Wait node remembers from one call to the next (DT-170 §3): the number of a Send of the Run, or of a Set of an occurrence.
//! It is state of the node in each instance of its OVI, so it is kept by the address of the node's record, in the Run's tables, and
//! a new Run begins without it.

use alloc::vec::Vec;

/// The number of a Send, or of a Set, of the Run, from 1; 0 comes before them all.
pub type SendNumber = u64;

/// The number each Wait node remembers, by its record: as many as nodes there are, so they are few.
#[derive(Default)]
pub struct Remembered(Vec<(u32, SendNumber)>);

impl Remembered {
    pub fn of(&self, node: u32) -> SendNumber {
        self.0.iter().find(|(held, _)| *held == node).map_or(0, |(_, number)| *number)
    }
    pub fn set(&mut self, node: u32, number: SendNumber) {
        match self.0.iter_mut().find(|(held, _)| *held == node) {
            Some((_, remembered)) => *remembered = number,
            None => self.0.push((node, number)),
        }
    }
}
