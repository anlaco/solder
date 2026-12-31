//! A variant as bytes, for whoever is outside the module (DT-147 §2 and amendment of 2026-12-23 §6): its type, its data and its
//! attributes, each a name and a variant in the same form, texts and variants as a length and that many bytes. One that holds
//! nothing has no bytes at all. Neither way calls itself for the variants inside variants, however deep they go.

use alloc::vec::Vec;

use crate::ordered_tree::{Slot, Walk};
use crate::variant_type::{push_count, push_text, Reader};
use crate::variant_value::{Attribute, Attributes, Variant};

/// The most bytes a variant is written as. One whose attributes share a value again and again is small in memory and has no
/// end as bytes; no block of the Run's memory is larger than this either.
const MOST_BYTES: usize = 1 << 30;
const LENGTH_BYTES: usize = 4;

/// The bytes of `variant`; `None` when they would be too many.
pub fn write(variant: &Variant) -> Option<Vec<u8>> {
    write_within(variant, MOST_BYTES)
}

/// The type, the data and how many attributes follow.
fn push_head(variant: &Variant, into: &mut Vec<u8>) {
    let count = variant.attributes().map_or(0, Attributes::len);
    if variant.type_bytes().is_empty() && count == 0 {
        return;
    }
    push_text(variant.type_bytes(), into);
    push_text(variant.data(), into);
    push_count(count, into);
}

/// A variant half written: its attributes still to write, and where its length goes.
struct Writing<'a> {
    rest: Option<Walk<'a, Attribute>>,
    length_at: usize,
}

fn write_within(variant: &Variant, most: usize) -> Option<Vec<u8>> {
    let mut block = Vec::new();
    push_head(variant, &mut block);
    let mut open = Vec::from([Writing { rest: variant.attributes().map(Attributes::walk), length_at: 0 }]);
    while let Some(writing) = open.last_mut() {
        if block.len() > most {
            return None;
        }
        if let Some(attribute) = writing.rest.as_mut().and_then(Iterator::next) {
            push_text(&attribute.name, &mut block);
            let length_at = block.len();
            push_count(0, &mut block);
            push_head(&attribute.value, &mut block);
            open.push(Writing { rest: attribute.value.attributes().map(Attributes::walk), length_at });
            continue;
        }
        let length_at = writing.length_at;
        open.pop();
        if !open.is_empty() {
            let length = (block.len() - length_at - LENGTH_BYTES) as u32;
            block[length_at..length_at + LENGTH_BYTES].copy_from_slice(&length.to_le_bytes());
        }
    }
    Some(block)
}

/// A variant half read: its name in the one it is an attribute of, and the attributes read so far.
struct Reading<'a> {
    name: &'a [u8],
    type_bytes: &'a [u8],
    data: &'a [u8],
    count: usize,
    rest: Reader<'a>,
    slots: Vec<Slot<Attribute>>,
}

impl<'a> Reading<'a> {
    fn begin(name: &'a [u8], block: &'a [u8]) -> Option<Self> {
        let mut rest = Reader::new(block);
        if block.is_empty() {
            return Some(Reading { name, type_bytes: &[], data: &[], count: 0, rest, slots: Vec::new() });
        }
        Some(Reading { name, type_bytes: rest.text()?, data: rest.text()?, count: rest.count()?, rest, slots: Vec::new() })
    }

    /// The next attribute, begun; `None` for a name that is empty, repeated or out of order, or bytes cut short.
    fn next_attribute(&mut self) -> Option<Self> {
        let (name, block) = (self.rest.text()?, self.rest.text()?);
        let is_in_order = self.slots.last().map_or(!name.is_empty(), |last| *last.entry.name < *name);
        if is_in_order { Reading::begin(name, block) } else { None }
    }
}

/// The variant of `block`; `None` for bytes that `write` does not give, since a tree out of order would answer wrong.
pub fn read(block: &[u8]) -> Option<Variant> {
    let mut open = Vec::from([Reading::begin(&[], block)?]);
    loop {
        let reading = open.last_mut()?;
        if reading.slots.len() < reading.count {
            let attribute = reading.next_attribute()?;
            open.push(attribute);
            continue;
        }
        let done = open.pop()?;
        if !done.rest.rest().is_empty() {
            return None;
        }
        let variant = Variant::with_attributes(done.type_bytes, done.data, Attributes::of_ordered(done.slots));
        match open.last_mut() {
            Some(holder) => holder.slots.push(Slot::of(Attribute { name: done.name.into(), value: variant })),
            None => return Some(variant),
        }
    }
}

#[cfg(test)]
#[path = "variant_codec_tests.rs"]
mod tests;
