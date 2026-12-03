//! Number/String Conversion (the former `cad` imports dec, hex, oct, frac, exp, eng and leer_*,
//! core/compiler/host-imports.mjs), computed inside the module (DT-120) as JavaScript computed them
//! (core/runtime/number-text.mjs), measured in LabVIEW 2026 Q3 (labview-captures/string/). Output cells first. The
//! exports are named for what they do: `exp` would be C's exponential.

use alloc::vec::Vec;

use crate::decimal::{fractional, in_radix, scientific, signed_decimal};
use crate::memory::{block_bytes, write_block};

/// `SCHEDULER + HEADER.decimalSeparator` (pool-scheduler.mjs): the system's decimal separator, a Unicode code point
/// written by the host as the Run starts (DT-120 §3), for Use System Decimal Point.
const DECIMAL_SEPARATOR_ADDRESS: usize = 144 + 120;
const ALL_BITS: i32 = 64;

fn system_separator() -> char {
    char::from_u32(unsafe { *(DECIMAL_SEPARATOR_ADDRESS as *const u32) }).unwrap_or('.')
}

/// `text` padded to `width` bytes: on the left with `fill` when the width is positive, on the right with spaces when it
/// is negative; never cut.
fn padded(text: Vec<u8>, width: i32, fill: u8) -> Vec<u8> {
    let wanted = width.unsigned_abs() as usize;
    if text.len() >= wanted {
        return text;
    }
    let padding = alloc::vec![if width > 0 { fill } else { b' ' }; wanted - text.len()];
    if width > 0 { [padding, text].concat() } else { [text, padding].concat() }
}

/// A float rounded to the nearest integer, ties to even, saturated to I64; NaN is 0.
fn to_i64(x: f64) -> i64 {
    libm::rint(x) as i64
}

/// The low `bits` bits of `value`, as an unsigned number (a negative one is its two's complement).
fn low_bits(value: i64, bits: i32) -> u64 {
    if bits >= ALL_BITS { value as u64 } else { value as u64 & ((1u64 << bits) - 1) }
}


/// Number To Decimal String.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn number_to_decimal(cell: u32, x: f64, width: i32, _bits: i32) {
    unsafe { write_block(cell, &padded(signed_decimal(to_i64(x)), width, b' ')) };
}

/// Number To Hexadecimal String: upper case, its type's `bits` (a negative number is its two's complement), padded
/// with zeros.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn number_to_hexadecimal(cell: u32, x: f64, width: i32, bits: i32) {
    unsafe { write_block(cell, &padded(in_radix(low_bits(to_i64(x), bits), 16), width, b'0')) };
}

/// Number To Octal String, as Number To Hexadecimal String.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn number_to_octal(cell: u32, x: f64, width: i32, bits: i32) {
    unsafe { write_block(cell, &padded(in_radix(low_bits(to_i64(x), bits), 8), width, b'0')) };
}

/// NaN, Inf or -Inf as LabVIEW writes them.
fn not_finite(x: f64) -> Vec<u8> {
    (if x.is_nan() { "NaN" } else if x > 0.0 { "Inf" } else { "-Inf" }).as_bytes().to_vec()
}

/// A float notation of `x`, its point the system's separator when `use_system` is set, padded to `width`.
fn float_string(x: f64, width: i32, precision: i32, use_system: i32, notation: fn(f64, usize) -> Vec<u8>) -> Vec<u8> {
    if !x.is_finite() {
        return padded(not_finite(x), width, b' ');
    }
    let text = notation(x, precision.max(0) as usize);
    let separator = if use_system != 0 { system_separator() } else { '.' };
    let text = if separator == '.' { text } else { with_separator(text, separator) };
    padded(text, width, b' ')
}

fn with_separator(text: Vec<u8>, separator: char) -> Vec<u8> {
    let mut encoded = [0u8; 4];
    let separator = separator.encode_utf8(&mut encoded).as_bytes();
    match text.iter().position(|&byte| byte == b'.') {
        Some(point) => [&text[..point], separator, &text[point + 1..]].concat(),
        None => text,
    }
}

