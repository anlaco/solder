//! LabVIEW's format strings, as core/runtime/format-string.mjs parses and applies them (measured in LabVIEW 2026 Q3,
//! labview-captures/format-scan/, spec/04 Rule 21j): a format's pieces, and one specifier applied to one value. Array To
//! Spreadsheet String applies it to every element; Format Into String will apply it to its rows. A string is bytes, so
//! widths and precisions count bytes, as LabVIEW's do.

use alloc::vec::Vec;

use crate::decimal::{decimal, fractional, in_radix, scientific, signed_decimal};

/// A piece of a parsed format: literal text (`%%` already one `%`), a specifier, or `%;` with the decimal separator
/// it sets (`%.;`, `%,;`, or `.` for a bare `%;`).
#[derive(Debug, PartialEq)]
pub enum Piece<'a> {
    Literal(Vec<u8>),
    Specifier(Specifier<'a>),
    DecimalSeparator(u8),
}

/// `%[position$][flags][width][.precision]conversion`. The conversion is one character (its UTF-8 bytes), empty when
/// the format ends or a line ends after the `%`, or `[` for a character set, whose characters are in `set`.
#[derive(Debug, PartialEq, Clone)]
pub struct Specifier<'a> {
    pub conversion: &'a [u8],
    pub set: Option<&'a [u8]>,
    pub flags: &'a [u8],
    pub width: Option<usize>,
    pub precision: Option<usize>,
    pub position: Option<usize>,
}

impl Specifier<'_> {
    fn has_flag(&self, flag: u8) -> bool {
        self.flags.contains(&flag)
    }
}

/// %f with six decimals: what Array To Spreadsheet String writes for a number when the format has no specifier.
pub const DEFAULT_REAL: Specifier<'static> = Specifier { conversion: b"f", set: None, flags: b"", width: None, precision: None, position: None };

/// One value a specifier formats: a string's bytes are borrowed.
#[derive(Debug, Clone, Copy)]
pub enum Arg<'a> {
    Real(f64),
    Integer { value: i128, bits: u32, signed: bool },
    Boolean(bool),
    Text(&'a [u8]),
}

/// Why a specifier did not format its value, with LabVIEW's error codes (Help ▸ Explain Error) where it has one.
#[derive(Debug, PartialEq, Clone, Copy)]
pub enum FormatError {
    /// 81: the specifier does not fit the type of its value.
    TypeMismatch,
    /// 82: a specifier the engine does not know.
    UnknownSpecifier,
    /// The time formats %t and %T, not done yet (the JavaScript engine stops the Run on them).
    NotDone,
}

// ——— Parsing ———

/// The pieces of `format` (parseFormat of format-string.mjs).
pub fn parse(format: &[u8]) -> Vec<Piece<'_>> {
    let mut pieces = Vec::new();
    let mut literal = Vec::new();
    let mut at = 0;
    while at < format.len() {
        if format[at] != b'%' {
            literal.push(format[at]);
            at += 1;
            continue;
        }
        if let Some((separator, length)) = decimal_separator_code(&format[at..]) {
            flush(&mut pieces, &mut literal);
            pieces.push(Piece::DecimalSeparator(separator));
            at += length;
            continue;
        }
        let (specifier, end) = specifier_at(format, at + 1);
        at = end;
        if specifier.conversion == b"%" {
            literal.push(b'%');
            continue;
        }
        flush(&mut pieces, &mut literal);
        pieces.push(Piece::Specifier(specifier));
    }
    flush(&mut pieces, &mut literal);
    pieces
}

fn flush<'a>(pieces: &mut Vec<Piece<'a>>, literal: &mut Vec<u8>) {
    if !literal.is_empty() {
        pieces.push(Piece::Literal(core::mem::take(literal)));
    }
}

/// `%;`, `%.;` or `%,;` at the start of `text`: the separator and the code's length.
fn decimal_separator_code(text: &[u8]) -> Option<(u8, usize)> {
    match text {
        [b'%', b';', ..] => Some((b'.', 2)),
        [b'%', separator @ (b'.' | b','), b';', ..] => Some((*separator, 3)),
        _ => None,
    }
}

/// The digits at `at`: their value (saturated) and where they end.
fn number_at(format: &[u8], at: usize) -> (Option<usize>, usize) {
    let end = at + format[at..].iter().take_while(|byte| byte.is_ascii_digit()).count();
    let value = format[at..end].iter().fold(0usize, |value, digit| value.saturating_mul(10).saturating_add(usize::from(digit - b'0')));
    ((end > at).then_some(value), end)
}

