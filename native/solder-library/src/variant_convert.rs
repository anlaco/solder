//! Variant To Data's conversion (DT-147 §3): the flat form of a value of one type into that of another, by LabVIEW's rules
//! as measured (labview-captures/reports/2026-12-22-variant-conversions.md §2). Numbers always convert; Booleans, texts
//! and paths only into their own kind; enums when their items agree; arrays of the same dimensions and clusters of the
//! same number of elements, element by element, whatever the names; a cluster into a 1D array when each element does.

use alloc::vec::Vec;

use crate::value_order::take_value;
use crate::variant_codec;
use crate::variant_equal::is_type_equal;
use crate::variant_type::{parse, push_count, push_text, Number, Reader, Type};
use crate::variant_value::Variant;

/// The types do not go together, or the bytes are not of the type they say.
#[derive(PartialEq, Debug)]
pub struct Mismatch;

pub type Converted<T> = Result<T, Mismatch>;

fn some<T>(value: Option<T>) -> Converted<T> {
    value.ok_or(Mismatch)
}

/// How a scalar lies: packed in an array, or at the width of its WebAssembly type.
#[derive(Clone, Copy, PartialEq)]
pub enum Lay {
    Packed,
    Wide,
}

/// A number apart from its type: an integer whole, or a float.
#[derive(Clone, Copy)]
pub enum Value {
    Integer(i128),
    Float(f64),
}

/// The variant whose bytes `value` has next; bytes that are not one's are a variant that holds nothing.
fn next_variant(value: &mut Reader) -> Converted<Variant> {
    Ok(variant_codec::read(some(value.text())?).unwrap_or_default())
}

/// Appends the bytes of `variant` as a field or an element holds them.
fn push_variant(variant: &Variant, into: &mut Vec<u8>) -> Converted<()> {
    push_text(&some(variant_codec::write(variant))?, into);
    Ok(())
}

/// What `variant` holds, as a variant: one that holds a variant gives it, attributes included, and any other gives its data
/// with none: the attributes of the outer level are always lost (measured, 2026-12-23-variant-attributes-survival-and-equal.md §1).
pub fn data_as_variant(variant: &Variant) -> Converted<Variant> {
    match some(parse(variant.type_bytes()))? {
        Type::Variant => next_variant(&mut Reader::new(variant.data())),
        _ => Ok(variant.without_attributes()),
    }
}

/// The flat form, as `wanted`, of what `variant` holds; a variant inside it is reached through every level.
pub fn data_as(variant: &Variant, wanted: &Type) -> Converted<Vec<u8>> {
    let mut flat = Vec::new();
    if *wanted == Type::Variant {
        push_variant(&data_as_variant(variant)?, &mut flat)?;
        return Ok(flat);
    }
    let held = some(parse(variant.type_bytes()))?;
    if held == Type::Variant {
        return data_as(&next_variant(&mut Reader::new(variant.data()))?, wanted);
    }
    convert(&held, &mut Reader::new(variant.data()), wanted, Lay::Wide, Lay::Wide, &mut flat)?;
    Ok(flat)
}

