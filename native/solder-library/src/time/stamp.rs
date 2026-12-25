//! A time stamp: whole seconds since 1904-01-01 00:00:00 UTC and a fraction in units of 2^-64 s, the split by floor. Its arithmetic is of integers, so it loses nothing.

#[derive(Clone, Copy, PartialEq, Eq, PartialOrd, Ord, Debug)]
#[repr(C)]
pub struct Stamp {
    pub seconds: i64,
    pub fraction: u64,
}

const UNITS_IN_A_SECOND: f64 = 18_446_744_073_709_551_616.0;

impl Stamp {
    pub const LEAST: Self = Self { seconds: i64::MIN, fraction: 0 };
    pub const GREATEST: Self = Self { seconds: i64::MAX, fraction: u64::MAX };

    /// NaN and what is over the greatest are the greatest (measured); what is under the least, the least.
    pub fn from_seconds(seconds: f64) -> Self {
        const TOO_LARGE: f64 = 9_223_372_036_854_775_808.0;
        if seconds.is_nan() || seconds >= TOO_LARGE {
            return Self::GREATEST;
        }
        if seconds < -TOO_LARGE {
            return Self::LEAST;
        }
        let whole = libm::floor(seconds);
        // Exact: the fraction of a DBL has 53 bits, and one of a very small negative number may round up to a whole second.
        let fraction = (seconds - whole) * UNITS_IN_A_SECOND;
        if fraction >= UNITS_IN_A_SECOND { Self { seconds: whole as i64 + 1, fraction: 0 } } else { Self { seconds: whole as i64, fraction: fraction as u64 } }
    }

    pub fn to_seconds(self) -> f64 {
        self.as_units() as f64 / UNITS_IN_A_SECOND
    }

    /// The whole number of 2^-64 s, which an I128 holds.
    fn as_units(self) -> i128 {
        (i128::from(self.seconds) << 64) | i128::from(self.fraction)
    }

    fn from_units(units: i128) -> Self {
        Self { seconds: (units >> 64) as i64, fraction: units as u64 }
    }

    /// The sum with that many seconds, up to the greatest and down to the least.
    pub fn plus(self, seconds: f64) -> Self {
        let other = Self::from_seconds(seconds);
        Self::from_units(self.as_units().saturating_add(other.as_units()))
    }

    /// The seconds from `other` to this one.
    pub fn since(self, other: Self) -> f64 {
        match self.as_units().checked_sub(other.as_units()) {
            Some(units) => units as f64 / UNITS_IN_A_SECOND,
            None => self.to_seconds() - other.to_seconds(),
        }
    }

    /// Round To Nearest: a half goes up (measured).
    pub fn rounded(self) -> Self {
        const HALF: u64 = 1 << 63;
        if self.fraction < HALF { Self { fraction: 0, ..self } } else { Self { seconds: self.seconds.saturating_add(1), fraction: 0 } }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_split_is_a_floor() {
        for (seconds, expected) in [(1.5, (1, 1 << 63)), (-1.5, (-2, 1 << 63)), (-1.0, (-1, 0)), (0.1, (0, 0x1999_9999_9999_9a00)), (-1e-30, (0, 0))] {
            let stamp = Stamp::from_seconds(seconds);
            assert_eq!((stamp.seconds, stamp.fraction), expected, "{seconds}");
        }
        assert_eq!(Stamp::from_seconds(f64::NAN), Stamp::GREATEST);
        assert_eq!(Stamp::from_seconds(f64::NEG_INFINITY), Stamp::LEAST);
    }

    #[test]
    fn sums_differences_and_rounding() {
        let of = Stamp::from_seconds;
        assert_eq!(of(10.0).plus(2.5), of(12.5));
        assert_eq!(of(-1.5).since(of(4.0)), -5.5);
        assert_eq!(of(3_877_710_389.8).to_seconds(), 3_877_710_389.8);
        assert_eq!(Stamp::GREATEST.plus(1.0), Stamp::GREATEST);
        for (seconds, rounded) in [(0.5, 1.0), (1.5, 2.0), (2.5, 3.0), (-0.5, 0.0), (-1.5, -1.0), (2.4, 2.0)] {
            assert_eq!(of(seconds).rounded(), of(rounded), "{seconds}");
        }
    }
}
