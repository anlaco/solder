//! Mathematics ▸ Elementary & Special Functions: its nine palettes of special functions (DT-153). The values are xsf's (../xsf/), but Kummer's,
//! Tricomi's and the discrete ones (special/); here is where each function has a value and what it gives where it has none, as LabVIEW 2026 Q3
//! gives it (measured on 13 000 arguments, test/fixtures/special-functions/).

use crate::special::confluent::{self, is_whole, kummer, tricomi};
use crate::special::discrete;

unsafe extern "C" {
    fn xsf_bessel_j(order: f64, x: f64) -> f64;
    fn xsf_bessel_y(order: f64, x: f64) -> f64;
    fn xsf_bessel_i(order: f64, x: f64) -> f64;
    fn xsf_bessel_k(order: f64, x: f64) -> f64;
    fn xsf_spherical_j(order: i32, x: f64) -> f64;
    fn xsf_spherical_y(order: i32, x: f64) -> f64;
    fn xsf_struve_h(order: f64, x: f64) -> f64;
    fn xsf_exponential_integral(order: i32, x: f64) -> f64;
    fn xsf_gamma(x: f64) -> f64;
    fn xsf_log_gamma(x: f64) -> f64;
    fn xsf_stirling(x: f64) -> f64;
    fn xsf_digamma(x: f64) -> f64;
    fn xsf_dilogarithm(x: f64) -> f64;
    fn xsf_erf(x: f64) -> f64;
    fn xsf_erfc(x: f64) -> f64;
    fn xsf_scaled_erfc(x: f64) -> f64;
    fn xsf_inverse_erf(x: f64) -> f64;
    fn xsf_inverse_erfc(x: f64) -> f64;
    fn xsf_dawson(x: f64) -> f64;
    fn xsf_gamma_lower(a: f64, x: f64) -> f64;
    fn xsf_gamma_upper(a: f64, x: f64) -> f64;
    fn xsf_beta(a: f64, b: f64) -> f64;
    fn xsf_incomplete_beta(a: f64, b: f64, x: f64) -> f64;
    fn xsf_gauss(a: f64, b: f64, c: f64, x: f64) -> f64;
    fn xsf_elliptic_k(m: f64) -> f64;
    fn xsf_elliptic_e(m: f64) -> f64;
    fn xsf_elliptic_f(amplitude: f64, m: f64) -> f64;
    fn xsf_elliptic_e_incomplete(amplitude: f64, m: f64) -> f64;
    fn xsf_airy(x: f64, ai: &mut f64, bi: &mut f64);
    fn xsf_sine_cosine_integrals(x: f64, sine: &mut f64, cosine: &mut f64);
    fn xsf_hyperbolic_integrals(x: f64, sine: &mut f64, cosine: &mut f64);
    fn xsf_fresnel(x: f64, sine: &mut f64, cosine: &mut f64);
    fn xsf_jacobi(x: f64, m: f64, sn: &mut f64, cn: &mut f64, dn: &mut f64, phi: &mut f64);
}

pub fn gamma(x: f64) -> f64 {
    unsafe { xsf_gamma(x) }
}

pub fn log_gamma(x: f64) -> f64 {
    unsafe { xsf_log_gamma(x) }
}

fn only_if(has_value: bool, value: impl FnOnce() -> f64) -> f64 {
    if has_value { value() } else { f64::NAN }
}

