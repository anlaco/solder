//! The refnums of one kind of object of a Run, queues, notifiers or occurrences (DT-170 §1), and the names that find them. A refnum names one
//! Obtain: a named object obtained twice has two refnums, and lives until the last is released or one is released with force. Each kind
//! has a table of its own, so a queue and a notifier may have the same name.

use alloc::vec::Vec;

/// Why an operation did nothing: its refnum names no object obtained and not released.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct InvalidRefnum;

/// Why an Obtain gave no refnum.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ObtainError {
    /// The object does not exist and was not to be created.
    NotFound,
    /// The named object holds another type.
    OtherType,
}

struct Obtained<Object> {
    name: Vec<u8>,
    data_type: u32,
    refnums: usize,
    object: Object,
}

/// A refnum's slot index is in its low bits, a count of the slot's uses above, so a released refnum never names the
/// refnum that takes its slot next.
const SLOT_BITS: u32 = 16;
const SLOT_MASK: u32 = (1 << SLOT_BITS) - 1;
/// The slots a table has at most: one fewer than the index bits name, since a refnum is never 0 (LabVIEW's Not A Refnum).
const MOST_SLOTS: usize = SLOT_MASK as usize;

/// The owner that is no run of an OVI but the program, with which everything ends.
pub const PROGRAM: u32 = 0;

/// What a refnum's slot holds: the refnum, the index of its object and the run that obtained it (DT-190), whose end releases it.
#[derive(Clone, Copy)]
struct Named {
    refnum: u32,
    object: usize,
    owner: u32,
}

/// The objects of one kind and the refnums that name them.
pub struct RefnumTable<Object> {
    objects: Vec<Option<Obtained<Object>>>,
    refnums: Vec<Option<Named>>,
    uses: u32,
}

impl<Object> Default for RefnumTable<Object> {
    fn default() -> Self {
        Self { objects: Vec::new(), refnums: Vec::new(), uses: 0 }
    }
}

impl<Object> RefnumTable<Object> {
    /// The table of the Run after this one's: empty, and counting its uses on from here, so a refnum that the program kept (an
    /// uninitialized shift register's value goes from one Run to the next) names nothing instead of what the new Run obtains.
    pub fn of_next_run(&self) -> Self {
        Self { uses: self.uses, ..Self::default() }
    }

    /// A new refnum of the named object, or of the one `new` makes (always for an empty name), obtained by the run `owner`; and whether it is new.
    pub fn obtain(&mut self, name: &[u8], data_type: u32, create: bool, owner: u32, new: impl FnOnce() -> Object) -> Result<(u32, bool), ObtainError> {
        let existing = if name.is_empty() { None } else { self.named(name) };
        let (index, created) = match existing {
            Some(index) if self.obtained(index).data_type != data_type => return Err(ObtainError::OtherType),
            Some(index) => (index, false),
            // Unnamed too: create if not found? F on no name is error 1100 (measured, reports/2026-12-10-queue-behaviour.md §7).
            None if !create => return Err(ObtainError::NotFound),
            None => (place_in_free_slot(&mut self.objects, Obtained { name: name.to_vec(), data_type, refnums: 0, object: new() }), true),
        };
        self.obtained_mut(index).refnums += 1;
        Ok((self.new_refnum(index, owner), created))
    }

    pub fn object(&self, refnum: u32) -> Result<&Object, InvalidRefnum> {
        Ok(&self.obtained(self.index_of(refnum)?).object)
    }

    pub fn object_mut(&mut self, refnum: u32) -> Result<&mut Object, InvalidRefnum> {
        let index = self.index_of(refnum)?;
        Ok(&mut self.obtained_mut(index).object)
    }

    pub fn name(&self, refnum: u32) -> Result<&[u8], InvalidRefnum> {
        Ok(&self.obtained(self.index_of(refnum)?).name)
    }

    pub fn objects_mut(&mut self) -> impl Iterator<Item = &mut Object> {
        self.objects.iter_mut().flatten().map(|obtained| &mut obtained.object)
    }

    /// The refnum stops naming its object, which goes, and is given back, with its last refnum or at once with `force`.
    pub fn release(&mut self, refnum: u32, force: bool) -> Result<Option<Object>, InvalidRefnum> {
        let index = self.index_of(refnum)?;
        self.refnums[(refnum & SLOT_MASK) as usize - 1] = None;
        let obtained = self.obtained_mut(index);
        obtained.refnums -= 1;
        if obtained.refnums > 0 && !force {
            return Ok(None);
        }
        for slot in self.refnums.iter_mut() {
            if matches!(slot, Some(named) if named.object == index) {
                *slot = None;
            }
        }
        Ok(self.objects[index].take().map(|obtained| obtained.object))
    }

    /// The refnums that the run `owner` obtained and nobody has released.
    pub fn owned_by(&self, owner: u32) -> Vec<u32> {
        self.refnums.iter().flatten().filter(|named| named.owner == owner).map(|named| named.refnum).collect()
    }

    /// Whether the run `owner` has obtained a refnum that nobody has released.
    pub fn is_owner(&self, owner: u32) -> bool {
        self.refnums.iter().flatten().any(|named| named.owner == owner)
    }

    fn named(&self, name: &[u8]) -> Option<usize> {
        self.objects.iter().position(|obtained| matches!(obtained, Some(obtained) if obtained.name == name))
    }

    fn new_refnum(&mut self, object: usize, owner: u32) -> u32 {
        self.uses = self.uses.wrapping_add(1);
        let slot = place_in_free_slot(&mut self.refnums, Named { refnum: 0, object, owner });
        assert!(slot < MOST_SLOTS, "a Run holds at most {MOST_SLOTS} refnums of a kind at once");
        let refnum = (self.uses << SLOT_BITS) | (slot as u32 + 1);
        self.refnums[slot] = Some(Named { refnum, object, owner });
        refnum
    }

    fn index_of(&self, refnum: u32) -> Result<usize, InvalidRefnum> {
        let slot = (refnum & SLOT_MASK) as usize;
        match self.refnums.get(slot.wrapping_sub(1)) {
            Some(Some(named)) if named.refnum == refnum => Ok(named.object),
            _ => Err(InvalidRefnum),
        }
    }

    fn obtained(&self, index: usize) -> &Obtained<Object> {
        self.objects[index].as_ref().expect("an object a refnum names exists")
    }

    fn obtained_mut(&mut self, index: usize) -> &mut Obtained<Object> {
        self.objects[index].as_mut().expect("an object a refnum names exists")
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
