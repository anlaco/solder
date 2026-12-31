//! The bytes that place a value among others of its type (DT-179): two values compare as their bytes do, byte by byte, so the tree
//! of a map (ordered_tree.rs) never has to know what its keys are. The order is LabVIEW's as measured
//! (labview-captures/reports/2026-12-31-collections.md): -0 is 0, NaN is NaN and comes last, a list goes before a longer one that begins as it
//! does, a 2D array is a list of rows, and variants go by the code of their type and then by their value.

use alloc::vec::Vec;

use crate::paths::NOT_A_PATH;
use crate::variant_convert::{boolean_bytes, number_of, read_number, Lay, Value};
use crate::variant_type::{parse, Number, Reader, Type};

/// In front of each element of a list, and after the last: a list that ends is before one that goes on.
const ONE_MORE: u8 = 1;
const END: u8 = 0;
/// A zero inside a text that something follows, so that it is not taken for its end.
const ZERO_INSIDE: [u8; 2] = [0, 1];
const TEXT_END: [u8; 2] = [0, 0];
/// Variants inside variants deeper than this are placed by their bytes as they are: still one fixed order, and the stack has an end.
const MOST_DEPTH: usize = 64;

/// The bytes that place the value of type `of` whose flat form is `flat`; `None` for bytes that are not one of it.
pub fn order_of(of: &Type, flat: &[u8]) -> Option<Vec<u8>> {
    let mut into = Vec::new();
    push_order(of, flat, &mut into)?;
    Some(into)
}

/// Appends them.
pub fn push_order(of: &Type, flat: &[u8], into: &mut Vec<u8>) -> Option<()> {
    push_value(of, &mut Reader::new(flat), Lay::Wide, 0, into)
}

/// The bytes of the next value of type `of`, taken from `value`.
pub fn take_value<'a>(of: &Type, value: &mut Reader<'a>, lay: Lay) -> Option<&'a [u8]> {
    let start = value.rest();
    pass_value(of, value, lay)?;
    Some(&start[..start.len() - value.rest().len()])
}

fn pass_value(of: &Type, value: &mut Reader, lay: Lay) -> Option<()> {
    match of {
        Type::Number(_) | Type::Enum(_) => drop(value.take(number_bytes(number_of(of), lay))?),
        Type::Boolean => drop(value.take(boolean_bytes(lay))?),
        Type::Text | Type::Path | Type::Variant => drop(value.text()?),
        Type::Array(dimensions, element) => {
            // Sizes that say more elements than 32 bits count are of no array: their product would wrap.
            let count = sizes_of(*dimensions, value)?.iter().try_fold(1_usize, |count, size| count.checked_mul(*size))?;
            return (0..count).try_for_each(|_| pass_value(element, value, Lay::Packed));
        }
        Type::Cluster(fields) => return fields.iter().try_for_each(|(_, field)| pass_value(field, value, Lay::Wide)),
        Type::Set(element) => {
            let count = value.count()?;
            return (0..count).try_for_each(|_| pass_value(element, value, Lay::Wide));
        }
        Type::Map(key, held) => {
            let count = value.count()?;
            return (0..count).try_for_each(|_| pass_value(key, value, Lay::Wide).and_then(|()| pass_value(held, value, Lay::Wide)));
        }
        Type::Other(_, layout) => return pass_value(layout, value, lay),
    }
    Some(())
}

fn number_bytes(number: Number, lay: Lay) -> usize {
    if lay == Lay::Packed { number.packed_bytes() } else { number.wide_bytes() }
}

fn sizes_of(dimensions: usize, value: &mut Reader) -> Option<Vec<usize>> {
    (0..dimensions).map(|_| value.count()).collect()
}

fn push_value(of: &Type, value: &mut Reader, lay: Lay, depth: usize, into: &mut Vec<u8>) -> Option<()> {
    match of {
        Type::Number(_) | Type::Enum(_) => into.extend_from_slice(number_order(number_of(of), read_number(number_of(of), value, lay).ok()?).bytes()),
        Type::Boolean => into.push(u8::from(value.take(boolean_bytes(lay))?.iter().any(|&byte| byte != 0))),
        Type::Text => push_ended_text(value.text()?, into),
        Type::Path => push_path(value.text()?, into)?,
        Type::Variant => push_variant(value.text()?, depth, into)?,
        Type::Array(dimensions, element) => {
            let sizes = sizes_of(*dimensions, value)?;
            push_rows(&sizes, element, value, depth, into)?;
            // Two empty ones may differ in the size of their rows.
            sizes.iter().for_each(|&size| into.extend_from_slice(&(size as u32).to_be_bytes()));
        }
        Type::Cluster(fields) => return fields.iter().try_for_each(|(_, field)| push_value(field, value, Lay::Wide, depth, into)),
        Type::Set(element) => {
            for _ in 0..value.count()? {
                into.push(ONE_MORE);
                push_value(element, value, Lay::Wide, depth, into)?;
            }
            into.push(END);
        }
        Type::Map(key, held) => {
            for _ in 0..value.count()? {
                into.push(ONE_MORE);
                push_value(key, value, Lay::Wide, depth, into)?;
                push_value(held, value, Lay::Wide, depth, into)?;
            }
            into.push(END);
        }
        Type::Other(_, layout) => return push_value(layout, value, lay, depth, into),
    }
    Some(())
}

