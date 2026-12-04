//! Scan From String, as core/runtime/format-string.mjs did it (measured in LabVIEW 2026 Q3, labview-captures/format-scan/,
//! spec/04 Rule 21j). A field of a number is read as a double and then put into its output, rounded and saturated, as
//! JavaScript did: a 64-bit integer past 2⁵³ loses its last digits (to be measured and fixed, as DT-122 did for the
//! Number/String functions).

use alloc::vec::Vec;

use crate::decimal::power_of_two_value;
use crate::format::{Piece, Specifier};
use crate::format_into::{RowError, RowKind, assign_rows, codes, pieces_for, trap};

/// An output of Scan From String: its type and its default value.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Output<'a> {
    Real(f64),
    Integer { value: i128, bits: u32, signed: bool },
    Boolean(bool),
    Text(&'a [u8]),
}

/// What Scan From String gives: each output's value, where it stopped in the input, and its error.
#[derive(Debug, PartialEq)]
pub struct Scanned<'a> {
    pub values: Vec<Output<'a>>,
    pub position: usize,
    pub error: Option<RowError>,
}

impl Output<'_> {
    fn kind(&self) -> RowKind {
        match self {
            Output::Real(_) => RowKind::Real,
            Output::Integer { .. } => RowKind::Integer,
            _ => RowKind::Other,
        }
    }
}

const fn is_whitespace(byte: u8) -> bool {
    matches!(byte, b' ' | b'\t' | b'\r' | b'\n')
}

fn is_string_conversion(conversion: &[u8]) -> bool {
    matches!(conversion, b"s" | b"S" | b"[")
}

fn is_numeric_conversion(conversion: &[u8]) -> bool {
    matches!(conversion, b"d" | b"u" | b"x" | b"X" | b"o" | b"b" | b"f" | b"F" | b"e" | b"E" | b"g" | b"G" | b"p")
}

