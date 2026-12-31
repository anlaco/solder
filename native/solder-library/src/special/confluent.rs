//! The confluent hypergeometric functions: Kummer's M and Tricomi's U. xsf's lose up to all their digits on ordinary arguments, so these
//! are Solder's own: M by its series, added in 32 digits, and U by its integral.

use core::f64::consts::{PI, SQRT_2};

use super::double_double::DoubleDouble;
use crate::math_exports::{fn_exp, fn_ln, fn_lnp1, fn_pow};
use crate::special_exports::{gamma, log_gamma};

const HALF_ULP: f64 = 1.2e-16;
/// A term this much smaller than its sum adds nothing to it in 32 digits.
const NEGLIGIBLE: f64 = 1e-33;
/// Beyond it, M's series is long and its largest term may not fit a double: its expansion for large arguments is exact by then.
const LARGE_ARGUMENT: f64 = 500.0;
const LONGEST_SERIES: u32 = 100_000;
const LONGEST_EXPANSION: u32 = 100;

pub fn is_whole(x: f64) -> bool {
    libm::floor(x) == x
}

fn ends_the_series(a: f64) -> bool {
    a <= 0.0 && is_whole(a)
}

/// A value times e^exponent: M reaches e^x where the function it is part of fits a double.
#[derive(Clone, Copy)]
struct Scaled {
    value: f64,
    exponent: f64,
}

impl Scaled {
    fn plain(value: f64) -> Self {
        Self { value, exponent: 0.0 }
    }

    /// The double, with e^`more` as another factor.
    fn times_exponential(self, more: f64) -> f64 {
        self.value * fn_exp(self.exponent + more)
    }
}

/// Kummer's function M(a, b, x), the sum of (a)ₙ xⁿ / ((b)ₙ n!).
pub fn kummer(a: f64, b: f64, x: f64) -> f64 {
    scaled_kummer(a, b, x).times_exponential(0.0)
}

fn scaled_kummer(a: f64, b: f64, x: f64) -> Scaled {
    if a.is_nan() || b.is_nan() || x.is_nan() {
        return Scaled::plain(f64::NAN);
    }
    if a == 0.0 || x == 0.0 {
        return Scaled::plain(1.0);
    }
    // With both the same negative whole number too, where it is a matter of definition (measured).
    if a == b {
        return Scaled { value: 1.0, exponent: x };
    }
    if ends_the_series(b) && !(ends_the_series(a) && a > b) {
        return Scaled::plain(f64::NAN);
    }
    if ends_the_series(a) {
        return series(a, b, x);
    }
    if x.abs() > LARGE_ARGUMENT + a * a + b * b {
        return for_large_argument(a, b, x);
    }
    // Kummer's transformation: with a positive argument the terms do not alternate.
    if x < 0.0 {
        let positive = series(b - a, b, -x);
        return Scaled { exponent: positive.exponent + x, ..positive };
    }
    series(a, b, x)
}

/// From here on the sum is multiplied by the scale under it, whose logarithm is kept: a product of 32 digits overflows before a double does.
const LARGE_SUM: f64 = 1e250;
const SUM_SCALE: f64 = 1e-250;
const SUM_SCALE_LOGARITHM: f64 = 250.0 * core::f64::consts::LN_10;

fn series(a: f64, b: f64, x: f64) -> Scaled {
    let (mut term, mut sum, mut exponent) = (DoubleDouble::from(1.0), DoubleDouble::from(1.0), 0.0);
    for n in 0..LONGEST_SERIES {
        let n = f64::from(n);
        term = term * DoubleDouble::sum_of(a, n) * x.into() / (DoubleDouble::sum_of(b, n) * (n + 1.0).into());
        sum = sum + term;
        if sum.rounded().abs() > LARGE_SUM || term.rounded().abs() > LARGE_SUM {
            (term, sum) = (term * SUM_SCALE.into(), sum * SUM_SCALE.into());
            exponent += SUM_SCALE_LOGARITHM;
        }
        let is_shrinking = ((a + n + 1.0) * x).abs() < ((b + n + 1.0) * (n + 2.0)).abs();
        if term.rounded() == 0.0 || (is_shrinking && term.rounded().abs() < NEGLIGIBLE * sum.rounded().abs()) {
            break;
        }
    }
    Scaled { value: sum.rounded(), exponent }
}

/// The first term of M's expansion for a large argument times its series, summed while its terms shrink.
fn for_large_argument(a: f64, b: f64, x: f64) -> Scaled {
    let size = x.abs();
    let (power, first, second, gamma_of) = if x > 0.0 { (a - b, 1.0 - a, b - a, a) } else { (-a, a, a - b + 1.0, b - a) };
    if ends_the_series(gamma_of) {
        return Scaled::plain(0.0);
    }
    let sign = |y: f64| if gamma(y) < 0.0 { -1.0 } else { 1.0 };
    let (mut term, mut sum) = (1.0f64, 1.0f64);
    for n in 0..LONGEST_EXPANSION {
        let n = f64::from(n);
        let next = term * (first + n) * (second + n) / ((n + 1.0) * x);
        if next.abs() >= term.abs() || next.abs() < HALF_ULP * sum.abs() {
            break;
        }
        term = next;
        sum += term;
    }
    Scaled { value: sign(b) * sign(gamma_of) * sum, exponent: x.max(0.0) + power * fn_ln(size) + log_gamma(b) - log_gamma(gamma_of) }
}