/// The specifier whose `%` is just before `at`, and where it ends.
fn specifier_at(format: &[u8], at: usize) -> (Specifier<'_>, usize) {
    let (digits, after_digits) = number_at(format, at);
    let (position, flags_start) = match (digits, format.get(after_digits)) {
        (Some(position), Some(b'$')) => (Some(position), after_digits + 1),
        _ => (None, at),
    };
    let flags_end = flags_start + format[flags_start..].iter().take_while(|byte| b"-+0# ^".contains(byte)).count();
    let (width, width_end) = number_at(format, flags_end);
    let (precision, precision_end) = match format.get(width_end) {
        Some(b'.') => match number_at(format, width_end + 1) {
            (Some(precision), end) => (Some(precision), end),
            (None, _) => (None, width_end),
        },
        _ => (None, width_end),
    };
    let (conversion, set, end) = conversion_at(format, precision_end);
    (Specifier { conversion, set, flags: &format[flags_start..flags_end], width, precision, position }, end)
}

/// The conversion at `at`: a character set `[^]...]` when it closes, else one character that is not a line's end.
fn conversion_at(format: &[u8], at: usize) -> (&[u8], Option<&[u8]>, usize) {
    if format.get(at) == Some(&b'[') {
        let mut close = at + 1;
        close += usize::from(format.get(close) == Some(&b'^'));
        close += usize::from(format.get(close) == Some(&b']'));
        close += format[close.min(format.len())..].iter().take_while(|&&byte| byte != b']').count();
        return match format.get(close) {
            Some(b']') => (b"[", Some(&format[at + 1..close]), close + 1),
            _ => (b"[", Some(b""), at + 1),
        };
    }
    let length = character_length(&format[at.min(format.len())..]);
    (&format[at..at + length], None, at + length)
}

/// The length of the character at the start of `text` as JavaScript's `.` takes one: none at the end or at a line's end
/// (LF, CR, U+2028, U+2029); a valid UTF-8 sequence whole; any other byte alone.
fn character_length(text: &[u8]) -> usize {
    match text {
        [] | [b'\n' | b'\r', ..] | [0xe2, 0x80, 0xa8 | 0xa9, ..] => 0,
        [lead, ..] => {
            let length = match lead {
                0xc2..=0xdf => 2,
                0xe0..=0xef => 3,
                0xf0..=0xf4 => 4,
                _ => 1,
            };
            if length > 1 && text.get(..length).is_some_and(|sequence| core::str::from_utf8(sequence).is_ok()) { length } else { 1 }
        }
    }
}

// ——— One specifier applied to one value ———

const DEFAULT_PRECISION: usize = 6;
/// %g is fixed notation from 1e-4 up to (not including) 1e7, and scientific outside (measured).
const G_FIXED_FROM: f64 = 1e-4;
const G_FIXED_BELOW: f64 = 1e7;
/// The width in bits a real and a Boolean take for %x, %o and %b (measured: a real goes through I64).
const REAL_BITS: u32 = 64;
const BOOLEAN_BITS: u32 = 8;

/// `specifier` applied to `arg`, its point written as `decimal` (formatPiece of format-string.mjs).
pub fn format_one(specifier: &Specifier, arg: Arg, decimal: &[u8]) -> Result<Vec<u8>, FormatError> {
    match specifier.conversion {
        b"t" | b"T" => Err(FormatError::NotDone),
        b"s" | b"S" => match arg {
            Arg::Boolean(value) => Ok(pad(if value { b"TRUE".to_vec() } else { b"FALSE".to_vec() }, specifier, false)),
            Arg::Text(text) => Ok(pad(text[..specifier.precision.map_or(text.len(), |precision| precision.min(text.len()))].to_vec(), specifier, false)),
            _ => Err(FormatError::TypeMismatch),
        },
        b"d" | b"u" | b"x" | b"X" | b"o" | b"b" | b"f" | b"F" | b"e" | b"E" | b"g" | b"G" | b"p" => {
            if let Arg::Text(_) = arg {
                return Err(FormatError::TypeMismatch);
            }
            let text = if b"duxXob".contains(&specifier.conversion[0]) { integer_text(arg, specifier) } else { real_text(arg, specifier, decimal) };
            Ok(pad(text, specifier, true))
        }
        _ => Err(FormatError::UnknownSpecifier),
    }
}

/// A value as a 64-bit integer: a real rounds to nearest, ties to even, and saturates; NaN gives the maximum (measured).
fn integer_value(arg: Arg) -> i128 {
    match arg {
        Arg::Integer { value, .. } => value,
        Arg::Boolean(value) => i128::from(value),
        Arg::Real(x) if x.is_nan() => i128::from(i64::MAX),
        Arg::Real(x) => i128::from(libm::rint(x) as i64),
        Arg::Text(_) => 0,
    }
}