/// Exports `$export(arguments)` as `$value` where `$domain` holds, and NaN elsewhere, a NaN among the arguments included.
macro_rules! special_functions {
    ($($(#[$note:meta])* $export:ident($($argument:ident: $kind:ty),*) where $domain:expr => $value:expr;)*) => {
        $(
            $(#[$note])*
            // Some values are Solder's own functions, safe to call.
            #[allow(unused_unsafe)]
            #[unsafe(no_mangle)]
            pub extern "C" fn $export($($argument: $kind),*) -> f64 {
                only_if($domain, || unsafe { $value })
            }
        )*
    };
}

/// Orders that are whole have a value at a negative argument; the others would be complex there.
fn is_real_at(order: f64, x: f64) -> bool {
    x >= 0.0 || (x < 0.0 && is_whole(order))
}

/// A finite number that is not one of Γ's poles.
fn has_gamma(x: f64) -> bool {
    x.is_finite() && (x > 0.0 || !is_whole(x))
}

/// An infinite `a`, which is the input's value when nothing is wired, always has a value: the whole integral.
fn is_incomplete_gamma(x: f64, a: f64) -> bool {
    a == f64::INFINITY || (x > 0.0 && a >= 0.0)
}

/// Near ±1 the digits are in the distance to it, which the subtraction gives exactly.
fn inverse_erf(x: f64) -> f64 {
    if x.abs() > 0.5 { libm::copysign(unsafe { xsf_inverse_erfc(1.0 - x.abs()) }, x) } else { unsafe { xsf_inverse_erf(x) } }
}

/// Where x or y is 0, its limit: LabVIEW gives infinities there.
fn incomplete_beta(x: f64, y: f64, a: f64) -> f64 {
    if a == 0.0 || a == 1.0 {
        return a;
    }
    match (x == 0.0, y == 0.0) {
        (true, true) => f64::NAN,
        (true, false) => 1.0,
        (false, true) => 0.0,
        (false, false) => unsafe { xsf_incomplete_beta(x, y, a) },
    }
}

/// With c a whole number under 1 the series divides by 0, but where a or b ends it first.
fn gauss(x: f64, a: f64, b: f64, c: f64) -> f64 {
    let ends_first = |y: f64| y <= 0.0 && is_whole(y) && y > c;
    let is_pole = c <= 0.0 && is_whole(c) && !ends_first(a) && !ends_first(b) && a != c && b != c;
    if is_pole { f64::INFINITY } else { unsafe { xsf_gauss(a, b, c, x) } }
}

fn parabolic_cylinder(order: f64, x: f64) -> f64 {
    if x == f64::INFINITY {
        return 0.0;
    }
    if x == f64::NEG_INFINITY {
        return if order >= 0.0 && is_whole(order) { 0.0 } else { libm::copysign(f64::INFINITY, gamma(-order)) };
    }
    confluent::parabolic_cylinder(order, x)
}

/// (−1)^order
fn alternating(order: i32) -> f64 {
    if order % 2 == 0 { 1.0 } else { -1.0 }
}

special_functions! {
    special_bessel_j(x: f64, order: f64) where x.is_finite() && is_real_at(order, x) => xsf_bessel_j(order, x);
    special_bessel_y(x: f64, order: f64) where x > 0.0 && x.is_finite() => xsf_bessel_y(order, x);
    special_bessel_i(x: f64, order: f64) where x > f64::NEG_INFINITY && is_real_at(order, x) && !order.is_nan() => if x == f64::INFINITY { x } else { xsf_bessel_i(order, x) };
    special_bessel_k(x: f64, order: i32) where x >= 0.0 => xsf_bessel_k(f64::from(order), x);
    special_spherical_j(x: f64, order: i32) where x >= 0.0 => spherical_j(order, x);
    special_spherical_y(x: f64, order: i32) where x >= 0.0 => spherical_y(order, x);
    special_struve(x: f64, order: f64) where x.is_finite() && is_real_at(order, x) && (x != 0.0 || order >= 0.0) => xsf_struve_h(order, x);
    special_parabolic_cylinder(x: f64, order: f64) where !order.is_nan() && !x.is_nan() => parabolic_cylinder(order, x);
    special_exponential_integral(x: f64, order: i32) where order >= 0 && x >= 0.0 && x.is_finite() => xsf_exponential_integral(order, x);
    /// A whole number under 1 is a pole.
    special_gamma(x: f64) where x > 0.0 || !is_whole(x) => xsf_gamma(x);
    special_log_gamma(x: f64) where x >= 0.0 => xsf_log_gamma(x);
    special_stirling(x: f64) where x >= 0.0 => if x == 0.0 { f64::INFINITY } else { xsf_stirling(x) };
    special_digamma(x: f64) where x > f64::NEG_INFINITY => if x <= 0.0 && is_whole(x) { f64::INFINITY } else { xsf_digamma(x) };
    special_dilogarithm(x: f64) where x >= 0.0 && x.is_finite() => xsf_dilogarithm(x);
    special_erf(x: f64) where true => xsf_erf(x);
    special_erfc(x: f64) where true => xsf_erfc(x);
    special_scaled_erfc(x: f64) where true => xsf_scaled_erfc(x);
    special_inverse_erf(x: f64) where x.abs() <= 1.0 => inverse_erf(x);
    special_inverse_erfc(x: f64) where (0.0..=2.0).contains(&x) => xsf_inverse_erfc(x);
    special_dawson(x: f64) where x.is_finite() => xsf_dawson(x);
    special_gamma_lower(x: f64, a: f64) where is_incomplete_gamma(x, a) => if a == f64::INFINITY { 1.0 } else if x == f64::INFINITY { x } else { xsf_gamma_lower(x, a) };
    special_gamma_upper(x: f64, a: f64) where is_incomplete_gamma(x, a) => if a == f64::INFINITY { 0.0 } else if x == f64::INFINITY { x } else { xsf_gamma_upper(x, a) };
    special_beta(x: f64, y: f64) where has_gamma(x) && has_gamma(y) && has_gamma(x + y) => xsf_beta(x, y);
    special_incomplete_beta(x: f64, y: f64, a: f64) where x >= 0.0 && y >= 0.0 && x.is_finite() && y.is_finite() && (0.0..=1.0).contains(&a) => incomplete_beta(x, y, a);
    special_gauss(x: f64, a: f64, b: f64, c: f64) where x.abs() <= 1.0 => gauss(x, a, b, c);
    special_kummer(x: f64, a: f64, b: f64) where true => kummer(a, b, x);
    special_tricomi(x: f64, a: f64, b: f64) where x >= 0.0 => tricomi(a, b, x);
    special_elliptic_k(m: f64) where (0.0..=1.0).contains(&m) => xsf_elliptic_k(m);
    special_elliptic_e(m: f64) where (0.0..=1.0).contains(&m) => xsf_elliptic_e(m);
    special_elliptic_f(m: f64, amplitude: f64) where (0.0..=1.0).contains(&m) && amplitude.is_finite() => libm::copysign(xsf_elliptic_f(amplitude, m), amplitude);
    special_elliptic_e_incomplete(m: f64, amplitude: f64) where (0.0..=1.0).contains(&m) && amplitude.is_finite() => xsf_elliptic_e_incomplete(amplitude, m);
    special_factorial(n: i32) where n >= 0 => xsf_gamma(f64::from(n) + 1.0);
    special_log_factorial(n: i32) where n >= 0 => xsf_log_gamma(f64::from(n) + 1.0);
    special_permutations(n: u32, k: u32) where k <= n => discrete::permutations(n, k);
    special_combinations(n: u32, k: u32) where k <= n => discrete::combinations(n, k);
    special_spike(x: f64) where true => f64::from(u8::from((0.0..1.0).contains(&x)));
    special_step(x: f64) where true => f64::from(u8::from(x >= 0.0));
}

/// j of a negative order is y's of the positive one it mirrors, and the other way round.
fn spherical_j(order: i32, x: f64) -> f64 {
    if x == 0.0 {
        return if order == 0 { 1.0 } else { 0.0 };
    }
    if order >= 0 { unsafe { xsf_spherical_j(order, x) } } else { alternating(order) * unsafe { xsf_spherical_y(-1 - order, x) } }
}

fn spherical_y(order: i32, x: f64) -> f64 {
    if x == 0.0 {
        return f64::NEG_INFINITY;
    }
    if order >= 0 { unsafe { xsf_spherical_y(order, x) } } else { -alternating(order) * unsafe { xsf_spherical_j(-1 - order, x) } }
}

/// Square Function: 1 in the first half of each period of 2 from 0 on, and 0 elsewhere.
#[unsafe(no_mangle)]
pub extern "C" fn special_square(x: f64) -> f64 {
    f64::from(u8::from(x >= 0.0 && x.is_finite() && libm::floor(x) % 2.0 == 0.0))
}

// ——— Several outputs: the doubles are written one after the other from `outputs` ———

/// Ai(x) and Bi(x).
///
/// # Safety
/// `outputs` has room for two doubles.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn special_airy(outputs: *mut [f64; 2], x: f64) {
    /// From here on Ai is under the least double and Bi over the largest one.
    const OUT_OF_RANGE: f64 = 110.0;
    let [ai, bi] = unsafe { &mut *outputs };
    if x >= OUT_OF_RANGE {
        [*ai, *bi] = [0.0, f64::INFINITY];
    } else if x == f64::NEG_INFINITY {
        [*ai, *bi] = [0.0, 0.0];
    } else {
        unsafe { xsf_airy(x, ai, bi) };
    }
}

/// C(x) and S(x), Fresnel's integrals, in the order of the node's outputs.
///
/// # Safety
/// `outputs` has room for two doubles.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn special_fresnel(outputs: *mut [f64; 2], x: f64) {
    let [cosine, sine] = unsafe { &mut *outputs };
    unsafe { xsf_fresnel(x, sine, cosine) };
}

/// cn, dn, sn and φ, in the order of the node's outputs. Out of 0 ≤ m ≤ 1 LabVIEW gives zeros and no φ.
///
/// # Safety
/// `outputs` has room for four doubles.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn special_jacobi(outputs: *mut [f64; 4], x: f64, m: f64) {
    let [cn, dn, sn, phi] = unsafe { &mut *outputs };
    if x.is_finite() && (0.0..=1.0).contains(&m) {
        unsafe { xsf_jacobi(x, m, sn, cn, dn, phi) };
    } else {
        [*cn, *dn, *sn, *phi] = [0.0, 0.0, 0.0, f64::NAN];
    }
}

