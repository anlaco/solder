//! The nodes of Programming ▸ Array that the runtime library computes (DT-154), for elements of any type. Each takes the cells of its outputs first, then
//! its inputs, and last the string with the bytes of its element's type (core/model/variant-type.ts). What each does with sizes, indices out of
//! range and NaN is LabVIEW's, measured (labview-captures/reports/2026-12-25-array-rest.md).

use alloc::vec::Vec;

use crate::array::element::Element;
use crate::array::order::{clamped_range, firsts, shuffled, transposed, with_columns, with_rows, Random};
use crate::array::search::{in_sorted, interpolated, place_in_sorted, threshold};
use crate::memory::{array_elements, block_bytes, memory_full, new_array};
use crate::variant_type::{parse, Type};

/// The array of `dimensions` dimensions in a cell.
struct Source {
    start: usize,
    sizes: Vec<usize>,
}

impl Source {
    unsafe fn of(cell: u32, dimensions: usize) -> Self {
        let (start, sizes) = unsafe { array_elements(cell, dimensions) };
        Self { start, sizes }
    }

    fn count(&self) -> usize {
        self.sizes.iter().product()
    }
}

/// The type whose bytes the compiler wrote in the string of `cell`.
unsafe fn type_of<'a>(cell: u32) -> Type<'a> {
    // The compiler's own bytes always say a type.
    parse(unsafe { block_bytes(cell) }).unwrap_or(Type::Number(crate::variant_type::Number::Dbl))
}

unsafe fn element_of(cell: u32) -> Element {
    Element::of(&unsafe { type_of(cell) })
}

/// Makes `out` an array of `sizes` and puts in each place the source's element that `places` says, or the default value where it says none.
unsafe fn gather(out: u32, sizes: &[usize], source: usize, element: &Element, places: impl Iterator<Item = Option<usize>>) {
    let bytes = element.bytes;
    let target = unsafe { new_array(out, sizes, bytes as u32, element.by_reference()) };
    for (index, place) in places.enumerate() {
        let to = target + index * bytes;
        match place {
            Some(place) => unsafe { element.copy(source + place * bytes, to) },
            None => unsafe { element.clear(to) },
        }
    }
}

unsafe fn gather_all(out: u32, sizes: &[usize], source: &Source, element: &Element, places: Vec<usize>) {
    unsafe { gather(out, sizes, source.start, element, places.into_iter().map(Some)) };
}

// ——— The shape ———

/// Reshape Array: the elements in their order into the sizes at `sizes`, with the default value after the last. A size of 0 or less empties them all.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_reshape(out: u32, array: u32, dimensions: i32, sizes: *const i32, new_dimensions: i32, element: u32) {
    const MOST_ELEMENTS: u64 = i32::MAX as u64;
    let (source, element) = unsafe { (Source::of(array, dimensions as usize), element_of(element)) };
    let asked: Vec<i32> = (0..new_dimensions as usize).map(|index| unsafe { *sizes.add(index) }).collect();
    let is_empty = asked.iter().any(|&size| size <= 0);
    let sizes: Vec<usize> = asked.iter().map(|&size| if is_empty { 0 } else { size as usize }).collect();
    let count = sizes.iter().try_fold(1u64, |total, &size| total.checked_mul(size as u64).filter(|&total| total <= MOST_ELEMENTS));
    let Some(count) = count else { memory_full() };
    let taken = source.count().min(count as usize);
    let bytes = element.bytes;
    unsafe {
        let target = new_array(out, &sizes, bytes as u32, element.by_reference());
        element.copy_many(source.start, target, taken);
        for index in taken..count as usize {
            element.clear(target + index * bytes);
        }
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_transpose(out: u32, array: u32, element: u32) {
    unsafe {
        let (source, element) = (Source::of(array, 2), element_of(element));
        let (rows, columns) = (source.sizes[0], source.sizes[1]);
        gather(out, &[columns, rows], source.start, &element, transposed(rows, columns).map(Some));
    }
}

// ——— The order ———

/// Sort 2D Array: the rows by the values of a column or, with `by_row`, the columns by those of a row. Gives whether the index is out of range, and then
/// the array is as it was.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_sort_2d(out: u32, array: u32, by_row: i32, index: i32, element: u32) -> i32 {
    unsafe {
        let (source, element) = (Source::of(array, 2), element_of(element));
        let (rows, columns) = (source.sizes[0], source.sizes[1]);
        let (lines, keys) = if by_row != 0 { (columns, rows) } else { (rows, columns) };
        if index < 0 || index as usize >= keys {
            gather_all(out, &source.sizes, &source, &element, (0..source.count()).collect());
            return 1;
        }
        let key = |line: usize| source.start + element.bytes * if by_row != 0 { index as usize * columns + line } else { line * columns + index as usize };
        let mut order: Vec<usize> = (0..lines).collect();
        order.sort_by(|&one, &other| element.order(key(one), key(other)));
        let sizes = if lines == 0 { [0, 0] } else { [rows, columns] };
        gather_all(out, &sizes, &source, &element, if by_row != 0 { with_columns(rows, columns, order) } else { with_rows(columns, &order) });
        0
    }
}

