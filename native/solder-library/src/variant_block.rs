//! What a variant's block holds (DT-147 §2): the bytes of its type, the flat form of its data (core/compiler/flat-values.ts)
//! and its attributes, each a name and a variant's block of its own. A variant that holds nothing has no bytes at all, or
//! an empty type when it has attributes. Attributes are kept in the order of their names, which is how LabVIEW gives them.

use alloc::vec::Vec;

use crate::variant_type::{push_count, push_text, Reader};

/// A variant read from its block.
#[derive(Clone, Default, PartialEq, Debug)]
pub struct Variant<'a> {
    pub type_bytes: &'a [u8],
    pub data: &'a [u8],
    pub attributes: Vec<(&'a [u8], &'a [u8])>,
}

impl<'a> Variant<'a> {
    /// The variant of `block`; bytes that are not one's read as a variant that holds nothing.
    pub fn read(block: &'a [u8]) -> Self {
        Self::parse(block).unwrap_or_default()
    }

    fn parse(block: &'a [u8]) -> Option<Self> {
        let mut reader = Reader::new(block);
        let (type_bytes, data) = (reader.text()?, reader.text()?);
        let mut attributes = Vec::new();
        for _ in 0..reader.count()? {
            attributes.push((reader.text()?, reader.text()?));
        }
        Some(Variant { type_bytes, data, attributes })
    }

    pub fn block(&self) -> Vec<u8> {
        let mut block = Vec::new();
        if self.type_bytes.is_empty() && self.attributes.is_empty() {
            return block;
        }
        push_text(self.type_bytes, &mut block);
        push_text(self.data, &mut block);
        push_count(self.attributes.len(), &mut block);
        for (name, value) in &self.attributes {
            push_text(name, &mut block);
            push_text(value, &mut block);
        }
        block
    }

    pub fn attribute(&self, name: &[u8]) -> Option<&'a [u8]> {
        self.place_of(name).ok().map(|place| self.attributes[place].1)
    }

    /// Gives the attribute `name` the variant `value`; whether it replaced one.
    pub fn set_attribute(&mut self, name: &'a [u8], value: &'a [u8]) -> bool {
        match self.place_of(name) {
            Ok(place) => {
                self.attributes[place].1 = value;
                true
            }
            Err(place) => {
                self.attributes.insert(place, (name, value));
                false
            }
        }
    }

    /// Takes the attribute `name` away; whether there was one.
    pub fn delete_attribute(&mut self, name: &[u8]) -> bool {
        self.place_of(name).map(|place| self.attributes.remove(place)).is_ok()
    }

    /// Takes every attribute away; whether the variant held anything, which is what LabVIEW answers, not whether it had any.
    pub fn delete_attributes(&mut self) -> bool {
        let held_something = !self.type_bytes.is_empty() || !self.attributes.is_empty();
        self.attributes.clear();
        held_something
    }

    /// Where the attribute `name` is, or where it would go.
    fn place_of(&self, name: &[u8]) -> Result<usize, usize> {
        self.attributes.binary_search_by(|(known, _)| (*known).cmp(name))
    }
}
