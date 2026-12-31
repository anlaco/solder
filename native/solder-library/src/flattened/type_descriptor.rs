//! LabVIEW's type string: a type as an array of I16. Each descriptor is its length in bytes, its code with the flag that says it has a name, what the code
//! needs and the name, after its length in one byte and made even.

use alloc::boxed::Box;
use alloc::vec::Vec;

use crate::variant_type::{Number, Type};

const HAS_NAME: u16 = 0x4000;
const BOOLEAN: u16 = 0x21;
const STRING: u16 = 0x30;
const PATH: u16 = 0x32;
const ENUM_U16: u16 = 0x16;
const ARRAY: u16 = 0x40;
const CLUSTER: u16 = 0x50;
/// The code of each numeric type, in the order of LabVIEW's: 1 to 10.
const NUMBERS: [Number; 10] = [Number::I8, Number::I16, Number::I32, Number::I64, Number::U8, Number::U16, Number::U32, Number::U64, Number::Sgl, Number::Dbl];
/// A size that is not in the type, as two words.
const ANY_SIZE: [u16; 2] = [0xffff, 0xffff];
const HEADER_WORDS: usize = 2;

fn push_name(name: &[u8], into: &mut Vec<u8>) {
    let name = &name[..name.len().min(255)];
    into.push(name.len() as u8);
    into.extend_from_slice(name);
}

fn words(bytes: &[u8]) -> impl Iterator<Item = u16> {
    bytes.chunks(2).map(|pair| u16::from_be_bytes([pair[0], pair.get(1).copied().unwrap_or(0)]))
}

/// The descriptor of `of`, with the name when it is not empty.
pub fn describe(of: &Type, name: &[u8]) -> Vec<u16> {
    let (code, content) = match of {
        Type::Number(number) => (1 + NUMBERS.iter().position(|known| known == number).unwrap_or(0) as u16, Vec::new()),
        Type::Boolean => (BOOLEAN, Vec::new()),
        Type::Text | Type::Variant | Type::Set(_) | Type::Map(..) => (STRING, ANY_SIZE.to_vec()),
        Type::Path => (PATH, ANY_SIZE.to_vec()),
        Type::Enum(items) => {
            let mut names = Vec::new();
            items.iter().for_each(|item| push_name(item, &mut names));
            (ENUM_U16, core::iter::once(items.len() as u16).chain(words(&names)).collect())
        }
        Type::Array(dimensions, element) => {
            let sizes = core::iter::repeat_n(ANY_SIZE, *dimensions).flatten();
            (ARRAY, core::iter::once(*dimensions as u16).chain(sizes).chain(describe(element, b"")).collect())
        }
        Type::Cluster(fields) => (CLUSTER, core::iter::once(fields.len() as u16).chain(fields.iter().flat_map(|(name, field)| describe(field, name))).collect()),
        Type::Other(_, layout) => return describe(layout, name),
    };
    let mut label = Vec::new();
    if !name.is_empty() {
        push_name(name, &mut label);
    }
    let length = 2 * (HEADER_WORDS + content.len()) + label.len().next_multiple_of(2);
    let flag = if name.is_empty() { 0 } else { HAS_NAME };
    [length as u16, code | flag].into_iter().chain(content).chain(words(&label)).collect()
}

/// The type a descriptor says, its names in its own bytes: `None` for one that says none, or one Solder does not have.
pub fn read<'a>(descriptor: &'a [u8]) -> Option<Type<'a>> {
    let word = |at: usize| Some(u16::from_be_bytes([*descriptor.get(at)?, *descriptor.get(at + 1)?]));
    let code = word(2)? & 0xff;
    let content = descriptor.get(2 * HEADER_WORDS..usize::from(word(0)?))?;
    let count = || Some(usize::from(u16::from_be_bytes([*content.first()?, *content.get(1)?])));
    Some(match code {
        1..=10 => Type::Number(NUMBERS[usize::from(code) - 1]),
        BOOLEAN => Type::Boolean,
        STRING => Type::Text,
        PATH => Type::Path,
        ENUM_U16 => {
            let mut rest = content.get(2..)?;
            let mut items = Vec::new();
            for _ in 0..count()? {
                let (&length, after) = rest.split_first()?;
                items.push(after.get(..usize::from(length))?);
                rest = &after[usize::from(length)..];
            }
            Type::Enum(items)
        }
        ARRAY => Type::Array(count()?.max(1), Box::new(read(content.get(2 + 4 * count()?..)?)?)),
        CLUSTER => {
            let mut rest = content.get(2..)?;
            let mut fields = Vec::new();
            for _ in 0..count()? {
                let length = usize::from(u16::from_be_bytes([*rest.first()?, *rest.get(1)?]));
                fields.push((name_of(rest).unwrap_or(&[]), read(rest)?));
                rest = rest.get(length.max(2 * HEADER_WORDS)..)?;
            }
            Type::Cluster(fields)
        }
        _ => return None,
    })
}

/// The name at the end of a descriptor that has one: the only place from which its length reaches the end.
fn name_of(descriptor: &[u8]) -> Option<&[u8]> {
    let length = usize::from(u16::from_be_bytes([*descriptor.first()?, *descriptor.get(1)?]));
    let own = descriptor.get(..length)?;
    if u16::from_be_bytes([own[2], own[3]]) & HAS_NAME == 0 {
        return None;
    }
    let start = 2 * HEADER_WORDS + content_bytes(own)?;
    let count = usize::from(*own.get(start)?);
    own.get(start + 1..start + 1 + count)
}

/// How many bytes what the code needs takes.
fn content_bytes(descriptor: &[u8]) -> Option<usize> {
    let word = |at: usize| Some(usize::from(u16::from_be_bytes([*descriptor.get(at)?, *descriptor.get(at + 1)?])));
    const CONTENT: usize = 2 * HEADER_WORDS;
    let next = |at: usize| Some(at + word(at)?.max(CONTENT));
    match word(2)? as u16 & 0xff {
        STRING | PATH => Some(4),
        ENUM_U16 => {
            let mut at = CONTENT + 2;
            for _ in 0..word(CONTENT)? {
                at += 1 + usize::from(*descriptor.get(at)?);
            }
            Some((at - CONTENT).next_multiple_of(2))
        }
        ARRAY => Some(next(CONTENT + 2 + 4 * word(CONTENT)?)? - CONTENT),
        CLUSTER => {
            let mut at = CONTENT + 2;
            for _ in 0..word(CONTENT)? {
                at = next(at)?;
            }
            Some(at - CONTENT)
        }
        _ => Some(0),
    }
}
