//! Discrete mathematics: divisors, primes, combinations and continued fractions.

use alloc::vec::Vec;

use super::double_double::DoubleDouble;

/// The greatest common divisor, never negative (measured, but with the least I32, where LabVIEW gives the negative of it).
pub fn greatest_common_divisor(x: i32, y: i32) -> u32 {
    let (mut a, mut b) = (x.unsigned_abs(), y.unsigned_abs());
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}

pub fn least_common_multiple(x: i32, y: i32) -> i64 {
    if x == 0 || y == 0 {
        return 0;
    }
    i64::from(x.unsigned_abs() / greatest_common_divisor(x, y)) * i64::from(y.unsigned_abs())
}

/// n (n−1) … (n−k+1), rounded once; an infinity as soon as it does not fit.
pub fn permutations(n: u32, k: u32) -> f64 {
    product((0..k).map(|taken| DoubleDouble::from(f64::from(n - taken))))
}

/// n over k, rounded once.
pub fn combinations(n: u32, k: u32) -> f64 {
    let fewest = k.min(n - k);
    product((1..=fewest).map(|taken| DoubleDouble::from(f64::from(n - fewest) + f64::from(taken)) / f64::from(taken).into()))
}

fn product(factors: impl Iterator<Item = DoubleDouble>) -> f64 {
    let mut result = DoubleDouble::from(1.0);
    for factor in factors {
        result = result * factor;
        if !result.rounded().is_finite() {
            return f64::INFINITY;
        }
    }
    result.rounded()
}

/// a₀ / (b₀ + a₁ / (b₁ + …)), from the last term.
pub fn continued_fraction(numerators: &[f64], denominators: &[f64]) -> f64 {
    numerators.iter().zip(denominators).rev().fold(0.0, |rest, (numerator, denominator)| numerator / (denominator + rest))
}

fn product_modulo(a: u64, b: u64, modulus: u64) -> u64 {
    if modulus <= 1 << 32 { a * b % modulus } else { (u128::from(a) * u128::from(b) % u128::from(modulus)) as u64 }
}

fn power_modulo(base: u64, mut exponent: u64, modulus: u64) -> u64 {
    let (mut result, mut square) = (1, base % modulus);
    while exponent != 0 {
        if exponent & 1 == 1 {
            result = product_modulo(result, square, modulus);
        }
        square = product_modulo(square, square, modulus);
        exponent >>= 1;
    }
    result
}

/// The first twelve primes: as Miller and Rabin's witnesses they decide every number under 2⁶⁴ (Sorenson and Webster, 2015).
const WITNESSES: [u64; 12] = [2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37];

pub fn is_prime(n: u64) -> bool {
    if n < 2 {
        return false;
    }
    if let Some(divisor) = WITNESSES.iter().find(|&&witness| n % witness == 0) {
        return n == *divisor;
    }
    let twos = (n - 1).trailing_zeros();
    WITNESSES.iter().all(|&witness| {
        let mut power = power_modulo(witness, (n - 1) >> twos, n);
        if power == 1 || power == n - 1 {
            return true;
        }
        (1..twos).any(|_| {
            power = product_modulo(power, power, n);
            power == n - 1
        })
    })
}

/// Divisors up to here are tried one by one; what is left has two factors at least as large, or is prime.
const LARGEST_TRIED: u64 = 1000;

/// The prime factors of n, the smallest first: none of 0, and 1 of 1 (measured).
pub fn prime_factors(n: u64) -> Vec<u64> {
    if n < 2 {
        return if n == 1 { alloc::vec![1] } else { Vec::new() };
    }
    let (mut factors, mut rest) = (Vec::new(), n);
    for divisor in 2..=LARGEST_TRIED {
        while rest % divisor == 0 {
            factors.push(divisor);
            rest /= divisor;
        }
    }
    let first_large = factors.len();
    split(rest, &mut factors);
    factors[first_large..].sort_unstable();
    factors
}

fn split(n: u64, factors: &mut Vec<u64>) {
    if n == 1 {
        return;
    }
    if is_prime(n) {
        factors.push(n);
        return;
    }
    let divisor = (1..).find_map(|constant| divisor_by_cycle(n, constant)).unwrap_or(n);
    split(divisor, factors);
    split(n / divisor, factors);
}

fn common_divisor(mut a: u64, mut b: u64) -> u64 {
    while b != 0 {
        (a, b) = (b, a % b);
    }
    a
}

/// Pollard's rho: a divisor of the composite `n` from the cycle of x² + constant modulo n, or none when that constant finds only n.
fn divisor_by_cycle(n: u64, constant: u64) -> Option<u64> {
    let next = |x: u64| ((u128::from(x) * u128::from(x) + u128::from(constant)) % u128::from(n)) as u64;
    let (mut slow, mut fast) = (2, 2);
    loop {
        slow = next(slow);
        fast = next(next(fast));
        let divisor = common_divisor(slow.abs_diff(fast), n);
        if divisor != 1 {
            return if divisor == n { None } else { Some(divisor) };
        }
    }
}
