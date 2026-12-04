//! A double's exact decimal digits and their rounding to a decimal place, ties to even, as C's printf rounds and as
//! LabVIEW was measured to (core/runtime/number-text.mjs, labview-captures/string/, labview-captures/format-scan/):
//! the fractional, exponential and engineering notations of Number To … String and Format Into String.

use alloc::vec::Vec;

/// A nonnegative integer in base 10^9, least significant limb first: enough for a double's exact value.
struct Big(Vec<u32>);

const LIMB: u64 = 1_000_000_000;
const LIMB_DIGITS: usize = 9;
/// The largest powers of 2 and 5 that fit a multiplier below 2^32.
const TWO_TO_31: u32 = 1 << 31;
const FIVE_TO_13: u32 = 1_220_703_125;

impl Big {
    fn from_u64(value: u64) -> Big {
        let mut big = Big(Vec::new());
        let mut rest = value;
        while rest > 0 {
            big.0.push((rest % LIMB) as u32);
            rest /= LIMB;
        }
        big
    }

    fn multiply(&mut self, factor: u32) {
        let mut carry = 0u64;
        for limb in self.0.iter_mut() {
            let product = u64::from(*limb) * u64::from(factor) + carry;
            *limb = (product % LIMB) as u32;
            carry = product / LIMB;
        }
        while carry > 0 {
            self.0.push((carry % LIMB) as u32);
            carry /= LIMB;
        }
    }

    /// Multiplies by base^count, `chunk` being base^chunk_count, the largest power that fits.
    fn multiply_by_power(&mut self, base: u32, count: u32, chunk: u32, chunk_count: u32) {
        for _ in 0..count / chunk_count {
            self.multiply(chunk);
        }
        self.multiply(base.pow(count % chunk_count));
    }

    fn decimal_digits(&self) -> Vec<u8> {
        let mut digits = Vec::new();
        for (index, limb) in self.0.iter().rev().enumerate() {
            let limb_digits = decimal(u64::from(*limb));
            if index > 0 {
                digits.extend(core::iter::repeat_n(b'0', LIMB_DIGITS - limb_digits.len()));
            }
            digits.extend(limb_digits);
        }
        digits
    }
}

/// `value` in base `radix` (2 to 16), upper-case letters.
pub fn in_radix(value: u64, radix: u64) -> Vec<u8> {
    const DIGITS: &[u8; 16] = b"0123456789ABCDEF";
    let mut digits = Vec::new();
    let mut rest = value;
    loop {
        digits.push(DIGITS[(rest % radix) as usize]);
        rest /= radix;
        if rest == 0 {
            break;
        }
    }
    digits.reverse();
    digits
}

pub fn decimal(value: u64) -> Vec<u8> {
    in_radix(value, 10)
}

/// A signed integer in decimal.
pub fn signed_decimal(value: i64) -> Vec<u8> {
    let mut text = if value < 0 { alloc::vec![b'-'] } else { Vec::new() };
    text.extend(decimal(value.unsigned_abs()));
    text
}

/// |x| as its significant digits (ASCII, no leading or trailing zero, at least one digit) and the exponent of the
/// first one: |x| = d₀.d₁d₂… · 10^exponent. Zero is "0" with exponent 0. `x` is finite. As `decimalExacto` of
/// number-text.mjs: |x| = m · 2^e = m · 5^−e / 10^−e when e < 0.
pub fn exact_digits(x: f64) -> (Vec<u8>, i32) {
    const MANTISSA_BITS: u32 = 52;
    const EXPONENT_BIAS: i32 = 1075;
    if x == 0.0 {
        return (alloc::vec![b'0'], 0);
    }
    let bits = x.abs().to_bits();
    let biased = (bits >> MANTISSA_BITS) as i32;
    let fraction = bits & ((1u64 << MANTISSA_BITS) - 1);
    let mantissa = if biased == 0 { fraction } else { fraction | (1u64 << MANTISSA_BITS) };
    let binary_exponent = biased.max(1) - EXPONENT_BIAS;
    let mut value = Big::from_u64(mantissa);
    let decimal_places = if binary_exponent >= 0 {
        value.multiply_by_power(2, binary_exponent as u32, TWO_TO_31, 31);
        0
    } else {
        value.multiply_by_power(5, binary_exponent.unsigned_abs(), FIVE_TO_13, 13);
        binary_exponent.unsigned_abs() as i32
    };
    let mut digits = value.decimal_digits();
    let exponent = digits.len() as i32 - 1 - decimal_places;
    while digits.len() > 1 && digits.last() == Some(&b'0') {
        digits.pop();
    }
    (digits, exponent)
}

