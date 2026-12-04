//! Array To Spreadsheet String and Spreadsheet String To Array on values, as core/runtime/spreadsheet.mjs does them
//! (DT-067 §9), every rule measured by running them in LabVIEW 2026 Q3
//! (labview-captures/reports/2026-10-28-spreadsheet-strings.md, "the report" below). spreadsheet_exports.rs reads the
//! arrays from the module's memory and writes them back.

use alloc::vec::Vec;

use crate::format::{Arg, DEFAULT_REAL, FormatError, Piece, Specifier, format_one, parse};

/// The delimiter when it is unwired or empty: a tab (measured on both functions).
const DEFAULT_DELIMITER: &[u8] = b"\t";
/// The point Array To Spreadsheet String writes: always '.' (a `%;` code writes nothing, below).
const POINT: &[u8] = b".";

fn delimiter_of(delimiter: &[u8]) -> &[u8] {
    if delimiter.is_empty() { DEFAULT_DELIMITER } else { delimiter }
}

// ——— Array To Spreadsheet String ———

/// The spreadsheet string of `elements` in rows of `columns`: each row's elements joined by the delimiter, each row
/// ending with `end_of_line`; nothing for an empty array (the report §2). Err only for a format not done yet.
pub fn array_to_text(format: &[u8], elements: &[Arg], columns: usize, delimiter: &[u8], end_of_line: &[u8]) -> Result<Vec<u8>, FormatError> {
    let mut text = Vec::new();
    if elements.is_empty() || columns == 0 {
        return Ok(text);
    }
    let pieces = parse(format);
    for row in elements.chunks(columns) {
        for (index, &element) in row.iter().enumerate() {
            if index > 0 {
                text.extend_from_slice(delimiter_of(delimiter));
            }
            text.extend(element_text(&pieces, element)?);
        }
        text.extend_from_slice(end_of_line);
    }
    Ok(text)
}

/// One element: the format applied with its literals (the report §2, §3).
fn element_text(pieces: &[Piece], element: Arg) -> Result<Vec<u8>, FormatError> {
    if pieces.is_empty() {
        return match element {
            Arg::Text(text) => Ok(text.to_vec()),
            number => number_text(&DEFAULT_REAL, number),
        };
    }
    let mut text = Vec::new();
    for piece in pieces {
        match piece {
            Piece::Literal(literal) => text.extend_from_slice(literal),
            Piece::Specifier(specifier) => text.extend(match element {
                Arg::Text(value) => string_text(specifier, value)?,
                number => number_text(specifier, number)?,
            }),
            // A decimal separator code (`%;`, `%.;`) writes nothing: the value is lost and only the literals remain (measured).
            Piece::DecimalSeparator(_) => {}
        }
    }
    Ok(text)
}

/// A number: %s, and a conversion LabVIEW does not know (the "," of `%,3f`), are %f with the specifier's own width and
/// precision (measured).
fn number_text(specifier: &Specifier, number: Arg) -> Result<Vec<u8>, FormatError> {
    match format_one(specifier, number, POINT) {
        Err(FormatError::NotDone) => Err(FormatError::NotDone),
        Err(_) => format_one(&Specifier { conversion: b"f", ..specifier.clone() }, number, POINT),
        known => known,
    }
}

/// A string element is written as it is: a numeric conversion is ignored, %s pads and truncates (measured, no quoting).
fn string_text(specifier: &Specifier, value: &[u8]) -> Result<Vec<u8>, FormatError> {
    match format_one(specifier, Arg::Text(value), POINT) {
        Err(FormatError::NotDone) => Err(FormatError::NotDone),
        Err(_) => Ok(value.to_vec()),
        known => known,
    }
}

// ——— Spreadsheet String To Array ———

/// The type of an array's elements as they are read: a real (DBL or SGL), an integer, or a string.
#[derive(Clone, Copy)]
pub enum Element {
    Real,
    Integer { bits: u32, signed: bool },
    Text,
}

/// An element read: a real, an integer already saturated to its type, or a string's bytes.
#[derive(Debug, PartialEq, Clone, Copy)]
pub enum Value<'a> {
    Real(f64),
    Integer(i128),
    Text(&'a [u8]),
}

/// The array of a spreadsheet string: its size in each of `dimensions` (1 or 2) and its elements in row order. Rows
/// end at CR, LF or CRLF and are padded to the widest with zeros or empty strings; a 1D array splits only at the
/// delimiter, so an end of line is part of a field (the report §4).
pub fn text_to_array<'a>(format: &[u8], text: &'a [u8], delimiter: &[u8], dimensions: usize, element: Element) -> (Vec<usize>, Vec<Value<'a>>) {
    if text.is_empty() {
        return (alloc::vec![0; dimensions], Vec::new());
    }
    let body = without_trailing_end_of_line(text);
    let read = FieldReader::new(format, element);
    if dimensions == 1 {
        let elements: Vec<Value> = split(body, delimiter_of(delimiter)).into_iter().map(|field| read.value(field)).collect();
        return (alloc::vec![elements.len()], elements);
    }
    rows_to_array(format, &lines(body), delimiter, element)
}

