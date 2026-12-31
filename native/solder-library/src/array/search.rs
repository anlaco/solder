//! Searching an array: Threshold, Interpolate and the functions of sorted arrays, whose exact rules, with NaN and unsorted arrays too, are LabVIEW's
//! (labview-captures/reports/2026-12-25-array-rest.md, each found with random cases).

/// The value at a fractional index, or at an x of the points, whose y are `ys` and whose x are `xs`.
pub fn interpolated(xs: Option<&[f64]>, ys: &[f64], x: f64) -> f64 {
    let Some((&first, &last)) = ys.first().zip(ys.last()) else { return f64::NAN };
    match xs {
        None if !(x > 0.0) => first,
        None if x >= (ys.len() - 1) as f64 => last,
        None => {
            let index = x as usize;
            ys[index] + (ys[index + 1] - ys[index]) * (x - index as f64)
        }
        Some(xs) if !(x > xs[0]) => first,
        Some(xs) => match xs.iter().position(|&point| point > x) {
            Some(after) => ys[after - 1] + (ys[after] - ys[after - 1]) * (x - xs[after - 1]) / (xs[after] - xs[after - 1]),
            None => last,
        },
    }
}

/// The fractional index, or the x of the points, where the values reach `threshold`, from `start` on.
pub fn threshold(xs: Option<&[f64]>, ys: &[f64], threshold: f64, start: i32) -> f64 {
    let start = start.max(0) as usize;
    let place = |index: usize| xs.map_or(index as f64, |xs| xs[index]);
    if start >= ys.len() {
        return f64::NAN;
    }
    if !(ys[start] < threshold) {
        return place(start);
    }
    match (start + 1..ys.len()).find(|&index| ys[index] >= threshold) {
        Some(after) => place(after - 1) + (threshold - ys[after - 1]) / (ys[after] - ys[after - 1]) * (place(after) - place(after - 1)),
        None => place(ys.len() - 1),
    }
}

/// Where the first element not less than the searched one is, by LabVIEW's halving; `is_less(index)` says whether that of the array goes before it.
fn halving(count: usize, is_less: impl Fn(usize) -> bool) -> usize {
    let (mut low, mut high) = (0, count - 1);
    loop {
        let middle = low + (high - low) / 2;
        if middle == low {
            break;
        }
        if is_less(middle) { low = middle } else { high = middle }
    }
    if low == 0 && !is_less(0) { 0 } else { high }
}

/// Search Sorted 1D Array: the nearest index and whether the element is there. `is_more(index)` says whether the searched one goes before the array's.
pub fn in_sorted(count: usize, is_less: impl Fn(usize) -> bool, is_more: impl Fn(usize) -> bool) -> (usize, bool) {
    if count == 0 || is_less(count - 1) {
        return (count, false);
    }
    if !is_more(count - 1) {
        // Of several alike at the end it gives the last, though elsewhere the first (measured).
        return (count - 1, true);
    }
    let index = halving(count, &is_less);
    (index, !is_less(index) && !is_more(index))
}

/// Where Insert Into Sorted Array puts an element.
pub fn place_in_sorted(count: usize, is_less: impl Fn(usize) -> bool) -> usize {
    if count == 0 || is_less(count - 1) { count } else { halving(count, is_less) }
}
