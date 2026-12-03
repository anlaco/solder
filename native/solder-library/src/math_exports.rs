//! The Expression Node's mathematical functions and x ** y (the former `math` imports, core/compiler/host-imports.mjs),
//! computed inside the module (DT-120) and correctly rounded: the nearest double to the exact result (DT-123). The
//! transcendental ones are CORE-MATH's (core-math/); the rest follow from them or from the bits of the double. Each
//! export is named as the import it replaces.

unsafe extern "C" {
    fn cr_acos(x: f64) -> f64;
    fn cr_acosh(x: f64) -> f64;
    fn cr_asin(x: f64) -> f64;
    fn cr_asinh(x: f64) -> f64;
    fn cr_atan(x: f64) -> f64;
    fn cr_atanh(x: f64) -> f64;
    fn cr_cos(x: f64) -> f64;
    fn cr_cosh(x: f64) -> f64;
    fn cr_exp(x: f64) -> f64;
    fn cr_expm1(x: f64) -> f64;
    fn cr_log(x: f64) -> f64;
    fn cr_log1p(x: f64) -> f64;
    fn cr_log10(x: f64) -> f64;
    fn cr_log2(x: f64) -> f64;
    fn cr_sin(x: f64) -> f64;
    fn cr_sinh(x: f64) -> f64;
    fn cr_tan(x: f64) -> f64;
    fn cr_tanh(x: f64) -> f64;
    fn cr_pow(x: f64, y: f64) -> f64;
}

/// Exports `$export(x)` as CORE-MATH's `$core_math(x)`.
macro_rules! correctly_rounded {
    ($($export:ident => $core_math:ident),* $(,)?) => {
        $(
            #[unsafe(no_mangle)]
            pub extern "C" fn $export(x: f64) -> f64 {
                unsafe { $core_math(x) }
            }
        )*
    };
}

// The Expression Node's names (expression-parser.mjs): ln is the natural logarithm, log the decimal one, lnp1 ln(1 + x).
correctly_rounded! {
    fn_acos => cr_acos, fn_acosh => cr_acosh, fn_asin => cr_asin, fn_asinh => cr_asinh, fn_atan => cr_atan,
    fn_atanh => cr_atanh, fn_cos => cr_cos, fn_cosh => cr_cosh, fn_exp => cr_exp, fn_expm1 => cr_expm1, fn_ln => cr_log,
    fn_lnp1 => cr_log1p, fn_log => cr_log10, fn_log2 => cr_log2, fn_sin => cr_sin, fn_sinh => cr_sinh, fn_tan => cr_tan,
    fn_tanh => cr_tanh,
}

/// x ** y, and Power Of 2 for a float (integer-arithmetic.mjs). LabVIEW gives NaN where C's pow gives 1 (measured,
/// labview-captures/reports/2026-12-03-pow-edges.md): for a NaN in either, NaN ** 0 included, and for (±1) ** ±Inf.
#[unsafe(no_mangle)]
pub extern "C" fn fn_pow(x: f64, y: f64) -> f64 {
    if x.is_nan() || y.is_nan() || (x.abs() == 1.0 && y.is_infinite()) {
        return f64::NAN;
    }
    unsafe { cr_pow(x, y) }
}

/// cot, csc and sec are the reciprocals of tan, sin and cos (the Expression Node's help defines them so); each is
/// rounded twice, so not always the nearest double to the exact reciprocal (unverified against LabVIEW).
#[unsafe(no_mangle)]
pub extern "C" fn fn_cot(x: f64) -> f64 {
    1.0 / fn_tan(x)
}

#[unsafe(no_mangle)]
pub extern "C" fn fn_csc(x: f64) -> f64 {
    1.0 / fn_sin(x)
}

#[unsafe(no_mangle)]
pub extern "C" fn fn_sec(x: f64) -> f64 {
    1.0 / fn_cos(x)
}

/// sinc(x) = sin(x)/x, and 1 at 0 (measured in LabVIEW, expression-parser.mjs).
#[unsafe(no_mangle)]
pub extern "C" fn fn_sinc(x: f64) -> f64 {
    if x == 0.0 { 1.0 } else { fn_sin(x) / x }
}

/// mod and rem both truncate, as `%` does (measured in LabVIEW, expression-parser.mjs): x − y·trunc(x/y), exact.
#[unsafe(no_mangle)]
pub extern "C" fn fn_mod(x: f64, y: f64) -> f64 {
    libm::fmod(x, y)
}

#[unsafe(no_mangle)]
pub extern "C" fn fn_rem(x: f64, y: f64) -> f64 {
    libm::fmod(x, y)
}

/// The sign of x: −1, 0 or 1; a zero keeps its sign and NaN stays NaN, as JavaScript's Math.sign did.
#[unsafe(no_mangle)]
pub extern "C" fn fn_sign(x: f64) -> f64 {
    if x > 0.0 {
        1.0
    } else if x < 0.0 {
        -1.0
    } else {
        x
    }
}

/// x = mantissa · 2^exponent with 1 ≤ |mantissa| < 2 (measured in LabVIEW: −2.5 gives −1.25 and 1); 0, ±Inf and NaN
/// give (x, 0).
fn split_base_2(x: f64) -> (f64, i32) {
    if x == 0.0 || !x.is_finite() {
        return (x, 0);
    }
    let (half_mantissa, exponent) = libm::frexp(x);
    (half_mantissa * 2.0, exponent - 1)
}

#[unsafe(no_mangle)]
pub extern "C" fn fn_getexp(x: f64) -> f64 {
    split_base_2(x).1 as f64
}

#[unsafe(no_mangle)]
pub extern "C" fn fn_getman(x: f64) -> f64 {
    split_base_2(x).0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_mantissa_and_exponent_hold_at_the_ends_of_the_doubles() {
        assert_eq!(split_base_2(-2.5), (-1.25, 1));
        assert_eq!(split_base_2(f64::MAX), (f64::MAX / 2f64.powi(1023), 1023));
        assert_eq!(split_base_2(f64::from_bits(1)), (1.0, -1074));
        assert_eq!(split_base_2(f64::NEG_INFINITY).1, 0);
    }

    #[test]
    fn core_math_is_within_one_ulp_of_the_host_libm() {
        for x in [0.5, 1.0, 2.0, 10.0, 1e-300, 1e10, -3.75] {
            let close = |ours: f64, host: f64| (ours.to_bits() as i64 - host.to_bits() as i64).abs() <= 1;
            assert!(close(fn_sin(x), x.sin()), "sin {x}");
            assert!(close(fn_exp(x.min(700.0)), x.min(700.0).exp()), "exp {x}");
            assert!(close(fn_ln(x.abs()), x.abs().ln()), "ln {x}");
            assert!(close(fn_pow(x.abs(), 0.37), x.abs().powf(0.37)), "pow {x}");
        }
    }
}