fn first_of(integrals: unsafe extern "C" fn(f64, &mut f64, &mut f64), x: f64) -> f64 {
    let (mut sine, mut cosine) = (0.0, 0.0);
    unsafe { integrals(x, &mut sine, &mut cosine) };
    sine
}

fn second_of(integrals: unsafe extern "C" fn(f64, &mut f64, &mut f64), x: f64) -> f64 {
    let (mut sine, mut cosine) = (0.0, 0.0);
    unsafe { integrals(x, &mut sine, &mut cosine) };
    cosine
}

#[unsafe(no_mangle)]
pub extern "C" fn special_sine_integral(x: f64) -> f64 {
    first_of(xsf_sine_cosine_integrals, x)
}

/// Ci of a negative argument is Ci of its size, as LabVIEW gives it: the real part.
#[unsafe(no_mangle)]
pub extern "C" fn special_cosine_integral(x: f64) -> f64 {
    second_of(xsf_sine_cosine_integrals, x.abs())
}

#[unsafe(no_mangle)]
pub extern "C" fn special_hyperbolic_sine_integral(x: f64) -> f64 {
    first_of(xsf_hyperbolic_integrals, x)
}

#[unsafe(no_mangle)]
pub extern "C" fn special_hyperbolic_cosine_integral(x: f64) -> f64 {
    second_of(xsf_hyperbolic_integrals, x.abs())
}