/// A 2D array from the text of its rows: each split at the delimiter, read, and padded to the widest row with zeros or
/// empty strings. Read Delimited Spreadsheet gives the rows its steps read from the file.
pub fn rows_to_array<'a>(format: &[u8], rows: &[&'a [u8]], delimiter: &[u8], element: Element) -> (Vec<usize>, Vec<Value<'a>>) {
    let read = FieldReader::new(format, element);
    let rows: Vec<Vec<Value>> = rows.iter().map(|line| split(line, delimiter_of(delimiter)).into_iter().map(|field| read.value(field)).collect()).collect();
    let columns = rows.iter().map(Vec::len).max().unwrap_or(0);
    let mut elements = Vec::with_capacity(rows.len() * columns);
    for row in &rows {
        let missing = columns - row.len();
        elements.extend_from_slice(row);
        elements.extend((0..missing).map(|_| read.value(b"")));
    }
    (alloc::vec![rows.len(), columns], elements)
}

/// The elements of a 2D array of `rows` and `columns` with its rows and columns swapped.
pub fn transposed<T: Copy>(rows: usize, columns: usize, elements: &[T]) -> Vec<T> {
    (0..columns).flat_map(|column| (0..rows).map(move |row| elements[row * columns + column])).collect()
}

/// `text` without one end of line at its very end (CRLF counts as one).
fn without_trailing_end_of_line(text: &[u8]) -> &[u8] {
    match text {
        [rest @ .., b'\r', b'\n'] => rest,
        [rest @ .., b'\r' | b'\n'] => rest,
        whole => whole,
    }
}

/// `text` split at every `separator`, left to right, as JavaScript's split does: "" gives one empty field.
fn split<'a>(text: &'a [u8], separator: &[u8]) -> Vec<&'a [u8]> {
    let mut fields = Vec::new();
    let (mut start, mut at) = (0, 0);
    while at + separator.len() <= text.len() {
        if &text[at..at + separator.len()] == separator {
            fields.push(&text[start..at]);
            at += separator.len();
            start = at;
        } else {
            at += 1;
        }
    }
    fields.push(&text[start..]);
    fields
}

/// `text` split at CRLF, CR or LF.
fn lines(text: &[u8]) -> Vec<&[u8]> {
    let mut lines = Vec::new();
    let (mut start, mut at) = (0, 0);
    while at < text.len() {
        let length = match &text[at..] {
            [b'\r', b'\n', ..] => 2,
            [b'\r' | b'\n', ..] => 1,
            _ => 0,
        };
        if length == 0 {
            at += 1;
            continue;
        }
        lines.push(&text[start..at]);
        at += length;
        start = at;
    }
    lines.push(&text[start..]);
    lines
}

/// How a field is read: a string as it is; a number by the first conversion of the format (the report §4).
struct FieldReader {
    element: Element,
    read: Reading,
}

/// What reads a number's field: a real, an integer in a radix, or nothing (every field is 0).
#[derive(Clone, Copy)]
enum Reading {
    Real,
    Integer(u32),
    Fails,
}

impl FieldReader {
    fn new(format: &[u8], element: Element) -> FieldReader {
        let first = parse(format).into_iter().find(|piece| !matches!(piece, Piece::Literal(_)));
        // A decimal separator code or a conversion LabVIEW does not know makes the scan fail: every field is 0 (measured).
        let read = match first {
            None => Reading::Real,
            Some(Piece::Specifier(specifier)) => match specifier.conversion {
                b"d" | b"u" => Reading::Integer(10),
                b"x" | b"X" => Reading::Integer(16),
                b"o" => Reading::Integer(8),
                b"b" => Reading::Integer(2),
                b"f" | b"F" | b"e" | b"E" | b"g" | b"G" | b"s" | b"S" => Reading::Real,
                _ => Reading::Fails,
            },
            Some(_) => Reading::Fails,
        };
        FieldReader { element, read }
    }

    fn value<'a>(&self, field: &'a [u8]) -> Value<'a> {
        if let Element::Text = self.element {
            return Value::Text(field);
        }
        let field = &field[field.iter().take_while(|byte| matches!(byte, b' ' | b'\t' | b'\r' | b'\n')).count()..];
        let read = match self.read {
            Reading::Real => read_real(field).map(Read::Real),
            Reading::Integer(radix) => read_whole(field, radix),
            Reading::Fails => None,
        };
        into_element(read, self.element)
    }
}

