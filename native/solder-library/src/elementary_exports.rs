//! Mathematics ▸ Elementary & Special Functions (DT-151): what its trigonometric, exponential and hyperbolic functions need beyond the
//! Expression Node's (math_exports.rs). Each is a correctly rounded function of CORE-MATH with one more operation or two, as the
//! reciprocals are; where a function has no value, what LabVIEW 2026 Q3 gives there (measured,
//! labview-captures/reports/2026-12-24-elementary-math.md §3).

use crate::math_exports::{
    fn_acos, fn_acosh, fn_asin, fn_asinh, fn_atan, fn_atanh, fn_cosh, fn_log, fn_pow, fn_sinh, fn_tanh,
};

unsafe extern "C" {
    fn cr_atan2(y: f64, x: f64) -> f64;
}

/// Exports `$export(x)` as `$function(1 / x)`: the inverse of a reciprocal function.
macro_rules! of_the_reciprocal {
    ($($export:ident => $function:ident),* $(,)?) => {
        $(
            #[unsafe(no_mangle)]
            pub extern "C" fn $export(x: f64) -> f64 {
                $function(1.0 / x)
            }
        )*
    };
}

of_the_reciprocal! { fn_asec => fn_acos, fn_acsc => fn_asin, fn_acot => fn_atan, fn_asech => fn_acosh, fn_acoth => fn_atanh }

/// NaN at 0, where LabVIEW gives no infinity, though its cosecant and cotangent do (measured).
fn unless_zero(x: f64, value: f64) -> f64 {
    if x == 0.0 { f64::NAN } else { value }
}

#[unsafe(no_mangle)]
pub extern "C" fn fn_acsch(x: f64) -> f64 {
    unless_zero(x, fn_asinh(1.0 / x))
}

#[unsafe(no_mangle)]
pub extern "C" fn fn_sech(x: f64) -> f64 {
    1.0 / fn_cosh(x)
}

#[unsafe(no_mangle)]
pub extern "C" fn fn_csch(x: f64) -> f64 {
    unless_zero(x, 1.0 / fn_sinh(x))
}

#[unsafe(no_mangle)]
pub extern "C" fn fn_coth(x: f64) -> f64 {
    unless_zero(x, 1.0 / fn_tanh(x))
}

#[unsafe(no_mangle)]
pub extern "C" fn fn_atan2(y: f64, x: f64) -> f64 {
    unsafe { cr_atan2(y, x) }
}

/// Power Of X: `**` but for an infinity to the power 0 and a negative number to an infinity, which have no value, and for −0, taken as 0 (measured).
#[unsafe(no_mangle)]
pub extern "C" fn fn_power_of_x(x: f64, y: f64) -> f64 {
    let has_no_value = (x.is_infinite() && y == 0.0) || (x < 0.0 && y.is_infinite());
    if has_no_value { f64::NAN } else { fn_pow(x + 0.0, y) }
}

/// 1.5·2^52: a small number added to it loses its fraction, a half to the even one, and taking it away leaves the whole number.
const ROUNDS_TO_WHOLE: f64 = 6_755_399_441_055_744.0;
const TWO_TO_1023: f64 = f64::from_bits(0x7fe0_0000_0000_0000);
/// 2^-969: the smallest normal number raised by the 53 bits of a DBL, so that only the last step rounds.
const TWO_TO_MINUS_969: f64 = f64::from_bits(0x0360_0000_0000_0000);

/// Scale By Power Of 2: x·2^n, n to the nearest integer, a half to the even one, rounded once whatever n is (measured).
#[unsafe(no_mangle)]
pub extern "C" fn fn_scale_by_power_of_2(x: f64, n: f64) -> f64 {
    if !n.is_finite() {
        return if n == f64::NEG_INFINITY { x * 0.0 } else { x * n };
    }
    // From here on every x is 0 or infinite, and what is left fits an i32.
    let mut left = (n.clamp(-2200.0, 2200.0) + ROUNDS_TO_WHOLE - ROUNDS_TO_WHOLE) as i32;
    let mut scaled = x;
    while left > 1023 {
        scaled *= TWO_TO_1023;
        left -= 1023;
    }
    while left < -1022 {
        scaled *= TWO_TO_MINUS_969;
        left += 969;
    }
    scaled * f64::from_bits(((1023 + left) as u64) << 52)
}

/// Y-th Root of X: x to the power 1/y, so a root of 0 is the power of an infinity (measured: 0 gives 0, and Inf gives Inf).
#[unsafe(no_mangle)]
pub extern "C" fn fn_root(x: f64, y: f64) -> f64 {
    fn_power_of_x(x, 1.0 / y)
}

#[unsafe(no_mangle)]
pub extern "C" fn fn_power_of_10(x: f64) -> f64 {
    fn_pow(10.0, x)
}

#[unsafe(no_mangle)]
pub extern "C" fn fn_power_of_2(x: f64) -> f64 {
    fn_pow(2.0, x)
}

/// Logarithm Base X, by the decimal logarithms: those of 10 are exact, so log base 10 of 1000 is 3 and not the double before it, as
/// natural ones give and LabVIEW does not (measured).
#[unsafe(no_mangle)]
pub extern "C" fn fn_logarithm_base_x(base: f64, y: f64) -> f64 {
    fn_log(y) / fn_log(base)
}

#[cfg(test)]
mod scale_tests {
    use super::{fn_power_of_x, fn_scale_by_power_of_2};

    /// LabVIEW 2026 Q3's, run on 2026-12-29 (measured on 2026-12-29).
    #[test]
    fn scaling_rounds_once_and_overflows_only_when_the_result_does() {
        let cases = [
            (1e-300, 1500.0, 3.507466211043404e151), (1e300, -1500.0, 2.851060964896706e-152), (5e-324, 1074.0, 1.0), (1.0, -1074.0, 5e-324), (3.0, -1075.0, 1e-323),
            (0.0, 1e300, 0.0), (1.0, 1e300, f64::INFINITY), (0.0, f64::NEG_INFINITY, 0.0), (1.0, 0.5, 1.0), (1.0, 1.5, 4.0), (1.0, 2.5, 4.0), (-3.7, -3.7, -0.23125),
        ];
        for (x, n, expected) in cases {
            assert_eq!(fn_scale_by_power_of_2(x, n), expected, "{x} by 2^{n}");
        }
        for (x, n) in [(1.0, f64::NAN), (0.0, f64::INFINITY), (f64::INFINITY, f64::NEG_INFINITY)] {
            assert!(fn_scale_by_power_of_2(x, n).is_nan(), "{x} by 2^{n}");
        }
    }

    #[test]
    fn a_negative_number_to_an_infinity_has_no_value() {
        for (x, y) in [(-3.7, f64::INFINITY), (-0.5, f64::INFINITY), (-3.7, f64::NEG_INFINITY), (f64::NEG_INFINITY, f64::INFINITY)] {
            assert!(fn_power_of_x(x, y).is_nan(), "{x} to {y}");
        }
        assert_eq!(fn_power_of_x(-0.0, f64::NEG_INFINITY), f64::INFINITY);
        assert_eq!(fn_power_of_x(-2.0, 1025.0), f64::NEG_INFINITY);
    }
}