fn integer_text(arg: Arg, specifier: &Specifier) -> Vec<u8> {
    let value = integer_value(arg);
    let radix = match specifier.conversion[0] {
        b'd' | b'u' => return with_sign(signed_decimal_wide(value), specifier),
        b'x' | b'X' => 16,
        b'o' => 8,
        _ => 2,
    };
    let bits = match arg {
        Arg::Integer { bits, .. } => bits,
        Arg::Boolean(_) => BOOLEAN_BITS,
        _ => REAL_BITS,
    };
    // The low `bits` bits, as an unsigned number: a negative value is its two's complement.
    let pattern = if bits >= REAL_BITS { value as u64 } else { value as u64 & ((1u64 << bits) - 1) };
    in_radix(pattern, radix)
}

/// A value of I64 or U64 in decimal: one above I64's range is a U64's.
fn signed_decimal_wide(value: i128) -> Vec<u8> {
    match i64::try_from(value) {
        Ok(small) => signed_decimal(small),
        Err(_) => decimal(value as u64),
    }
}

fn with_sign(text: Vec<u8>, specifier: &Specifier) -> Vec<u8> {
    if specifier.has_flag(b'+') && text.first() != Some(&b'-') { [b"+".as_slice(), &text].concat() } else { text }
}

fn real_text(arg: Arg, specifier: &Specifier, decimal: &[u8]) -> Vec<u8> {
    let precision = specifier.precision.unwrap_or(DEFAULT_PRECISION);
    let conversion = specifier.conversion[0].to_ascii_lowercase();
    // An integer is exact in %f: U64 max gives 18446744073709551615.000000 (measured).
    if !matches!(arg, Arg::Real(_)) && conversion == b'f' {
        let mut text = signed_decimal_wide(integer_value(arg));
        if precision > 0 {
            text.extend_from_slice(decimal);
            text.extend(core::iter::repeat_n(b'0', precision));
        }
        return with_sign(text, specifier);
    }
    let x = match arg {
        Arg::Real(x) => x,
        other => integer_value(other) as f64,
    };
    if !x.is_finite() {
        return not_finite(x);
    }
    let text = match conversion {
        b'f' => fractional(x, precision),
        // %^e is engineering notation.
        b'e' => scientific(x, precision, specifier.has_flag(b'^')),
        b'g' if x == 0.0 || (G_FIXED_FROM..G_FIXED_BELOW).contains(&libm::fabs(x)) => fractional(x, precision),
        b'g' => scientific(x, precision, false),
        _ => si_text(x, precision),
    };
    with_sign(with_decimal(text, decimal), specifier)
}

/// NaN, Inf or -Inf as LabVIEW writes them.
pub fn not_finite(x: f64) -> Vec<u8> {
    (if x.is_nan() { "NaN" } else if x > 0.0 { "Inf" } else { "-Inf" }).as_bytes().to_vec()
}

/// `text` with its first point written as `decimal`.
fn with_decimal(text: Vec<u8>, decimal: &[u8]) -> Vec<u8> {
    match text.iter().position(|&byte| byte == b'.') {
        Some(point) if decimal != b"." => [&text[..point], decimal, &text[point + 1..]].concat(),
        _ => text,
    }
}

/// The SI prefixes of %p, by exponent from -24 to 24 in steps of 3.
const SI_PREFIXES: [&[u8]; 17] = [b"y", b"z", b"a", b"f", b"p", b"n", b"u", b"m", b"", b"k", b"M", b"G", b"T", b"P", b"E", b"Z", b"Y"];
const SI_LOWEST_EXPONENT: i32 = -24;

/// %p: engineering notation with an SI prefix instead of the exponent (12345.6 gives 12.345600k); past the prefixes,
/// the engineering notation itself.
fn si_text(x: f64, precision: usize) -> Vec<u8> {
    if x == 0.0 {
        return fractional(x, precision);
    }
    let engineering = scientific(x, precision, true);
    let marker = engineering.iter().position(|&byte| byte == b'E').unwrap_or(engineering.len());
    let exponent = parse_exponent(&engineering[marker + 1..]);
    let index = (exponent - SI_LOWEST_EXPONENT) / 3;
    match usize::try_from(index).ok().and_then(|index| SI_PREFIXES.get(index)) {
        Some(prefix) => [&engineering[..marker], prefix].concat(),
        None => engineering,
    }
}

