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

/// Power Of X: `**` but for an infinity to the power 0, which has no value, and for −0, taken as 0 (measured).
#[unsafe(no_mangle)]
pub extern "C" fn fn_power_of_x(x: f64, y: f64) -> f64 {
    if x.is_infinite() && y == 0.0 { f64::NAN } else { fn_pow(x + 0.0, y) }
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