// ——— Whole numbers ———

/// The least I32 is its own divisor, 2³¹, which an I32 does not hold: it wraps, as LabVIEW's does.
#[unsafe(no_mangle)]
pub extern "C" fn special_gcd(x: i32, y: i32) -> i32 {
    discrete::greatest_common_divisor(x, y) as i32
}

#[unsafe(no_mangle)]
pub extern "C" fn special_lcm(x: i32, y: i32) -> i64 {
    discrete::least_common_multiple(x, y)
}

/// A negative number is as prime as its size (measured).
#[unsafe(no_mangle)]
pub extern "C" fn special_is_prime(n: i64) -> i32 {
    i32::from(discrete::is_prime(n.unsigned_abs()))
}

/// The error of Binomial Coefficient with more taken than there are (measured).
const ERROR_MORE_TAKEN: i32 = -23045;

#[unsafe(no_mangle)]
pub extern "C" fn special_combinations_error(n: u32, k: u32) -> i32 {
    if k > n { ERROR_MORE_TAKEN } else { 0 }
}

/// Writes the prime factors of the size of `n` as a 1D array of I64 into `cell`.
///
/// # Safety
/// `cell` is a cell of the Run's memory holding a 1D array of I64, or empty.
#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub unsafe extern "C" fn special_prime_factors(cell: u32, n: i64) {
    let factors = discrete::prime_factors(n.unsigned_abs());
    let elements = unsafe { crate::memory::new_array(cell, &[factors.len()], size_of::<u64>() as u32, false) } as *mut u64;
    for (index, factor) in factors.into_iter().enumerate() {
        unsafe { elements.add(index).write_unaligned(factor) };
    }
}

/// The error of Continued Fraction with an empty array or two of different sizes (measured).
#[cfg(target_arch = "wasm32")]
const ERROR_SIZES: i32 = -23033;

/// Writes the continued fraction of the arrays of DBL `a` and `b` into `result` and gives the node's error.
///
/// # Safety
/// `a` and `b` are cells of the Run's memory holding 1D arrays of DBL, or empty; `result` has room for a double.
#[cfg(target_arch = "wasm32")]
#[unsafe(no_mangle)]
pub unsafe extern "C" fn special_continued_fraction(result: *mut f64, a: u32, b: u32) -> i32 {
    let elements = |cell: u32| {
        let (start, sizes) = unsafe { crate::memory::array_elements(cell, 1) };
        (0..sizes[0]).map(|index| unsafe { (start as *const f64).add(index).read_unaligned() }).collect::<alloc::vec::Vec<f64>>()
    };
    let (numerators, denominators) = (elements(a), elements(b));
    let is_wrong = numerators.is_empty() || numerators.len() != denominators.len();
    unsafe { *result = if is_wrong { f64::NAN } else { discrete::continued_fraction(&numerators, &denominators) } };
    if is_wrong { ERROR_SIZES } else { 0 }
}
