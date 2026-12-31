//! Flatten To XML, in the words LabVIEW writes: a tag for each type, with the label in Name and the value in Val.

use alloc::vec::Vec;

use super::{boolean, number, sizes, text};
use crate::decimal::{fractional, scientific, signed_decimal};
use crate::format::not_finite;
use crate::paths;
use crate::variant_convert::{number_of, Lay, Value};
use crate::variant_type::{Number, Reader, Type};

/// The name of the tag of a type.
pub fn tag_of(of: &Type) -> &'static [u8] {
    match of {
        Type::Number(Number::I8) => b"I8",
        Type::Number(Number::I16) => b"I16",
        Type::Number(Number::I32) => b"I32",
        Type::Number(Number::I64) => b"I64",
        Type::Number(Number::U8) => b"U8",
        Type::Number(Number::U16) => b"U16",
        Type::Number(Number::U32) => b"U32",
        Type::Number(Number::U64) => b"U64",
        Type::Number(Number::Sgl) => b"SGL",
        Type::Number(Number::Dbl) => b"DBL",
        Type::Boolean => b"Boolean",
        Type::Text | Type::Variant | Type::Set(_) | Type::Map(..) => b"String",
        Type::Path => b"Path",
        Type::Enum(_) => b"EW",
        Type::Array(..) => b"Array",
        Type::Cluster(_) => b"Cluster",
        Type::Other(_, layout) => tag_of(layout),
    }
}

fn line(tag: &[u8], content: &[u8], into: &mut Vec<u8>) {
    into.extend([b"<", tag, b">", content, b"</", tag, b">\n"].concat());
}

pub fn escaped(text: &[u8]) -> Vec<u8> {
    let mut out = Vec::with_capacity(text.len());
    for &byte in text {
        match byte {
            b'<' => out.extend_from_slice(b"&lt;"),
            b'>' => out.extend_from_slice(b"&gt;"),
            b'&' => out.extend_from_slice(b"&amp;"),
            _ => out.push(byte),
        }
    }
    out
}

/// Appends the value with the name `name`; `value` is none for the one element that an empty array shows, with nothing in its Val.
pub fn write(of: &Type, name: &[u8], value: Option<&mut Reader>, lay: Lay, rules: paths::Rules, into: &mut Vec<u8>) {
    let tag = tag_of(of);
    into.extend([b"<", tag, b">\n"].concat());
    line(b"Name", &escaped(name), into);
    match of {
        Type::Array(dimensions, element) => write_array(*dimensions, element, value, rules, into),
        Type::Cluster(fields) => {
            line(b"NumElts", &signed_decimal(fields.len() as i64), into);
            let mut value = value;
            fields.iter().for_each(|(name, field)| write(field, name, value.as_deref_mut(), Lay::Wide, rules, into));
        }
        _ => {
            if let Type::Enum(items) = of {
                items.iter().for_each(|item| line(b"Choice", &escaped(item), into));
            }
            line(b"Val", &value.map_or(Vec::new(), |value| scalar(of, value, lay, rules)), into);
        }
    }
    into.extend([b"</", tag, b">\n"].concat());
}

fn write_array(dimensions: usize, element: &Type, value: Option<&mut Reader>, rules: paths::Rules, into: &mut Vec<u8>) {
    let mut nothing = Reader::new(&[]);
    let value = value.unwrap_or(&mut nothing);
    let sizes = sizes(dimensions, value);
    sizes.iter().for_each(|&size| line(b"Dimsize", &signed_decimal(size as i64), into));
    let count: usize = sizes.iter().product();
    if count == 0 {
        write(element, b"", None, Lay::Packed, rules, into);
    }
    (0..count).for_each(|_| write(element, b"", Some(value), Lay::Packed, rules, into));
}

fn scalar(of: &Type, value: &mut Reader, lay: Lay, rules: paths::Rules) -> Vec<u8> {
    match of {
        Type::Number(_) | Type::Enum(_) => match number(number_of(of), value, lay) {
            Value::Integer(integer) => i64::try_from(integer).map_or_else(|_| crate::decimal::decimal(integer as u64), signed_decimal),
            Value::Float(float) => float_text(float, *of == Type::Number(Number::Sgl)),
        },
        Type::Boolean => alloc::vec![b'0' + u8::from(boolean(value, lay))],
        Type::Path => {
            let path = paths::decode(text(value));
            // The empty path is the root's (measured in Linux).
            if path.is_empty() && rules == paths::Rules::Posix { b"/".to_vec() } else { escaped(&paths::to_text(&path, rules)) }
        }
        Type::Other(_, layout) => scalar(layout, value, lay, rules),
        _ => escaped(text(value)),
    }
}

/// 14 decimals, 5 for a SGL. Very large and small numbers go with an exponent: from 1e300 (measured), and under 1e-3 (measured under 1.3e-4 and not at 0.1).
fn float_text(float: f64, is_single: bool) -> Vec<u8> {
    const LEAST_FIXED: f64 = 1e-3;
    const LEAST_LARGE: f64 = 1e300;
    let places = if is_single { 5 } else { 14 };
    let size = libm::fabs(float);
    if !float.is_finite() {
        not_finite(float)
    } else if size == 0.0 || (LEAST_FIXED..LEAST_LARGE).contains(&size) {
        fractional(float, places)
    } else {
        scientific(float, places, false)
    }
}