/// round(|x| · 10^places) as decimal digits, ties to even, for |x| given by `digits` and `exponent` (`exact_digits`).
pub fn rounded_scaled(digits: &[u8], exponent: i32, places: i32) -> Vec<u8> {
    // How many of the digits are worth at least 10^-places.
    let kept = exponent as i64 + 1 + places as i64;
    if kept < 0 {
        return alloc::vec![b'0'];
    }
    let kept = kept as usize;
    let digit_at = |index: usize| digits.get(index).copied().unwrap_or(b'0');
    let mut whole: Vec<u8> = (0..kept).map(digit_at).collect();
    let next = digit_at(kept);
    let rest_is_zero = digits.iter().skip(kept + 1).all(|&digit| digit == b'0');
    let last_is_odd = whole.last().is_some_and(|&digit| (digit - b'0') % 2 == 1);
    let rounds_up = next > b'5' || (next == b'5' && (!rest_is_zero || last_is_odd));
    if rounds_up {
        increment(&mut whole);
    }
    strip_leading_zeros(whole)
}

fn increment(number: &mut Vec<u8>) {
    for digit in number.iter_mut().rev() {
        if *digit == b'9' {
            *digit = b'0';
        } else {
            *digit += 1;
            return;
        }
    }
    number.insert(0, b'1');
}

fn strip_leading_zeros(mut number: Vec<u8>) -> Vec<u8> {
    let first = number.iter().position(|&digit| digit != b'0').unwrap_or(number.len().saturating_sub(1));
    number.drain(..first);
    if number.is_empty() {
        number.push(b'0');
    }
    number
}

/// The integer `scaled` read with `places` decimals: "1234" with 2 is "12.34", "5" with 2 is "0.05" (`unir`).
pub fn with_point(scaled: &[u8], places: usize) -> Vec<u8> {
    let mut padded = alloc::vec![b'0'; (places + 1).saturating_sub(scaled.len())];
    padded.extend_from_slice(scaled);
    if places > 0 {
        padded.insert(padded.len() - places, b'.');
    }
    padded
}

/// Is `x` written with a minus sign? Negative zero too (measured: −0 shows "-0").
pub fn is_negative(x: f64) -> bool {
    x.is_sign_negative()
}

/// The fractional notation with `places` decimals, sign included.
pub fn fractional(x: f64, places: usize) -> Vec<u8> {
    let (digits, exponent) = exact_digits(x);
    let mut text = if is_negative(x) { alloc::vec![b'-'] } else { Vec::new() };
    text.extend(with_point(&rounded_scaled(&digits, exponent, places as i32), places));
    text
}

/// The exponential notation, d.ddd E±n with no padding in the exponent; in engineering notation the exponent is a
/// multiple of 3 and the mantissa has one to three integer digits.
pub fn scientific(x: f64, places: usize, engineering: bool) -> Vec<u8> {
    let mut text = if is_negative(x) { alloc::vec![b'-'] } else { Vec::new() };
    if x == 0.0 {
        text.extend(with_point(b"0", places));
        text.extend_from_slice(b"E+0");
        return text;
    }
    let (digits, true_exponent) = exact_digits(x);
    // The exponent of the mantissa's first digit: the value's own, or one more when rounding carried into a new digit.
    let mut exponent = true_exponent;
    loop {
        let shown_exponent = if engineering { exponent.div_euclid(3) * 3 } else { exponent };
        let integer_digits = (exponent - shown_exponent + 1) as usize;
        let scaled = rounded_scaled(&digits, true_exponent, places as i32 - shown_exponent);
        if scaled.len() > integer_digits + places {
            exponent += 1;
            continue;
        }
        text.extend(with_point(&scaled, places));
        text.extend_from_slice(if shown_exponent < 0 { b"E-" } else { b"E+" });
        text.extend(decimal(u64::from(shown_exponent.unsigned_abs())));
        return text;
    }
}

/// Digits of a power-of-two radix (2, 8, 16) as a double correctly rounded, ties to even, as JavaScript's parseInt
/// and the Number of a BigInt give it.
pub fn power_of_two_value(digits: &[u8], radix: u32) -> f64 {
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

    fn text(bytes: Vec<u8>) -> alloc::string::String {
        alloc::string::String::from_utf8(bytes).unwrap()
    }

    #[test]
    fn notations_round_ties_to_even_on_the_exact_value() {
        assert_eq!(text(fractional(0.125, 2)), "0.12");
        assert_eq!(text(fractional(0.375, 2)), "0.38");
        assert_eq!(text(fractional(-0.001, 2)), "-0.00");
        assert_eq!(text(fractional(2.5, 0)), "2");
        assert_eq!(text(fractional(1e22, 0)), "10000000000000000000000");
        assert_eq!(text(scientific(9.96, 1, false)), "1.0E+1");
        assert_eq!(text(scientific(999.96, 1, true)), "1.0E+3");
        assert_eq!(text(scientific(12345.0, 2, true)), "12.34E+3", "an exact tie goes to the even digit");
        assert_eq!(text(scientific(0.0, 3, false)), "0.000E+0");
        assert_eq!(text(scientific(1.5e-7, 1, true)), "150.0E-9");
        assert_eq!(text(fractional(5e-324, 0)), "0");
        assert_eq!(text(scientific(f64::MAX, 3, false)), "1.798E+308");
        assert_eq!(text(signed_decimal(i64::MIN)), "-9223372036854775808");
        assert_eq!(text(in_radix(255, 8)), "377");
    }
}