/// Tricomi's function U(a, b, x), for x ≥ 0.
pub fn tricomi(a: f64, b: f64, x: f64) -> f64 {
    if a.is_nan() || b.is_nan() || x.is_nan() {
        return f64::NAN;
    }
    if ends_the_series(a) {
        return from_above(a, b, x, 0.0, 1.0, 0.0);
    }
    let mirrored = a - b + 1.0;
    if x == 0.0 {
        return if b < 1.0 { gamma(1.0 - b) * reciprocal_gamma(mirrored) } else { f64::INFINITY };
    }
    if ends_the_series(mirrored) {
        return fn_pow(x, 1.0 - b) * from_above(mirrored, 2.0 - b, x, 0.0, 1.0, 0.0);
    }
    if a >= 1.0 {
        return by_integral(a, b, x);
    }
    if b < 3.0 { going_down(a, b, x) } else { climbing(a, b, x) }
}

fn going_down(a: f64, b: f64, x: f64) -> f64 {
    let start = a + libm::ceil(1.0 - a);
    from_above(a, b, x, start, by_integral(start, b, x), by_integral(start + 1.0, b, x))
}

/// From a small b, one step of b up at a time: with a large one, coming down in a loses digits.
fn climbing(a: f64, b: f64, x: f64) -> f64 {
    let first = b - (libm::floor(b) - 1.0);
    let (mut below, mut value) = (going_down(a, first, x), going_down(a, first + 1.0, x));
    let mut order = first + 1.0;
    while order < b - 0.5 && value.is_finite() {
        (below, value) = (value, ((order - 1.0 + x) * value - (order - a - 1.0) * below) / x);
        order += 1.0;
    }
    value
}

/// U at `a` from its values at `start` and at `start` + 1, one step of `a` down at a time.
fn from_above(a: f64, b: f64, x: f64, start: f64, at_start: f64, above_it: f64) -> f64 {
    let (mut above, mut value) = (DoubleDouble::from(above_it), DoubleDouble::from(at_start));
    let mut order = start;
    while order > a + 0.5 && value.rounded().is_finite() {
        let middle = DoubleDouble::sum_of(2.0 * order - b, x);
        let last = DoubleDouble::from(-order) * DoubleDouble::sum_of(order - b, 1.0);
        (above, value) = (value, middle * value + last * above);
        order -= 1.0;
    }
    value.rounded()
}

/// The widest step of the integral's sum, and how much narrower each one tried after it is.
const WIDEST_STEP: f64 = 0.25;
const NARROWER: f64 = 0.8;
/// −ln of an ulp.
const DIGITS: f64 = 37.0;

/// The widest step whose error is under an ulp. For t^a e^(−xt) the trapezoidal rule's is |Γ(a + 2πi/step)| / Γ(a), by Stirling's formula here.
fn step_for(a: f64) -> f64 {
    let digits_at = |step: f64| {
        let frequency = 2.0 * PI / step;
        frequency * libm::atan2(frequency, a) - (a - 0.5) * 0.5 * fn_lnp1(frequency / a * frequency / a)
    };
    let mut step = WIDEST_STEP;
    while digits_at(step) < DIGITS {
        step *= NARROWER;
    }
    step
}

/// U(a, b, x) = 1/Γ(a) ∫ e^(−xt) t^(a−1) (1+t)^(b−a−1) dt for a ≥ 1, with t = e^u: the trapezoidal rule from the integrand's peak outwards, whose error
/// is exponentially small as the integrand is analytic and dies at both ends.
fn by_integral(a: f64, b: f64, x: f64) -> f64 {
    let linear = x - b + 1.0;
    let root = libm::sqrt(linear * linear + 4.0 * a * x);
    // Of the two forms of the quadratic's root, the one that does not cancel.
    let peak = if linear > 0.0 { 2.0 * a / (linear + root) } else { (root - linear) / (2.0 * x) };
    let exponent = |t: f64, u: f64| a * u - x * t + (b - a - 1.0) * fn_lnp1(t);
    let centre = fn_ln(peak);
    let highest = exponent(peak, centre);
    // With a small x the integrand is t^(b−1) e^(−xt) far from 0.
    // With a small x the integrand is t^(b−1) e^(−xt) far from 0.
    let step = step_for(a.max(b - 1.0));
    let mut sum = 1.0;
    for direction in [-step, step] {
        for n in 1..LONGEST_SERIES {
            let u = centre + f64::from(n) * direction;
            let value = fn_exp(exponent(fn_exp(u), u) - highest);
            sum += value;
            if value < HALF_ULP * HALF_ULP * sum {
                break;
            }
        }
    }
    fn_exp(highest - log_gamma(a)) * sum * step
}

/// 1/Γ(x), which is 0 at Γ's poles.
fn reciprocal_gamma(x: f64) -> f64 {
    if ends_the_series(x) { 0.0 } else { 1.0 / gamma(x) }
}

/// The parabolic cylinder function D of `order`: for x > 0 it is U's, and from 0 down the sum of its even and odd solutions, which are M's (DLMF
/// 12.4 and 12.7).
pub fn parabolic_cylinder(order: f64, x: f64) -> f64 {
    let half_square = x * x / 2.0;
    let power = fn_pow(2.0, order / 2.0);
    if x > 0.0 {
        return power * fn_exp(-half_square / 2.0) * tricomi(-order / 2.0, 0.5, half_square);
    }
    let solution = |weight: f64, a: f64, b: f64| if weight == 0.0 { 0.0 } else { weight * scaled_kummer(a, b, half_square).times_exponential(-half_square / 2.0) };
    let even = solution(reciprocal_gamma((1.0 - order) / 2.0), -order / 2.0, 0.5);
    let odd = solution(reciprocal_gamma(-order / 2.0) * SQRT_2 * x, (1.0 - order) / 2.0, 1.5);
    power * libm::sqrt(PI) * (even - odd)
}
