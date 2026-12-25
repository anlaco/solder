//! Which element of the source goes to each place of the result: what most of the functions of an array are (DT-154).

use alloc::vec::Vec;

/// Where a sub-array starts and ends in an array of `length`, for a start and a count of any sign.
pub fn clamped_range(start: i64, count: i64, length: usize) -> core::ops::Range<usize> {
    let length = length as i64;
    let first = start.clamp(0, length);
    first as usize..(start.saturating_add(count.max(0))).clamp(first, length) as usize
}

/// The places of the transposed of an array of `rows` × `columns`.
pub fn transposed(rows: usize, columns: usize) -> impl Iterator<Item = usize> {
    (0..columns).flat_map(move |column| (0..rows).map(move |row| row * columns + column))
}

/// The columns of an array of rows, in the order `order`.
pub fn with_columns(rows: usize, columns: usize, order: Vec<usize>) -> Vec<usize> {
    (0..rows).flat_map(|row| order.iter().map(move |column| row * columns + column)).collect()
}

/// The rows in the order `order`.
pub fn with_rows(columns: usize, order: &[usize]) -> Vec<usize> {
    order.iter().flat_map(|&row| (0..columns).map(move |column| row * columns + column)).collect()
}

/// Of the places 0 to `count`, the first of each group that `is_same` says are alike, in order; `order` puts those alike together.
pub fn firsts(count: usize, order: impl Fn(usize, usize) -> core::cmp::Ordering, is_same: impl Fn(usize, usize) -> bool) -> Vec<usize> {
    let mut places: Vec<usize> = (0..count).collect();
    // Stable, so the first of each group is the first of the array.
    places.sort_by(|&one, &other| order(one, other));
    let mut kept: Vec<usize> = Vec::new();
    for (index, &place) in places.iter().enumerate() {
        if index == 0 || !is_same(places[index - 1], place) {
            kept.push(place);
        }
    }
    kept.sort_unstable();
    kept
}

/// SplitMix64: well spread 64-bit numbers from any seed.
pub struct Random(pub u64);

impl Random {
    fn next(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9e37_79b9_7f4a_7c15);
        let mixed = (self.0 ^ (self.0 >> 30)).wrapping_mul(0xbf58_476d_1ce4_e5b9);
        let mixed = (mixed ^ (mixed >> 27)).wrapping_mul(0x94d0_49bb_1331_11eb);
        mixed ^ (mixed >> 31)
    }

    /// A number under `limit`, all as likely to within 2⁻³².
    fn under(&mut self, limit: usize) -> usize {
        ((u128::from(self.next()) * limit as u128) >> 64) as usize
    }
}

/// The places 0 to `count` in an order at random, every one as likely (Fisher and Yates).
pub fn shuffled(count: usize, mut random: Random) -> Vec<usize> {
    let mut places: Vec<usize> = (0..count).collect();
    for last in (1..count).rev() {
        places.swap(last, random.under(last + 1));
    }
    places
}