/// Sort 1D Array.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_sort(out: u32, array: u32, element: u32) {
    unsafe {
        let (source, element) = (Source::of(array, 1), element_of(element));
        let mut order: Vec<usize> = (0..source.count()).collect();
        order.sort_by(|&one, &other| element.order(source.start + one * element.bytes, source.start + other * element.bytes));
        gather_all(out, &source.sizes, &source, &element, order);
    }
}

/// Shuffle 1D and 2D Array: every element to a place at random, whatever its row. `one` and `other` are two of the Run's random numbers.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_shuffle(out: u32, array: u32, dimensions: i32, one: f64, other: f64, element: u32) {
    unsafe {
        let (source, element) = (Source::of(array, dimensions as usize), element_of(element));
        let random = Random(one.to_bits().rotate_left(32) ^ other.to_bits());
        gather_all(out, &source.sizes, &source, &element, shuffled(source.count(), random));
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_rotate(out: u32, array: u32, places: i32, element: u32) {
    unsafe {
        let (source, element) = (Source::of(array, 1), element_of(element));
        let count = source.count();
        let first = if count == 0 { 0 } else { (-i64::from(places)).rem_euclid(count as i64) as usize };
        gather_all(out, &source.sizes, &source, &element, (first..count).chain(0..first).collect());
    }
}

/// Remove Duplicates From 1D Array: the first of those alike, in their order. Of an array of more dimensions, its rows.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_remove_duplicates(out: u32, array: u32, dimensions: i32, element: u32) {
    unsafe {
        let (source, element) = (Source::of(array, dimensions as usize), element_of(element));
        let (lines, line) = (source.sizes[0], source.sizes[1..].iter().product::<usize>());
        let at = |row: usize, column: usize| source.start + (row * line + column) * element.bytes;
        let is_same = |one: usize, other: usize| (0..line).all(|column| element.is_same(at(one, column), at(other, column)));
        let kept = if element.is_ordered() {
            let order = |one: usize, other: usize| (0..line).map(|column| element.order(at(one, column), at(other, column))).find(|order| order.is_ne()).unwrap_or(core::cmp::Ordering::Equal);
            firsts(lines, order, is_same)
        } else {
            let mut kept: Vec<usize> = Vec::new();
            for row in 0..lines {
                if !kept.iter().any(|&earlier| is_same(earlier, row)) {
                    kept.push(row);
                }
            }
            kept
        };
        let mut sizes = source.sizes.clone();
        sizes[0] = kept.len();
        if kept.is_empty() {
            sizes.fill(0);
        }
        gather_all(out, &sizes, &source, &element, with_rows(line, &kept));
    }
}

// ——— Several arrays ———