/// Number To Fractional String.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn number_to_fractional(cell: u32, x: f64, width: i32, precision: i32, use_system: i32) {
    unsafe { write_block(cell, &float_string(x, width, precision, use_system, fractional)) };
}

/// Number To Exponential String.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn number_to_exponential(cell: u32, x: f64, width: i32, precision: i32, use_system: i32) {
    unsafe { write_block(cell, &float_string(x, width, precision, use_system, |x, places| scientific(x, places, false))) };
}

/// Number To Engineering String.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn number_to_engineering(cell: u32, x: f64, width: i32, precision: i32, use_system: i32) {
    unsafe { write_block(cell, &float_string(x, width, precision, use_system, |x, places| scientific(x, places, true))) };
}

// ——— From text: Decimal/Hexadecimal/Octal/Fract-Exp String To Number ———

/// What the readers skip before a number (measured: space, tab, carriage return, line feed).
fn skip_whitespace(bytes: &[u8], at: usize) -> usize {
    at + bytes[at..].iter().take_while(|&&byte| matches!(byte, b' ' | b'\t' | b'\r' | b'\n')).count()
}

fn run_of(bytes: &[u8], at: usize, belongs: fn(&u8) -> bool) -> usize {
    at + bytes[at.min(bytes.len())..].iter().take_while(|byte| belongs(byte)).count()
}

fn optional_sign(bytes: &[u8], at: usize) -> usize {
    at + usize::from(matches!(bytes.get(at), Some(b'+' | b'-')))
}

/// Reads a number of `string` from `offset` with `read`, which gives where the number's text starts and ends and its
/// value; writes the offset past it into `offset_past_cell` and gives the value, or NaN (and the offset, never below
/// 0) when there is none.
unsafe fn read_number(offset_past_cell: u32, string: u32, offset: i32, read: fn(&[u8], usize) -> Option<(usize, f64)>) -> f64 {
    let bytes = unsafe { block_bytes(string) };
    let start = offset.max(0) as usize;
    let found = if start <= bytes.len() { read(bytes, skip_whitespace(bytes, start)) } else { None };
    let (past, value) = found.unwrap_or((start, f64::NAN));
    unsafe { *(offset_past_cell as usize as *mut i32) = past as i32 };
    value
}

/// `bytes[from..to]` read as a decimal float, correctly rounded (as JavaScript's Number reads it).
fn decimal_value(bytes: &[u8], from: usize, to: usize) -> f64 {
    core::str::from_utf8(&bytes[from..to]).ok().and_then(|text| text.parse().ok()).unwrap_or(f64::NAN)
}

fn read_decimal_text(bytes: &[u8], at: usize) -> Option<(usize, f64)> {
    let digits = optional_sign(bytes, at);
    let end = run_of(bytes, digits, u8::is_ascii_digit);
    (end > digits).then(|| (end, decimal_value(bytes, at, end)))
}

