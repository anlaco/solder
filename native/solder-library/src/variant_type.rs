//! The type of what a variant holds (DT-147 §2), read from the bytes the compiler wrote (core/model/variant-type.ts): a tag
//! and what it needs, counts and lengths as little-endian U32s, a text as its length and its UTF-8.

use alloc::boxed::Box;
use alloc::vec::Vec;

/// A numeric type. Its tag is its place in core/model/types.ts NUMERICOS, from 1.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub enum Number {
    I8,
    I16,
    I32,
    I64,
    U8,
    U16,
    U32,
    U64,
    Sgl,
    Dbl,
}

const NUMBERS: [Number; 10] = [Number::I8, Number::I16, Number::I32, Number::I64, Number::U8, Number::U16, Number::U32, Number::U64, Number::Sgl, Number::Dbl];

impl Number {
    /// The bytes of one in an array, where it is packed.
    pub fn packed_bytes(self) -> usize {
        match self {
            Number::I8 | Number::U8 => 1,
            Number::I16 | Number::U16 => 2,
            Number::I32 | Number::U32 | Number::Sgl => 4,
            Number::I64 | Number::U64 | Number::Dbl => 8,
        }
    }
    /// The bytes of one on its own or in a cluster: its WebAssembly type's.
    pub fn wide_bytes(self) -> usize {
        self.packed_bytes().max(4)
    }
}

/// A type, its texts in the bytes it was read from.
#[derive(Clone, PartialEq, Debug)]
pub enum Type<'a> {
    Number(Number),
    Boolean,
    Text,
    Path,
    Variant,
    Enum(Vec<&'a [u8]>),
    Array(usize, Box<Type<'a>>),
    Cluster(Vec<(&'a [u8], Type<'a>)>),
    /// A set of elements of one type (DT-179).
    Set(Box<Type<'a>>),
    /// A map: the type of its keys and that of its values.
    Map(Box<Type<'a>>, Box<Type<'a>>),
    /// A refnum, a resource name: what the diagram calls it, and how it is laid out.
    Other(&'a [u8], Box<Type<'a>>),
}

/// Bytes read from the front; `None` when they end before what is asked for.
#[derive(Clone)]
pub struct Reader<'a> {
    rest: &'a [u8],
}

impl<'a> Reader<'a> {
    pub fn new(bytes: &'a [u8]) -> Self {
        Reader { rest: bytes }
    }
    pub fn take(&mut self, count: usize) -> Option<&'a [u8]> {
        if count > self.rest.len() {
            return None;
        }
        let (taken, rest) = self.rest.split_at(count);
        self.rest = rest;
        Some(taken)
    }
    pub fn count(&mut self) -> Option<usize> {
        let bytes = self.take(4)?;
        Some(u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]) as usize)
    }
    /// A length and that many bytes.
    pub fn text(&mut self) -> Option<&'a [u8]> {
        let length = self.count()?;
        self.take(length)
    }
    pub fn rest(&self) -> &'a [u8] {
        self.rest
    }
}

/// Appends a length and `bytes`.
pub fn push_text(bytes: &[u8], into: &mut Vec<u8>) {
    push_count(bytes.len(), into);
    into.extend_from_slice(bytes);
}

pub fn push_count(count: usize, into: &mut Vec<u8>) {
    into.extend_from_slice(&(count as u32).to_le_bytes());
}

/// Before a type, the label of the data it is of: the tag, the label and then the type.
const LABELLED: u8 = 0x30;

/// The type that `bytes` say, whatever the label of its data: neither a conversion nor Equal? looks at it (measured); `None` for
/// bytes that say none.
pub fn parse(bytes: &[u8]) -> Option<Type<'_>> {
    let mut reader = Reader::new(bytes);
    if bytes.first() == Some(&LABELLED) {
        reader.take(1)?;
        reader.text()?;
    }
    read(&mut reader)
}

fn read<'a>(reader: &mut Reader<'a>) -> Option<Type<'a>> {
    let tag = reader.take(1)?[0];
    Some(match tag {
        1..=10 => Type::Number(NUMBERS[tag as usize - 1]),
        0x10 => Type::Boolean,
        0x11 => Type::Text,
        0x12 => Type::Path,
        0x13 => Type::Variant,
        0x20 => Type::Enum(many(reader, Reader::text)?),
        0x21 => {
            let dimensions = reader.count()?;
            Type::Array(dimensions, Box::new(read(reader)?))
        }
        0x22 => Type::Cluster(many(reader, |from| Some((from.text()?, read(from)?)))?),
        0x23 => Type::Set(Box::new(read(reader)?)),
        0x24 => Type::Map(Box::new(read(reader)?), Box::new(read(reader)?)),
        0x2f => {
            let name = reader.text()?;
            Type::Other(name, Box::new(read(reader)?))
        }
        _ => return None,
    })
}

/// A count and that many things, each read by `one`.
fn many<'a, Thing>(reader: &mut Reader<'a>, mut one: impl FnMut(&mut Reader<'a>) -> Option<Thing>) -> Option<Vec<Thing>> {
    let count = reader.count()?;
    let mut things = Vec::new();
    for _ in 0..count {
        things.push(one(reader)?);
    }
    Some(things)
}

/// Appends the bytes that say `of`.
pub fn push_type(of: &Type, into: &mut Vec<u8>) {
    match of {
        Type::Number(number) => into.push(1 + NUMBERS.iter().position(|known| known == number).unwrap_or(0) as u8),
        Type::Boolean => into.push(0x10),
        Type::Text => into.push(0x11),
        Type::Path => into.push(0x12),
        Type::Variant => into.push(0x13),
        Type::Enum(items) => {
            into.push(0x20);
            push_count(items.len(), into);
            items.iter().for_each(|item| push_text(item, into));
        }
        Type::Array(dimensions, element) => {
            into.push(0x21);
            push_count(*dimensions, into);
            push_type(element, into);
        }
        Type::Cluster(fields) => {
            into.push(0x22);
            push_count(fields.len(), into);
            for (name, field) in fields {
                push_text(name, into);
                push_type(field, into);
            }
        }
        Type::Set(element) => {
            into.push(0x23);
            push_type(element, into);
        }
        Type::Map(key, value) => {
            into.push(0x24);
            push_type(key, into);
            push_type(value, into);
        }
        Type::Other(name, layout) => {
            into.push(0x2f);
            push_text(name, into);
            push_type(layout, into);
        }
    }
}

/// The label of the data that the type's `bytes` are of, none when they have none.
pub fn label_of(bytes: &[u8]) -> &[u8] {
    let mut reader = Reader::new(bytes);
    if bytes.first() != Some(&LABELLED) || reader.take(1).is_none() {
        return &[];
    }
    reader.text().unwrap_or(&[])
}