/// Reads a value of type `from`, laid as `lay`, and appends it to `into` as one of type `to`, laid as `new_lay`.
fn convert(from: &Type, value: &mut Reader, to: &Type, lay: Lay, new_lay: Lay, into: &mut Vec<u8>) -> Converted<()> {
    match (from, to) {
        (_, Type::Variant) => variant_of(from, value, lay, into),
        // What a variant inside a cluster or an array holds is converted in its turn.
        (Type::Variant, _) => {
            let flat = data_as(&next_variant(value)?, to)?;
            if new_lay == Lay::Wide {
                into.extend(flat);
                return Ok(());
            }
            convert(to, &mut Reader::new(&flat), to, Lay::Wide, new_lay, into)
        }
        (Type::Enum(items), Type::Enum(new_items)) => {
            if !items.iter().zip(new_items).all(|(item, new_item)| item == new_item) {
                return Err(Mismatch);
            }
            write_number(enum_item(read_number(Number::U16, value, lay)?, Number::U16, new_items.len()), Number::U16, new_lay, into);
            Ok(())
        }
        (Type::Number(_) | Type::Enum(_), Type::Number(number)) => {
            write_number(read_number(number_of(from), value, lay)?, *number, new_lay, into);
            Ok(())
        }
        (Type::Number(number), Type::Enum(items)) => {
            write_number(enum_item(read_number(*number, value, lay)?, *number, items.len()), Number::U16, new_lay, into);
            Ok(())
        }
        (Type::Boolean, Type::Boolean) => {
            let is_true = some(value.take(boolean_bytes(lay)))?.iter().any(|&byte| byte != 0);
            into.push(u8::from(is_true));
            into.resize(into.len() + boolean_bytes(new_lay) - 1, 0);
            Ok(())
        }
        (Type::Text, Type::Text) | (Type::Path, Type::Path) => {
            push_text(some(value.text())?, into);
            Ok(())
        }
        (Type::Array(dimensions, element), Type::Array(new_dimensions, new_element)) if dimensions == new_dimensions => {
            let mut count = 1;
            for _ in 0..*dimensions {
                let size = some(value.count())?;
                push_count(size, into);
                count *= size;
            }
            // An empty array's elements have to go together too.
            if count == 0 {
                return converts(element, new_element);
            }
            (0..count).try_for_each(|_| convert(element, value, new_element, Lay::Packed, Lay::Packed, into))
        }
        (Type::Cluster(fields), Type::Cluster(new_fields)) if fields.len() == new_fields.len() => {
            fields.iter().zip(new_fields).try_for_each(|((_, field), (_, new_field))| convert(field, value, new_field, Lay::Wide, Lay::Wide, into))
        }
        (Type::Cluster(fields), Type::Array(1, new_element)) if alike(fields) => {
            push_count(fields.len(), into);
            fields.iter().try_for_each(|(_, field)| convert(field, value, new_element, Lay::Wide, Lay::Packed, into))
        }
        // Only into the same type (measured, 2026-12-31-collections.md): I32 keys do not become DBL ones.
        (Type::Set(_) | Type::Map(..), Type::Set(_) | Type::Map(..)) if is_type_equal(from, to) => {
            into.extend_from_slice(some(take_value(from, value, Lay::Wide))?);
            Ok(())
        }
        (Type::Other(name, layout), Type::Other(new_name, _)) if name == new_name => copy(layout, value, lay, into),
        _ => Err(Mismatch),
    }
}

/// Whether a value of `from` can be converted into one of `to`: its default is.
fn converts(from: &Type, to: &Type) -> Converted<()> {
    let mut default = Vec::new();
    push_default(from, Lay::Packed, &mut default);
    convert(from, &mut Reader::new(&default), to, Lay::Packed, Lay::Packed, &mut Vec::new())
}

/// Appends to `into` the variant, as a field or an element holds it, of a value of type `from`.
fn variant_of(from: &Type, value: &mut Reader, lay: Lay, into: &mut Vec<u8>) -> Converted<()> {
    if *from == Type::Variant {
        push_text(some(value.text())?, into);
        return Ok(());
    }
    let mut data = Vec::new();
    convert(from, value, from, lay, Lay::Wide, &mut data)?;
    let mut type_bytes = Vec::new();
    crate::variant_type::push_type(from, &mut type_bytes);
    push_variant(&Variant::new(&type_bytes, &data), into)
}

/// A cluster becomes an array when its elements are all of one kind (measured: numbers of any type together, or all
/// Booleans, all strings, all clusters of the same shape).
fn alike(fields: &[(&[u8], Type)]) -> bool {
    fields.first().is_some_and(|(_, first)| fields.iter().all(|(_, field)| converts(field, first).is_ok()))
}

/// Copies a value as it is.
fn copy(layout: &Type, value: &mut Reader, lay: Lay, into: &mut Vec<u8>) -> Converted<()> {
    convert(layout, value, layout, lay, lay, into)
}

