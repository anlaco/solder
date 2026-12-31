//! The bytes of a variant read and written the plain way, whole at each level: what the codec is checked against, and what
//! core/runtime/variant-value.mjs does.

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
}