/// A number read from a field: a real, or an integer's sign and digits in its radix.
enum Read<'a> {
    Real(f64),
    Whole { negative: bool, digits: &'a [u8], radix: u32 },
}

/// A real at the start of the field: `[+-]?(digits[.digits*] | .digits)([eE][+-]?digits)?`, `[+-]?inf` or `nan` in any
/// case. Measured: `-nan` is no number.
fn read_real(field: &[u8]) -> Option<f64> {
    let after_sign = usize::from(matches!(field.first(), Some(b'+' | b'-')));
    let integer_end = digits_end(field, after_sign, 10);
    let mantissa_end = if integer_end > after_sign {
        if field.get(integer_end) == Some(&b'.') { digits_end(field, integer_end + 1, 10) } else { integer_end }
    } else if field.get(after_sign) == Some(&b'.') && digits_end(field, after_sign + 1, 10) > after_sign + 1 {
        digits_end(field, after_sign + 1, 10)
    } else if field.get(after_sign..after_sign + 3).is_some_and(|word| word.eq_ignore_ascii_case(b"inf")) {
        return Some(if field[0] == b'-' { f64::NEG_INFINITY } else { f64::INFINITY });
    } else {
        return field.get(..3).is_some_and(|word| word.eq_ignore_ascii_case(b"nan")).then_some(f64::NAN);
    };
    let end = exponent_end(field, mantissa_end);
    core::str::from_utf8(&field[..end]).ok()?.parse().ok()
}

fn digits_end(field: &[u8], at: usize, radix: u32) -> usize {
    at + field[at.min(field.len())..].iter().take_while(|&&byte| (byte as char).is_digit(radix)).count()
}

/// Past `[eE][+-]?digits` at `at`, or `at` when there is no whole exponent there.
fn exponent_end(field: &[u8], at: usize) -> usize {
    if !matches!(field.get(at), Some(b'e' | b'E')) {
        return at;
    }
    let digits = at + 1 + usize::from(matches!(field.get(at + 1), Some(b'+' | b'-')));
    let end = digits_end(field, digits, 10);
    if end > digits { end } else { at }
}

/// An integer at the start of the field: a sign and at least one digit of `radix`.
fn read_whole(field: &[u8], radix: u32) -> Option<Read<'_>> {
    let negative = field.first() == Some(&b'-');
    let start = usize::from(matches!(field.first(), Some(b'+' | b'-')));
    let end = digits_end(field, start, radix);
    (end > start).then(|| Read::Whole { negative, digits: &field[start..end], radix })
}

/// A number read into the array's element type (toElement of spreadsheet.mjs). Into a real, an integer is its value
/// rounded to the nearest double; a negative one in hexadecimal, octal or binary wraps to 64 bits unsigned (measured
/// with %x). Into an integer, a real rounds to nearest, ties to even, saturating to I64 (NaN is 0, unverified), and
/// both saturate to the type (I32 3000000000 is 2147483647, U8 -5 is 0, measured).
fn into_element(read: Option<Read>, element: Element) -> Value<'static> {
    match element {
        Element::Real => Value::Real(match read {
            None => 0.0,
            Some(Read::Real(real)) => real,
            Some(Read::Whole { negative, digits, radix }) => whole_as_real(negative, digits, radix),
        }),
        Element::Integer { bits, signed } => {
            let integer = match read {
                None => 0,
                Some(Read::Real(real)) if real.is_nan() => 0,
                // An infinity is ±2⁶⁴, past every type, so it saturates to the type's end.
                Some(Read::Real(real)) if real.is_infinite() => if real > 0.0 { TWO_TO_64 } else { -TWO_TO_64 },
                Some(Read::Real(real)) => i128::from(libm::rint(real) as i64),
                Some(Read::Whole { negative, digits, radix }) => whole_as_integer(negative, digits, radix),
            };
            let (lowest, highest) = if signed { (-(1i128 << (bits - 1)), (1i128 << (bits - 1)) - 1) } else { (0, (1i128 << bits) - 1) };
            Value::Integer(integer.clamp(lowest, highest))
        }
        Element::Text => Value::Text(b""),
    }
}

const TWO_TO_64: i128 = 1 << 64;

/// The digits' value, saturated far past any 64-bit value, and their low 64 bits.
fn whole_value(digits: &[u8], radix: u32) -> (u128, u64) {
    digits.iter().fold((0u128, 0u64), |(saturated, low), &digit| {
        let digit = (digit as char).to_digit(radix).unwrap_or(0);
        (saturated.saturating_mul(u128::from(radix)).saturating_add(u128::from(digit)), low.wrapping_mul(u64::from(radix)).wrapping_add(u64::from(digit)))
    })
}