/// The digits of a power-of-two base, as a double correctly rounded (ties to even), as JavaScript's parseInt gives.
fn power_of_two_value(digits: &[u8], bits_per_digit: u32, value_of: fn(u8) -> u32) -> f64 {
    const KEPT_BITS: u32 = 64;
    const MANTISSA_BITS: u32 = 53;
    let (mut top, mut used, mut dropped, mut sticky) = (0u64, 0u32, 0i32, false);
    for &digit in digits {
        let value = value_of(digit);
        for shift in (0..bits_per_digit).rev() {
            let bit = (value >> shift) & 1;
            if used == 0 && bit == 0 {
                continue;
            }
            if used < KEPT_BITS {
                top = (top << 1) | u64::from(bit);
                used += 1;
            } else {
                dropped += 1;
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
    libm::scalbn((kept + u64::from(rounds_up)) as f64, shift as i32 + dropped)
}

fn read_hexadecimal_text(bytes: &[u8], at: usize) -> Option<(usize, f64)> {
    let end = run_of(bytes, at, u8::is_ascii_hexdigit);
    (end > at).then(|| (end, power_of_two_value(&bytes[at..end], 4, |digit| (digit as char).to_digit(16).unwrap_or(0))))
}

fn read_octal_text(bytes: &[u8], at: usize) -> Option<(usize, f64)> {
    let end = run_of(bytes, at, |digit| (b'0'..=b'7').contains(digit));
    (end > at).then(|| (end, power_of_two_value(&bytes[at..end], 3, |digit| u32::from(digit - b'0'))))
}

/// A float as `[+-]?(digits[.digits*] | .digits)([eE][+-]?digits)?`, or `[+-]?inf` in any case.
fn read_fract_exp_text(bytes: &[u8], at: usize) -> Option<(usize, f64)> {
    let after_sign = optional_sign(bytes, at);
    let integer_end = run_of(bytes, after_sign, u8::is_ascii_digit);
    let mantissa_end = if integer_end > after_sign {
        if bytes.get(integer_end) == Some(&b'.') { run_of(bytes, integer_end + 1, u8::is_ascii_digit) } else { integer_end }
    } else if bytes.get(after_sign) == Some(&b'.') && run_of(bytes, after_sign + 1, u8::is_ascii_digit) > after_sign + 1 {
        run_of(bytes, after_sign + 1, u8::is_ascii_digit)
    } else {
        return read_infinity(bytes, at, after_sign);
    };
    let end = exponent_end(bytes, mantissa_end);
    Some((end, decimal_value(bytes, at, end)))
}

/// Past `[eE][+-]?digits` at `at`, or `at` when there is no whole exponent there.
fn exponent_end(bytes: &[u8], at: usize) -> usize {
    if !matches!(bytes.get(at), Some(b'e' | b'E')) {
        return at;
    }
    let digits = optional_sign(bytes, at + 1);
    let end = run_of(bytes, digits, u8::is_ascii_digit);
    if end > digits { end } else { at }
}

fn read_infinity(bytes: &[u8], at: usize, after_sign: usize) -> Option<(usize, f64)> {
    let word = bytes.get(after_sign..after_sign + 3)?;
    word.eq_ignore_ascii_case(b"inf").then(|| (after_sign + 3, if bytes[at] == b'-' { f64::NEG_INFINITY } else { f64::INFINITY }))
}

/// Decimal String To Number: the value as a float (the compiler converts it to the output's type), or NaN for none.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn read_decimal(offset_past_cell: u32, string: u32, offset: i32) -> f64 {
    unsafe { read_number(offset_past_cell, string, offset, read_decimal_text) }
}

/// Hexadecimal String To Number.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn read_hexadecimal(offset_past_cell: u32, string: u32, offset: i32) -> f64 {
    unsafe { read_number(offset_past_cell, string, offset, read_hexadecimal_text) }
}

/// Octal String To Number.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn read_octal(offset_past_cell: u32, string: u32, offset: i32) -> f64 {
    unsafe { read_number(offset_past_cell, string, offset, read_octal_text) }
}

/// Fract/Exp String To Number (the point is always '.'; the system's separator is unverified).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn read_fract_exp(offset_past_cell: u32, string: u32, offset: i32) -> f64 {
    unsafe { read_number(offset_past_cell, string, offset, read_fract_exp_text) }
}

// ——— Into an integer, exactly (measured, labview-captures/reports/2026-12-04-read-integers.md) ———

/// An integer type: its width in bits and whether it is signed.
#[derive(Clone, Copy)]
struct IntegerType {
    bits: u32,
    signed: bool,
}

impl IntegerType {
    fn lowest(self) -> i128 {
        if self.signed { -(1i128 << (self.bits - 1)) } else { 0 }
    }

