//! A number as the exact sum of two doubles, about 32 digits: sums whose terms cancel keep 16 good ones, and a long product rounds once.

use core::ops::{Add, Div, Mul};

#[derive(Clone, Copy)]
pub struct DoubleDouble {
    high: f64,
    low: f64,
}

/// Splits a double in two halves of 26 bits, whose products are exact.
const SPLITTER: f64 = 134_217_729.0;

fn exact_sum(a: f64, b: f64) -> (f64, f64) {
    let sum = a + b;
    let part = sum - a;
    (sum, (a - (sum - part)) + (b - part))
}

fn exact_product(a: f64, b: f64) -> (f64, f64) {
    let halves = |x: f64| {
        let scaled = SPLITTER * x;
        let high = scaled - (scaled - x);
        (high, x - high)
    };
    let product = a * b;
    let ((a_high, a_low), (b_high, b_low)) = (halves(a), halves(b));
    (product, ((a_high * b_high - product) + a_high * b_low + a_low * b_high) + a_low * b_low)
}

impl DoubleDouble {
    /// a + b, exactly.
    pub fn sum_of(a: f64, b: f64) -> Self {
        let (high, low) = exact_sum(a, b);
        Self { high, low }
    }

    /// The nearest double; an overflow, whose low part is not a number, is its high part.
    pub fn rounded(self) -> f64 {
        if self.high.is_finite() { self.high + self.low } else { self.high }
    }
}

impl From<f64> for DoubleDouble {
    fn from(value: f64) -> Self {
        Self { high: value, low: 0.0 }
    }
}

impl Add for DoubleDouble {
    type Output = Self;
    fn add(self, other: Self) -> Self {
        let (sum, error) = exact_sum(self.high, other.high);
        Self::sum_of(sum, error + self.low + other.low)
    }
}

impl Mul for DoubleDouble {
    type Output = Self;
    fn mul(self, other: Self) -> Self {
        let (product, error) = exact_product(self.high, other.high);
        Self::sum_of(product, error + self.high * other.low + self.low * other.high)
    }
}

impl Div for DoubleDouble {
    type Output = Self;
    fn div(self, other: Self) -> Self {
        let first = self.high / other.high;
        let rest = self + other * Self::from(-first);
        let second = rest.high / other.high;
        let last = rest + other * Self::from(-second);
        Self::sum_of(first, second) + Self::from(last.high / other.high)
    }
}