/// The elements of an array of `sizes`: a list of rows, each a list in its turn.
fn push_rows(sizes: &[usize], element: &Type, value: &mut Reader, depth: usize, into: &mut Vec<u8>) -> Option<()> {
    let Some((&count, inner)) = sizes.split_first() else { return push_value(element, value, Lay::Packed, depth, into) };
    // With no elements at all there are no rows to write, however many the array says it has.
    if !inner.contains(&0) {
        for _ in 0..count {
            into.push(ONE_MORE);
            push_rows(inner, element, value, depth, into)?;
        }
    }
    into.push(END);
    Some(())
}

/// The most bytes that place a number.
const MOST_NUMBER_BYTES: usize = 8;

/// The bytes that place a number, in no block of the heap: most keys are one, and are looked for much more than they are put in.
pub struct NumberOrder {
    bytes: [u8; MOST_NUMBER_BYTES],
    start: usize,
}

impl NumberOrder {
    /// Those of the value of type `of` whose flat form is `flat`; `None` for what is not a number.
    pub fn of(of: &Type, flat: &[u8]) -> Option<Self> {
        let Type::Number(number) = of else { return None };
        Some(number_order(*number, read_number(*number, &mut Reader::new(flat), Lay::Wide).ok()?))
    }

    pub fn bytes(&self) -> &[u8] {
        &self.bytes[self.start..]
    }
}

/// A number from its highest byte, moved so that the least of its type is all zeros.
fn number_order(number: Number, value: Value) -> NumberOrder {
    let bits = match value {
        Value::Integer(integer) => (integer - crate::variant_convert::range(number).0) as u64,
        Value::Float(float) if float.is_nan() => u64::MAX,
        // Adding 0 makes 0 of -0.
        Value::Float(float) if number == Number::Sgl => u64::from(ordered_bits((float as f32 + 0.0).to_bits())),
        Value::Float(float) => ordered_bits_wide((float + 0.0).to_bits()),
    };
    NumberOrder { bytes: bits.to_be_bytes(), start: MOST_NUMBER_BYTES - number.packed_bytes() }
}

/// The bits of a float, in the order of the floats: the greater a negative one's, the lesser it is.
fn ordered_bits(bits: u32) -> u32 {
    if bits >> 31 == 1 { !bits } else { bits | 1 << 31 }
}

fn ordered_bits_wide(bits: u64) -> u64 {
    if bits >> 63 == 1 { !bits } else { bits | 1 << 63 }
}

/// A text that something may follow.
fn push_ended_text(text: &[u8], into: &mut Vec<u8>) {
    for &byte in text {
        if byte == 0 { into.extend_from_slice(&ZERO_INSIDE) } else { into.push(byte) }
    }
    into.extend_from_slice(&TEXT_END);
}

/// A path (paths.rs): the empty one first, then its kind and its components one by one.
fn push_path(path: &[u8], into: &mut Vec<u8>) -> Option<()> {
    let mut components = Reader::new(path);
    let Some(kind) = components.take(1) else {
        into.push(END);
        return Some(());
    };
    into.push(kind[0].min(NOT_A_PATH) + 1);
    while !components.rest().is_empty() {
        into.push(ONE_MORE);
        push_ended_text(components.text()?, into);
    }
    into.push(END);
    Some(())
}

/// A variant in its byte form (variant_codec.rs): its type, its value and its attributes.
fn push_variant(block: &[u8], depth: usize, into: &mut Vec<u8>) -> Option<()> {
    if depth == MOST_DEPTH || block.is_empty() {
        push_ended_text(block, into);
        return Some(());
    }
    let mut parts = Reader::new(block);
    let (type_bytes, data) = (parts.text()?, parts.text()?);
    if let Some(of) = parse(type_bytes) {
        push_type_code(&of, into);
        push_value(&of, &mut Reader::new(data), Lay::Wide, depth + 1, into)?;
    }
    for _ in 0..parts.count()? {
        into.push(ONE_MORE);
        push_ended_text(parts.text()?, into);
        push_variant(parts.text()?, depth + 1, into)?;
    }
    into.push(END);
    Some(())
}

/// The place of a type among the others: LabVIEW's codes, which are those of its type descriptors (measured for the integers, DBL,
/// Boolean, string, array and cluster; the others' from their codes, unverified).
fn push_type_code(of: &Type, into: &mut Vec<u8>) {
    match of {
        // Their places from 1 are LabVIEW's codes too.
        Type::Number(_) => crate::variant_type::push_type(of, into),
        Type::Enum(items) => {
            into.push(0x16);
            for item in items {
                into.push(ONE_MORE);
                push_ended_text(item, into);
            }
            into.push(END);
        }
        Type::Boolean => into.push(0x21),
        Type::Text => into.push(0x30),
        Type::Path => into.push(0x32),
        Type::Array(dimensions, element) => {
            into.extend_from_slice(&[0x40, *dimensions as u8]);
            push_type_code(element, into);
        }
        Type::Cluster(fields) => {
            into.push(0x50);
            into.extend_from_slice(&(fields.len() as u32).to_be_bytes());
            fields.iter().for_each(|(_, field)| push_type_code(field, into));
        }
        Type::Variant => into.push(0x53),
        Type::Other(name, _) => {
            into.push(0x70);
            push_ended_text(name, into);
        }
        Type::Set(element) => {
            into.push(0x73);
            push_type_code(element, into);
        }
        Type::Map(key, held) => {
            into.push(0x74);
            push_type_code(key, into);
            push_type_code(held, into);
        }
    }
}

#[cfg(test)]
#[path = "value_order_tests.rs"]
mod tests;