/// Scan From String: reads `outputs.len()` values from `input` from `start` (clamped to its length) with `format`
/// (empty: each output's default format, separated by whitespace). A conversion that fails is error 85: the outputs
/// before it keep what was read, the rest their defaults, and the scan stops where it failed. A count or type error is
/// found before scanning: every output keeps its default and nothing is read.
pub fn scan_from_string<'a>(input: &'a [u8], format: &[u8], start: usize, outputs: &[Output<'a>], separator: &[u8]) -> Scanned<'a> {
    let kinds: Vec<RowKind> = outputs.iter().map(Output::kind).collect();
    let pieces = pieces_for(format, &kinds);
    let not_scanned = |code, arg| Scanned { values: outputs.to_vec(), position: 0, error: Some(RowError { code, arg }) };
    let rows = match assign_rows(&pieces, outputs.len()) {
        Ok(rows) => rows,
        Err(code) => return not_scanned(code, None),
    };
    let specifiers = pieces.iter().filter_map(|piece| if let Piece::Specifier(specifier) = piece { Some(specifier) } else { None });
    for (specifier, &row) in specifiers.zip(&rows) {
        if matches!(specifier.conversion, b"t" | b"T") {
            trap();
        }
        if !is_numeric_conversion(specifier.conversion) && !is_string_conversion(specifier.conversion) {
            return not_scanned(codes::UNKNOWN_SPECIFIER, Some(row + 1));
        }
        if is_string_conversion(specifier.conversion) != matches!(outputs[row], Output::Text(_)) {
            return not_scanned(codes::TYPE_MISMATCH, Some(row + 1));
        }
    }
    scan_pieces(input, &pieces, &rows, start.min(input.len()), outputs, separator)
}

fn scan_pieces<'a>(input: &'a [u8], pieces: &[Piece], rows: &[usize], begin: usize, outputs: &[Output<'a>], separator: &[u8]) -> Scanned<'a> {
    let mut values = outputs.to_vec();
    let mut position = begin;
    let mut decimal: &[u8] = separator;
    let mut specifier_index = 0;
    for piece in pieces {
        match piece {
            Piece::DecimalSeparator(code) => decimal = core::slice::from_ref(code),
            Piece::Literal(literal) => match match_literal(input, position, literal) {
                Some(end) => position = end,
                None => {
                    let arg = rows.get(specifier_index).map(|row| row + 1);
                    return Scanned { values, position, error: Some(RowError { code: codes::SCAN_FAILED, arg }) };
                }
            },
            Piece::Specifier(specifier) => {
                let row = rows[specifier_index];
                specifier_index += 1;
                let field_start = if specifier.conversion == b"[" { position } else { skip_whitespace(input, position) };
                let Some((field, end)) = read_field(input, field_start, specifier, decimal) else {
                    return Scanned { values, position: field_start, error: Some(RowError { code: codes::SCAN_FAILED, arg: Some(row + 1) }) };
                };
                values[row] = into_output(field, outputs[row]);
                position = end;
            }
        }
    }
    Scanned { values, position, error: None }
}

/// Literal text of the format: whitespace matches any run of whitespace (also none); anything else, itself.
fn match_literal(input: &[u8], position: usize, literal: &[u8]) -> Option<usize> {
    let mut at = position;
    for &byte in literal {
        if is_whitespace(byte) {
            at = skip_whitespace(input, at);
        } else if input.get(at) == Some(&byte) {
            at += 1;
        } else {
            return None;
        }
    }
    Some(at)
}

fn skip_whitespace(input: &[u8], position: usize) -> usize {
    position + input[position..].iter().take_while(|&&byte| is_whitespace(byte)).count()
}

/// A field read: a number (as a double) or a string's bytes.
enum Field<'a> {
    Number(f64),
    Text(&'a [u8]),
}

/// The field at `start`, as long as the conversion takes, within the width: its value and where it ends; none when
/// nothing matches.
fn read_field<'a>(input: &'a [u8], start: usize, specifier: &Specifier, decimal: &[u8]) -> Option<(Field<'a>, usize)> {
    let text = &input[start..specifier.width.map_or(input.len(), |width| input.len().min(start.saturating_add(width)))];
    let (length, field) = match specifier.conversion {
        b"d" | b"u" => {
            let length = signed_digits(text, 10);
            (length, Field::Number(decimal_value(&text[..length])))
        }
        b"x" | b"X" | b"o" | b"b" => {
            let radix = match specifier.conversion[0] {
                b'o' => 8,
                b'b' => 2,
                _ => 16,
            };
            let length = digits_end(text, 0, radix);
            (length, Field::Number(power_of_two_value(&text[..length], radix)))
        }
        b"s" | b"S" => (text.iter().take_while(|&&byte| !is_whitespace(byte)).count(), Field::Text(b"")),
        b"[" => (text.iter().take_while(|&&byte| set_contains(specifier.set.unwrap_or(b""), byte)).count(), Field::Text(b"")),
        conversion => {
            let si = conversion == b"p";
            let length = real_length(text, decimal, si);
            (length, Field::Number(real_value(&text[..length], decimal, si)))
        }
    };
    if length == 0 {
        return None;
    }
    let field = if let Field::Text(_) = field { Field::Text(&text[..length]) } else { field };
    Some((field, start + length))
}

fn digits_end(text: &[u8], at: usize, radix: u32) -> usize {
    at + text[at.min(text.len())..].iter().take_while(|&&byte| (byte as char).is_digit(radix)).count()
}

/// `[+-]?digits`: its length, or 0.
fn signed_digits(text: &[u8], radix: u32) -> usize {
    let after_sign = usize::from(matches!(text.first(), Some(b'+' | b'-')));
    let end = digits_end(text, after_sign, radix);
    if end > after_sign { end } else { 0 }
}

/// A decimal number's text as JavaScript's Number reads it (a sign, digits, a point, an exponent).
fn decimal_value(text: &[u8]) -> f64 {
    core::str::from_utf8(text).ok().and_then(|number| number.parse().ok()).unwrap_or(f64::NAN)
}

/// The SI prefixes %p reads, with the factor of each (the doubles nearest to the powers of ten, as JavaScript's `10 ** n`).
const SI_PREFIXES: [(u8, f64); 16] = [
    (b'y', 1e-24), (b'z', 1e-21), (b'a', 1e-18), (b'f', 1e-15), (b'p', 1e-12), (b'n', 1e-9), (b'u', 1e-6), (b'm', 1e-3),
    (b'k', 1e3), (b'M', 1e6), (b'G', 1e9), (b'T', 1e12), (b'P', 1e15), (b'E', 1e18), (b'Z', 1e21), (b'Y', 1e24),
];

/// The length of a real at the start of `text`: `[+-]?(digits[point]digits* | point digits)([eE][+-]?digits)?`, then
/// for %p an SI prefix of any case (JavaScript's pattern was case-insensitive), or `[+-]?inf` or `nan` in any case.
fn real_length(text: &[u8], decimal: &[u8], si: bool) -> usize {
    let after_sign = usize::from(matches!(text.first(), Some(b'+' | b'-')));
    let integer_end = digits_end(text, after_sign, 10);
    let at_point = |at: usize| !decimal.is_empty() && text[at.min(text.len())..].starts_with(decimal);
    let mantissa_end = if integer_end > after_sign {
        if at_point(integer_end) { digits_end(text, integer_end + decimal.len(), 10) } else { integer_end }
    } else if at_point(after_sign) && digits_end(text, after_sign + decimal.len(), 10) > after_sign + decimal.len() {
        digits_end(text, after_sign + decimal.len(), 10)
    } else if text.get(after_sign..after_sign + 3).is_some_and(|word| word.eq_ignore_ascii_case(b"inf")) {
        return after_sign + 3;
    } else {
        return if text.get(..3).is_some_and(|word| word.eq_ignore_ascii_case(b"nan")) { 3 } else { 0 };
    };
    let end = exponent_end(text, mantissa_end);
    let prefixed = si && text.get(end).is_some_and(|letter| SI_PREFIXES.iter().any(|(prefix, _)| prefix.eq_ignore_ascii_case(letter)));
    end + usize::from(prefixed)
}

/// Past `[eE][+-]?digits` at `at`, or `at` when there is no whole exponent there.
fn exponent_end(text: &[u8], at: usize) -> usize {
    if !matches!(text.get(at), Some(b'e' | b'E')) {
        return at;
    }
    let digits = at + 1 + usize::from(matches!(text.get(at + 1), Some(b'+' | b'-')));
    let end = digits_end(text, digits, 10);
    if end > digits { end } else { at }
}

/// A real's value. With %p a last letter that is a prefix of that exact case multiplies the rest; any other is part of
/// the number, which then is none (JavaScript read "5K" as NaN).
fn real_value(text: &[u8], decimal: &[u8], si: bool) -> f64 {
    let factor = si.then(|| text.last().and_then(|last| SI_PREFIXES.iter().find(|(prefix, _)| prefix == last))).flatten();
    match factor {
        Some((_, factor)) => plain_real(&text[..text.len() - 1], decimal) * factor,
        None => plain_real(text, decimal),
    }
}

/// ±inf and nan by name, in any case; else the number with its first `decimal` made '.'.
fn plain_real(text: &[u8], decimal: &[u8]) -> f64 {
    let unsigned = text.strip_prefix(b"-").or_else(|| text.strip_prefix(b"+")).unwrap_or(text);
    if unsigned.eq_ignore_ascii_case(b"inf") {
        return if text[0] == b'-' { f64::NEG_INFINITY } else { f64::INFINITY };
    }
    if text.eq_ignore_ascii_case(b"nan") {
        return f64::NAN;
    }
    with_point(text, decimal)
}

/// `text` read as a decimal number, its first `decimal` made '.'.
fn with_point(text: &[u8], decimal: &[u8]) -> f64 {
    match (decimal != b".").then(|| text.windows(decimal.len()).position(|window| window == decimal)).flatten() {
        Some(at) => decimal_value(&[&text[..at], b".", &text[at + decimal.len()..]].concat()),
        None => decimal_value(text),
    }
}

/// Is `byte` in the character set of `%[...]`: `^` first negates, `a-z` is a range, anything else itself.
fn set_contains(set: &[u8], byte: u8) -> bool {
    let (negated, items) = match set {
        [b'^', rest @ ..] => (true, rest),
        whole => (false, whole),
    };
    let mut at = 0;
    let mut found = false;
    while at < items.len() {
        if at + 2 < items.len() && items[at + 1] == b'-' {
            if items[at] > items[at + 2] {
                trap();
            }
            found |= (items[at]..=items[at + 2]).contains(&byte);
            at += 3;
        } else {
            found |= items[at] == byte;
            at += 1;
        }
    }
    found != negated
}

/// A field into its output: an integer rounds to nearest, ties to even, and saturates (NaN gives the maximum, measured);
/// a Boolean is true for any number but 0.
fn into_output<'a>(field: Field<'a>, output: Output<'a>) -> Output<'a> {
    match (field, output) {
        (Field::Text(text), _) => Output::Text(text),
        (Field::Number(number), Output::Real(_)) => Output::Real(number),
        (Field::Number(number), Output::Boolean(_)) => Output::Boolean(number != 0.0),
        (Field::Number(number), Output::Integer { bits, signed, .. }) => {
            let (lowest, highest) = if signed { (-(1i128 << (bits - 1)), (1i128 << (bits - 1)) - 1) } else { (0, (1i128 << bits) - 1) };
            let value = if number.is_nan() {
                highest
            } else if number.is_infinite() {
                if number > 0.0 { highest } else { lowest }
            } else {
                i128::from(libm::rint(number) as i64).clamp(lowest, highest)
            };
            Output::Integer { value, bits, signed }
        }
        (Field::Number(_), text) => text,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const REAL: Output = Output::Real(-1.0);
    const I32: Output = Output::Integer { value: 0, bits: 32, signed: true };

    #[test]
    fn scans_numbers_strings_and_sets() {
        let scanned = scan_from_string(b"x 12 3,5e1 abc!", b"x %d %f %[a-c]", 0, &[I32, REAL, Output::Text(b"")], b",");
        assert_eq!(scanned.values, [Output::Integer { value: 12, bits: 32, signed: true }, Output::Real(35.0), Output::Text(b"abc")]);
        assert_eq!(scanned.position, 14);
        assert_eq!(scanned.error, None);
        assert_eq!(scan_from_string(b"5k", b"%p", 0, &[REAL], b".").values, [Output::Real(5000.0)]);
        assert!(matches!(scan_from_string(b"5K", b"%p", 0, &[REAL], b".").values[0], Output::Real(value) if value.is_nan()));
    }

    #[test]
    fn stops_where_it_fails() {
        let scanned = scan_from_string(b"1 x", b"%d %d", 0, &[I32, I32], b".");
        assert_eq!(scanned.values[0], Output::Integer { value: 1, bits: 32, signed: true });
        assert_eq!(scanned.position, 2);
        assert_eq!(scanned.error, Some(RowError { code: codes::SCAN_FAILED, arg: Some(2) }));
        assert_eq!(scan_from_string(b"1", b"%s", 0, &[I32], b".").error, Some(RowError { code: codes::TYPE_MISMATCH, arg: Some(1) }));
    }
}
