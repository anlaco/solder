//! Flatten To JSON: with no spaces, a cluster as an object whose names are the elements' labels.

use alloc::vec::Vec;

use super::{boolean, number, sizes, text};
use crate::decimal::{exact_digits, is_negative, rounded_scaled, signed_decimal};
use crate::text_functions::valid_utf8;
use crate::variant_convert::{number_of, Lay, Value};
use crate::variant_type::{Reader, Type};

/// NaN and the infinities have no JSON of their own, only LabVIEW's, which the terminal can refuse.
pub const NOT_JSON: i32 = -375_010;

pub fn write(of: &Type, value: &mut Reader, lay: Lay, extensions: bool, into: &mut Vec<u8>) -> Result<(), i32> {
    match of {
        Type::Number(_) | Type::Enum(_) => write_number(number(number_of(of), value, lay), extensions, into)?,
        Type::Boolean => into.extend_from_slice(if boolean(value, lay) { b"true" } else { b"false" }),
        Type::Text | Type::Path | Type::Variant | Type::Set(_) | Type::Map(..) => write_text(text(value), into),
        Type::Array(dimensions, element) => {
            let sizes = sizes(*dimensions, value);
            write_rows(&sizes, element, value, extensions, into)?;
        }
        Type::Cluster(fields) => {
            into.push(b'{');
            for (index, (name, field)) in fields.iter().enumerate() {
                if index > 0 {
                    into.push(b',');
                }
                write_text(name, into);
                into.push(b':');
                write(field, value, Lay::Wide, extensions, into)?;
            }
            into.push(b'}');
        }
        Type::Other(_, layout) => write(layout, value, lay, extensions, into)?,
    }
    Ok(())
}

/// An array of several dimensions as arrays in arrays; an empty one keeps one row, as LabVIEW writes it: [[]].
fn write_rows(sizes: &[usize], element: &Type, value: &mut Reader, extensions: bool, into: &mut Vec<u8>) -> Result<(), i32> {
    let Some((&count, inner)) = sizes.split_first() else { return write(element, value, Lay::Packed, extensions, into) };
    into.push(b'[');
    let shown = if count == 0 && !inner.is_empty() { 1 } else { count };
    for index in 0..shown {
        if index > 0 {
            into.push(b',');
        }
        write_rows(inner, element, value, extensions, into)?;
    }
    into.push(b']');
    Ok(())
}

fn write_number(value: Value, extensions: bool, into: &mut Vec<u8>) -> Result<(), i32> {
    match value {
        Value::Integer(integer) => into.extend(i64::try_from(integer).map_or_else(|_| crate::decimal::decimal(integer as u64), signed_decimal)),
        Value::Float(float) if float.is_finite() => write_float(float, into),
        Value::Float(_) if !extensions => return Err(NOT_JSON),
        Value::Float(float) => into.extend_from_slice(if float.is_nan() { b"NaN" } else if float > 0.0 { b"Infinity" } else { b"-Infinity" }),
    }
    Ok(())
}

/// C's %.20g, as LabVIEW writes it: 20 significant digits with no zeros at the end, and an exponent of two digits at least out of 1e-4 to 1e20.
fn write_float(float: f64, into: &mut Vec<u8>) {
    const SIGNIFICANT_DIGITS: i32 = 20;
    const LEAST_FIXED_EXPONENT: i32 = -4;
    if is_negative(float) {
        into.push(b'-');
    }
    let (digits, mut exponent) = exact_digits(float);
    let mut shown = rounded_scaled(&digits, exponent, SIGNIFICANT_DIGITS - 1 - exponent);
    if shown.len() > SIGNIFICANT_DIGITS as usize {
        exponent += 1;
    }
    let kept = shown.iter().rposition(|&digit| digit != b'0').map_or(1, |last| last + 1);
    shown.truncate(kept);
    if (LEAST_FIXED_EXPONENT..SIGNIFICANT_DIGITS).contains(&exponent) {
        write_fixed(&shown, exponent, into);
        return;
    }
    write_fixed(&shown, 0, into);
    into.extend_from_slice(if exponent < 0 { b"e-" } else { b"e+" });
    let size = exponent.unsigned_abs();
    if size < 10 {
        into.push(b'0');
    }
    into.extend(crate::decimal::decimal(u64::from(size)));
}

/// The digits with the point after the one worth 10^0, the first being worth 10^exponent.
fn write_fixed(digits: &[u8], exponent: i32, into: &mut Vec<u8>) {
    if exponent < 0 {
        into.extend_from_slice(b"0.");
        into.extend(core::iter::repeat_n(b'0', (-exponent - 1) as usize));
        into.extend_from_slice(digits);
        return;
    }
    let whole = exponent as usize + 1;
    into.extend((0..whole).map(|place| digits.get(place).copied().unwrap_or(b'0')));
    if digits.len() > whole {
        into.push(b'.');
        into.extend_from_slice(&digits[whole..]);
    }
}

/// Whether the last character of the text has not all its bytes.
fn ends_cut_short(bytes: &[u8]) -> bool {
    (1..=3.min(bytes.len())).any(|count| core::str::from_utf8(&bytes[bytes.len() - count..]).is_err_and(|error| error.valid_up_to() == 0 && error.error_len().is_none()))
}

/// A string in quotes. JSON is UTF-8: bytes that are not say a ?.
fn write_text(bytes: &[u8], into: &mut Vec<u8>) {
    const HEXADECIMAL: &[u8; 16] = b"0123456789ABCDEF";
    into.push(b'"');
    let mut shown = valid_utf8(bytes);
    // One cut short at the end is a ? too, which the conversions to UTF-8 drop (measured).
    if ends_cut_short(bytes) {
        shown.push(b'?');
    }
    for byte in shown {
        let escape = match byte {
            b'"' | b'\\' => byte,
            8 => b'b',
            12 => b'f',
            b'\n' => b'n',
            b'\r' => b'r',
            b'\t' => b't',
            0..=0x1f => {
                into.extend_from_slice(b"\\u00");
                into.push(HEXADECIMAL[usize::from(byte >> 4)]);
                into.push(HEXADECIMAL[usize::from(byte & 15)]);
                continue;
            }
            _ => {
                into.push(byte);
                continue;
            }
        };
        into.extend([b'\\', escape]);
    }
    into.push(b'"');
}