/// Interleave 1D Arrays: one element of each of the `count` arrays whose cells are at `arrays`, by turns, up to the shortest.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_interleave(out: u32, arrays: *const u32, count: i32, element: u32) {
    unsafe {
        let element = element_of(element);
        let sources: Vec<Source> = (0..count as usize).map(|index| Source::of(*arrays.add(index), 1)).collect();
        let turns = sources.iter().map(Source::count).min().unwrap_or(0);
        let target = new_array(out, &[turns * sources.len()], element.bytes as u32, element.by_reference());
        for turn in 0..turns {
            for (index, source) in sources.iter().enumerate() {
                element.copy(source.start + turn * element.bytes, target + (turn * sources.len() + index) * element.bytes);
            }
        }
    }
}

/// Decimate 1D Array: the elements dealt by turns among the `count` arrays whose cells are at `outs`; those of a last turn that is not whole are left out.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_decimate(outs: *const u32, count: i32, array: u32, element: u32) {
    unsafe {
        let (source, element) = (Source::of(array, 1), element_of(element));
        let count = count as usize;
        let turns = source.count() / count;
        for index in 0..count {
            gather(*outs.add(index), &[turns], source.start, &element, (0..turns).map(|turn| Some(turn * count + index)));
        }
    }
}

/// Array To Cluster: the first elements into the cluster of `count` at `cluster`, with the default value where there are none.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_to_cluster(cluster: u32, array: u32, count: i32, element: u32) {
    unsafe {
        let kind = type_of(element);
        let (source, element) = (Source::of(array, 1), Element::of(&kind));
        let target = Element::cluster((0..count).map(|_| &kind));
        for (index, (offset, field)) in target.fields().enumerate() {
            let to = cluster as usize + offset;
            if index < source.count() { element.copy_as(source.start + index * element.bytes, field, to) } else { field.clear(to) }
        }
    }
}

/// Cluster To Array: the `count` elements of the cluster at `cluster`, all of one type, in their order.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn cluster_to_array(out: u32, cluster: u32, count: i32, element: u32) {
    unsafe {
        let kind = type_of(element);
        let element = Element::of(&kind);
        let source = Element::cluster((0..count).map(|_| &kind));
        let target = new_array(out, &[count as usize], element.bytes as u32, element.by_reference());
        for (index, (offset, field)) in source.fields().enumerate() {
            field.copy_as(cluster as usize + offset, &element, target + index * element.bytes);
        }
    }
}

// ——— Searching ———

/// The numbers of an array, or the x and the y of one of points, as DBLs.
unsafe fn coordinates(array: u32, element: u32) -> (Option<Vec<f64>>, Vec<f64>) {
    unsafe {
        let (source, element) = (Source::of(array, 1), element_of(element));
        let column = |offset: usize, number: &Element| (0..source.count()).map(|index| number.as_double(source.start + index * element.bytes + offset)).collect::<Vec<f64>>();
        let mut fields = element.fields();
        match (fields.next(), fields.next()) {
            (Some((x_offset, x)), Some((y_offset, y))) => (Some(column(x_offset, x)), column(y_offset, y)),
            _ => (None, column(0, &element)),
        }
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_interpolate(array: u32, x: f64, element: u32) -> f64 {
    let (xs, ys) = unsafe { coordinates(array, element) };
    interpolated(xs.as_deref(), &ys, x)
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_threshold(array: u32, y: f64, start: i32, element: u32) -> f64 {
    let (xs, ys) = unsafe { coordinates(array, element) };
    threshold(xs.as_deref(), &ys, y, start)
}

/// Search Unsorted 1D Array, and Search 1D Array of clusters and arrays: the first element from `start` on that is the same as the one at `wanted`, or −1.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_search(array: u32, wanted: u32, start: i32, element: u32) -> i32 {
    unsafe {
        let (source, element) = (Source::of(array, 1), element_of(element));
        (start.max(0) as usize..source.count()).find(|&index| element.is_same(source.start + index * element.bytes, wanted as usize)).map_or(-1, |index| index as i32)
    }
}

/// Search Sorted 1D Array: gives the nearest index, and writes at `found` whether the element is there.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_search_sorted(found: *mut i32, array: u32, wanted: u32, element: u32) -> i32 {
    unsafe {
        let (source, element) = (Source::of(array, 1), element_of(element));
        let at = |index: usize| source.start + index * element.bytes;
        let (index, is_there) = in_sorted(source.count(), |index| element.is_less(at(index), wanted as usize), |index| element.is_less(wanted as usize, at(index)));
        *found = i32::from(is_there);
        index as i32
    }
}

#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_insert_sorted(out: u32, array: u32, wanted: u32, element: u32) {
    unsafe {
        let (source, kind) = (Source::of(array, 1), element_of(element));
        let place = place_in_sorted(source.count(), |index| kind.is_less(source.start + index * kind.bytes, wanted as usize));
        insert(out, &source, place, wanted as usize, 1, &kind);
    }
}