    fn highest(self) -> i128 {
        if self.signed { (1i128 << (self.bits - 1)) - 1 } else { (1i128 << self.bits) - 1 }
    }

    /// The low `bits` of `pattern` read as this type: a signed one sign-extends.
    fn reinterpreted(self, pattern: u128) -> i128 {
        let low = pattern & ((1u128 << self.bits) - 1);
        if self.signed && low >> (self.bits - 1) == 1 { low as i128 - (1i128 << self.bits) } else { low as i128 }
    }
}

/// The digits of `radix` at `at`: their value (saturated far past any 64-bit value) and where they end.
fn digits_value(bytes: &[u8], at: usize, radix: u32) -> (u128, usize) {
    let end = at + bytes[at..].iter().take_while(|byte| (**byte as char).is_digit(radix)).count();
    let value = bytes[at..end].iter().fold(0u128, |value, &digit| {
        value.saturating_mul(u128::from(radix)).saturating_add(u128::from((digit as char).to_digit(radix).unwrap_or(0)))
    });
    (value, end)
}

/// A decimal integer: saturated in the type's range; an unsigned type takes no minus sign (measured: "-1" into a U64 is
/// no number); a plus sign is taken (unverified).
fn decimal_integer(bytes: &[u8], at: usize, integer: IntegerType) -> Option<(usize, i128)> {
    let negative = bytes.get(at) == Some(&b'-');
    if negative && !integer.signed {
        return None;
    }
    let digits_start = optional_sign(bytes, at);
    let (magnitude, end) = digits_value(bytes, digits_start, 10);
    let value = if negative { -(magnitude.min(u128::from(u64::MAX)) as i128) } else { magnitude.min(u128::from(u64::MAX)) as i128 };
    (end > digits_start).then(|| (end, value.clamp(integer.lowest(), integer.highest())))
}

/// Hexadecimal or octal digits as a bit pattern: what fits the type's width is read as the type (FFFFFFFF into an
/// I32 is −1), more saturates to the type's largest value; a minus sign negates modulo 2^width (measured into U64;
/// into a signed type, and past the width with a sign, unverified).
fn bit_pattern_integer(bytes: &[u8], at: usize, radix: u32, integer: IntegerType) -> Option<(usize, i128)> {
    let negative = bytes.get(at) == Some(&b'-');
    let digits_start = at + usize::from(negative);
    let (magnitude, end) = digits_value(bytes, digits_start, radix);
    if end == digits_start {
        return None;
    }
    if magnitude >> integer.bits != 0 {
        return Some((end, integer.highest()));
    }
    let pattern = if negative { (1u128 << integer.bits).wrapping_sub(magnitude) } else { magnitude };
    Some((end, integer.reinterpreted(pattern)))
}

/// Decimal (radix 10), Hexadecimal (16) or Octal (8) String To Number into an integer of `bits` bits, `signed` or not:
/// gives its bits as an I64 (a U64's as they are), writes the offset past it into `offset_past_cell` and 1 into
/// `found_cell` when there was a number (0, the offset kept, when not: then the output is default).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn read_integer(offset_past_cell: u32, found_cell: u32, string: u32, offset: i32, radix: i32, bits: i32, signed: i32) -> i64 {
    let bytes = unsafe { block_bytes(string) };
    let integer = IntegerType { bits: bits as u32, signed: signed != 0 };
    let start = offset.max(0) as usize;
    let found = (start <= bytes.len()).then(|| skip_whitespace(bytes, start)).and_then(|at| match radix {
        10 => decimal_integer(bytes, at, integer),
        _ => bit_pattern_integer(bytes, at, radix as u32, integer),
    });
    let (past, value) = found.unwrap_or((start, 0));
    unsafe {
        *(offset_past_cell as usize as *mut i32) = past as i32;
        *(found_cell as usize as *mut i32) = i32::from(found.is_some());
    }
    value as i64
}