fn parse_exponent(text: &[u8]) -> i32 {
    let (negative, digits) = match text {
        [b'-', rest @ ..] => (true, rest),
        [b'+', rest @ ..] => (false, rest),
        rest => (false, rest),
    };
    let magnitude = digits.iter().fold(0i32, |value, digit| value * 10 + i32::from(digit - b'0'));
    if negative { -magnitude } else { magnitude }
}

/// Pads to the minimum width: spaces on the left, on the right with "-", or zeros after the sign with "0" for a number
/// that starts with a digit.
fn pad(text: Vec<u8>, specifier: &Specifier, numeric: bool) -> Vec<u8> {
    let width = specifier.width.unwrap_or(0);
    if text.len() >= width {
        return text;
    }
    let fill = width - text.len();
    if specifier.has_flag(b'-') {
        return [text, alloc::vec![b' '; fill]].concat();
    }
    let sign = usize::from(matches!(text.first(), Some(b'+' | b'-')));
    let starts_with_digit = text.get(sign).is_some_and(|byte| byte.is_ascii_digit() || (b'A'..=b'F').contains(byte));
    if numeric && specifier.has_flag(b'0') && starts_with_digit {
        return [&text[..sign], &alloc::vec![b'0'; fill], &text[sign..]].concat();
    }
    [alloc::vec![b' '; fill], text].concat()
}

#[cfg(test)]
mod tests {
    use super::*;

    fn formatted(format: &str, arg: Arg) -> Result<alloc::string::String, FormatError> {
        let pieces = parse(format.as_bytes());
        let Some(Piece::Specifier(specifier)) = pieces.first() else { panic!("no specifier in {format}") };
        format_one(specifier, arg, b".").map(|bytes| alloc::string::String::from_utf8(bytes).unwrap())
    }

    #[test]
    fn parses_positions_flags_widths_sets_and_separators() {
        let pieces = parse(b"a%%b%2$-08.3f%[^]x]%.;%");
        assert_eq!(pieces[0], Piece::Literal(b"a%b".to_vec()));
        assert_eq!(pieces[1], Piece::Specifier(Specifier { conversion: b"f", set: None, flags: b"-0", width: Some(8), precision: Some(3), position: Some(2) }));
        assert_eq!(pieces[2], Piece::Specifier(Specifier { conversion: b"[", set: Some(b"^]x"), flags: b"", width: None, precision: None, position: None }));
        assert_eq!(pieces[3], Piece::DecimalSeparator(b'.'));
        assert_eq!(pieces[4], Piece::Specifier(Specifier { conversion: b"", set: None, flags: b"", width: None, precision: None, position: None }));
        // `%5.` has no precision: the point is the conversion; an unclosed set is `[` alone.
        assert!(matches!(&parse(b"%5.")[0], Piece::Specifier(Specifier { conversion: b".", width: Some(5), .. })));
        assert!(matches!(&parse(b"%[ab")[..], [Piece::Specifier(Specifier { conversion: b"[", set: Some(b""), .. }), Piece::Literal(_)]));
    }

    #[test]
    fn formats_as_measured() {
        assert_eq!(formatted("%x", Arg::Integer { value: -1, bits: 16, signed: true }).unwrap(), "FFFF");
        assert_eq!(formatted("%d", Arg::Integer { value: u64::MAX as i128, bits: 64, signed: false }).unwrap(), "18446744073709551615");
        assert_eq!(formatted("%f", Arg::Integer { value: u64::MAX as i128, bits: 64, signed: false }).unwrap(), "18446744073709551615.000000");
        assert_eq!(formatted("%d", Arg::Real(f64::NAN)).unwrap(), "9223372036854775807");
        assert_eq!(formatted("%+08.2f", Arg::Real(-3.14159)).unwrap(), "-0003.14");
        assert_eq!(formatted("%08f", Arg::Real(f64::INFINITY)).unwrap(), "     Inf");
        assert_eq!(formatted("%p", Arg::Real(12345.6)).unwrap(), "12.345600k");
        assert_eq!(formatted("%g", Arg::Real(1e7)).unwrap(), "1.000000E+7");
        assert_eq!(formatted("%-5s|", Arg::Text(b"ab")).unwrap(), "ab   ");
        assert_eq!(formatted("%.1s", Arg::Text(b"ab")).unwrap(), "a");
        assert_eq!(formatted("%s", Arg::Real(1.0)), Err(FormatError::TypeMismatch));
        assert_eq!(formatted("%q", Arg::Real(1.0)), Err(FormatError::UnknownSpecifier));
    }
}