// ——— Pieces, for elements with blocks of their own (the module's array functions move the others) ———

unsafe fn insert(out: u32, source: &Source, place: usize, inserted: usize, inserted_count: usize, element: &Element) {
    unsafe {
        let count = source.count();
        let target = new_array(out, &[count + inserted_count], element.bytes as u32, element.by_reference());
        element.copy_many(source.start, target, place);
        element.copy_many(inserted, target + place * element.bytes, inserted_count);
        element.copy_many(source.start + place * element.bytes, target + (place + inserted_count) * element.bytes, count - place);
    }
}

/// Insert Into Array: at the end with no index wired; out of range the array is as it was.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_insert(out: u32, array: u32, index: i32, inserted: u32, is_wired: i32, element: u32) {
    unsafe {
        let (source, inserted, element) = (Source::of(array, 1), Source::of(inserted, 1), element_of(element));
        let count = source.count();
        let place = if is_wired == 0 { count as i64 } else { i64::from(index) };
        if place < 0 || place > count as i64 {
            insert(out, &source, count, 0, 0, &element);
        } else {
            insert(out, &source, place as usize, inserted.start, inserted.count(), &element);
        }
    }
}

/// Replace Array Subset: what falls outside the array is dropped.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_replace(out: u32, array: u32, index: i32, subset: u32, element: u32) {
    unsafe {
        let (source, subset, element) = (Source::of(array, 1), Source::of(subset, 1), element_of(element));
        let range = clamped_range(i64::from(index), subset.count() as i64, source.count());
        let target = new_array(out, &source.sizes, element.bytes as u32, element.by_reference());
        for place in 0..source.count() {
            let from = if range.contains(&place) { subset.start + (place as i64 - i64::from(index)) as usize * element.bytes } else { source.start + place * element.bytes };
            element.copy(from, target + place * element.bytes);
        }
    }
}

/// The elements of `range` into `out`.
unsafe fn piece(out: u32, source: &Source, range: core::ops::Range<usize>, element: &Element) {
    unsafe { gather(out, &[range.len()], source.start, element, range.map(Some)) };
}

/// Split 1D Array.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_split(first: u32, second: u32, array: u32, index: i32, element: u32) {
    unsafe {
        let (source, element) = (Source::of(array, 1), element_of(element));
        let cut = index.max(0) as usize;
        let cut = cut.min(source.count());
        piece(first, &source, 0..cut, &element);
        piece(second, &source, cut..source.count(), &element);
    }
}

/// Delete From Array: `length` elements from `index` or, with none wired, the last ones; out of range nothing goes.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_delete(kept: u32, deleted: u32, array: u32, index: i32, length: i32, is_wired: i32, element: u32) {
    unsafe {
        let (source, element) = (Source::of(array, 1), element_of(element));
        let count = source.count();
        let length = (length.max(0) as usize).min(count);
        let first = if is_wired == 0 { count - length } else { usize::try_from(index).unwrap_or(count) };
        let gone = if first < count { first..(first + length).min(count) } else { count..count };
        gather(kept, &[count - gone.len()], source.start, &element, (0..gone.start).chain(gone.end..count).map(Some));
        piece(deleted, &source, gone, &element);
    }
}