/// Appends the flat form of the default of `wanted`: zeros, empty texts and arrays, a cluster of defaults.
pub fn push_default(wanted: &Type, lay: Lay, into: &mut Vec<u8>) {
    match wanted {
        Type::Number(_) | Type::Enum(_) => write_number(Value::Integer(0), number_of(wanted), lay, into),
        Type::Boolean => into.resize(into.len() + boolean_bytes(lay), 0),
        Type::Text | Type::Path | Type::Variant | Type::Set(_) | Type::Map(..) => push_count(0, into),
        Type::Array(dimensions, _) => (0..*dimensions).for_each(|_| push_count(0, into)),
        Type::Cluster(fields) => fields.iter().for_each(|(_, field)| push_default(field, Lay::Wide, into)),
        Type::Other(_, layout) => push_default(layout, lay, into),
    }
}

/// The flat form of the default of `wanted`.
pub fn default_of(wanted: &Type) -> Vec<u8> {
    let mut flat = Vec::new();
    push_default(wanted, Lay::Wide, &mut flat);
    flat
}

/// An enum is held as a U16.
pub fn number_of(numeric: &Type) -> Number {
    if let Type::Number(number) = numeric { *number } else { Number::U16 }
}

pub fn boolean_bytes(lay: Lay) -> usize {
    if lay == Lay::Packed { 1 } else { 4 }
}

fn number_bytes(number: Number, lay: Lay) -> usize {
    if lay == Lay::Packed { number.packed_bytes() } else { number.wide_bytes() }
}

pub fn read_number(number: Number, value: &mut Reader, lay: Lay) -> Converted<Value> {
    let bytes = some(value.take(number_bytes(number, lay)))?;
    let mut word = [0; 8];
    word[..bytes.len()].copy_from_slice(bytes);
    let bits = u64::from_le_bytes(word);
    Ok(match number {
        Number::Dbl => Value::Float(f64::from_bits(bits)),
        Number::Sgl => Value::Float(f64::from(f32::from_bits(bits as u32))),
        _ => Value::Integer(wrapped(i128::from(bits), number)),
    })
}

pub fn write_number(value: Value, number: Number, lay: Lay, into: &mut Vec<u8>) {
    let bits = match (number, value) {
        (Number::Dbl, Value::Float(float)) => float.to_bits(),
        (Number::Dbl, Value::Integer(integer)) => (integer as f64).to_bits(),
        (Number::Sgl, Value::Float(float)) => u64::from((float as f32).to_bits()),
        (Number::Sgl, Value::Integer(integer)) => u64::from((integer as f32).to_bits()),
        (_, Value::Float(float)) => saturated(float, number) as u64,
        (_, Value::Integer(integer)) => wrapped(integer, number) as u64,
    };
    into.extend_from_slice(&bits.to_le_bytes()[..number_bytes(number, lay)]);
}

/// The least and the greatest an integer type holds.
pub fn range(number: Number) -> (i128, i128) {
    let bits = 8 * number.packed_bytes() as u32;
    let is_signed = matches!(number, Number::I8 | Number::I16 | Number::I32 | Number::I64);
    if is_signed { (-(1 << (bits - 1)), (1 << (bits - 1)) - 1) } else { (0, (1 << bits) - 1) }
}

/// An integer in a narrower type keeps its low bits (measured: I32 300 is 44 as a U8).
fn wrapped(integer: i128, number: Number) -> i128 {
    let (least, greatest) = range(number);
    (integer - least).rem_euclid(greatest - least + 1) + least
}

/// A float in an integer type goes to the nearest, ties to even, within its range; NaN gives the greatest (measured).
fn saturated(float: f64, number: Number) -> i128 {
    let (least, greatest) = range(number);
    if float.is_nan() { greatest } else { (libm::rint(float) as i128).clamp(least, greatest) }
}

/// A number as an item of an enum of `count` stays within them (measured: 300 is the last, -5 the first, NaN the last),
/// a 64-bit integer by its low 32 bits (measured: I64 2^53 + 1 is item 1 and the greatest U64 the last).
fn enum_item(value: Value, from: Number, count: usize) -> Value {
    let last = count.max(1) as i128 - 1;
    let item = match value {
        Value::Integer(integer) => wrapped(integer, if from == Number::U64 { Number::U32 } else { Number::I32 }),
        Value::Float(float) => saturated(float, Number::I32),
    };
    Value::Integer(item.clamp(0, last))
}

#[cfg(test)]
#[path = "variant_convert_tests.rs"]
mod tests;