fn whole_as_integer(negative: bool, digits: &[u8], radix: u32) -> i128 {
    let (saturated, low) = whole_value(digits, radix);
    let saturated = saturated.min(u128::from(u64::MAX)) as i128;
    match (negative, radix) {
        (false, _) => saturated,
        (true, 10) => -saturated,
        (true, _) => i128::from(low.wrapping_neg()),
    }
}

/// The integer as JavaScript's Number of a BigInt gives it: correctly rounded, ties to even.
fn whole_as_real(negative: bool, digits: &[u8], radix: u32) -> f64 {
    if negative && radix != 10 {
        return whole_value(digits, radix).1.wrapping_neg() as f64;
    }
    let magnitude = if radix == 10 { core::str::from_utf8(digits).ok().and_then(|text| text.parse::<f64>().ok()).unwrap_or(0.0) } else { power_of_two_value(digits, radix) };
    // A BigInt has no negative zero: "-0" is 0.
    if negative && magnitude != 0.0 { -magnitude } else { magnitude }
}

/// Digits of a power-of-two radix as a double correctly rounded, ties to even.
fn power_of_two_value(digits: &[u8], radix: u32) -> f64 {
    const KEPT_BITS: u32 = 64;
    const MANTISSA_BITS: u32 = 53;
    let bits_per_digit = radix.trailing_zeros();
    let (mut top, mut used, mut dropped, mut sticky) = (0u64, 0u32, 0i32, false);
    for &digit in digits {
        let value = (digit as char).to_digit(radix).unwrap_or(0);
        for shift in (0..bits_per_digit).rev() {
            let bit = (value >> shift) & 1;
            if used == 0 && bit == 0 {
                continue;
            }
            if used < KEPT_BITS {
                top = (top << 1) | u64::from(bit);
                used += 1;
            } else {
                dropped = dropped.saturating_add(1);
                sticky |= bit == 1;
            }
        }
    }
    if used <= MANTISSA_BITS {
        return top as f64;
    }
    let shift = used - MANTISSA_BITS;
    let (kept, rest, half) = (top >> shift, top & ((1u64 << shift) - 1), 1u64 << (shift - 1));
    let rounds_up = rest > half || (rest == half && (sticky || kept & 1 == 1));
    libm::scalbn((kept + u64::from(rounds_up)) as f64, (shift as i32).saturating_add(dropped))
}

#[cfg(test)]
mod tests {
    use super::*;

    const DBL: Element = Element::Real;
    const U8: Element = Element::Integer { bits: 8, signed: false };

    #[test]
    fn writes_rows_with_the_delimiter_and_an_end_of_line_each() {
        let elements = [Arg::Real(1.0), Arg::Real(2.5), Arg::Real(3.0), Arg::Real(4.0)];
        assert_eq!(array_to_text(b"%.3f", &elements, 2, b"", b"\r\n").unwrap(), b"1.000\t2.500\r\n3.000\t4.000\r\n");
        assert_eq!(array_to_text(b"%,3f", &elements[..1], 1, b",", b"\n").unwrap(), b"1.0000003f\n", "an unknown conversion is %f, then the literal");
        assert_eq!(array_to_text(b"x%;y", &elements[..1], 1, b",", b"\n").unwrap(), b"xy\n");
        assert_eq!(array_to_text(b"%d", &[Arg::Text(b"a b")], 1, b",", b"\n").unwrap(), b"a b\n");
    }

    #[test]
    fn reads_rows_padded_and_saturated() {
        let (sizes, elements) = text_to_array(b"%f", b"300,-5\r\n2.5\r\n", b",", 2, U8);
        assert_eq!(sizes, [2, 2]);
        assert_eq!(elements, [Value::Integer(255), Value::Integer(0), Value::Integer(2), Value::Integer(0)]);
        let (sizes, elements) = text_to_array(b"%x", b"-1\tff", b"", 1, DBL);
        assert_eq!(sizes, [2]);
        assert_eq!(elements, [Value::Real(18446744073709551615.0), Value::Real(255.0)]);
        assert_eq!(text_to_array(b"", b"\n", b",", 2, DBL).0, [1, 1]);
        assert_eq!(text_to_array(b"%f", b" 1.e3x;-nan;.5;-inf", b";", 1, DBL).1, [Value::Real(1000.0), Value::Real(0.0), Value::Real(0.5), Value::Real(f64::NEG_INFINITY)]);
    }
}
