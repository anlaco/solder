//! The string functions that work on a string's bytes (the former `cad` imports of the same names,
//! core/compiler/host-imports.mjs), computed inside the module (DT-120). A LabVIEW string is bytes: each function works
//! on them as they are, and changes the case of ASCII letters only. Measured in LabVIEW 2026 Q3
//! (labview-captures/string/), unless a comment says otherwise. Output cells first.

use alloc::vec::Vec;
use core::cmp::Ordering;

use crate::memory::{block_bytes, write_block};

/// What Trim Whitespace removes (measured: space, tab, carriage return and line feed).
const fn is_whitespace(byte: u8) -> bool {
    matches!(byte, b' ' | b'\t' | b'\r' | b'\n')
}

/// Trim Whitespace's `location`: 0 both ends, 1 the start, 2 the end.
const TRIM_START_ONLY: i32 = 1;
const TRIM_END_ONLY: i32 = 2;

/// Search and Replace String's flags: ignore case? is bit 0, replace all? bit 1 (node-table.mjs).
const IGNORE_CASE: i32 = 1;
const REPLACE_ALL: i32 = 2;

/// A length or an offset of the diagram (an I32) clamped into `0..=limit`.
fn clamped(value: i32, limit: usize) -> usize {
    (value.max(0) as usize).min(limit)
}

/// String Subset: `length` bytes from `offset`; empty past the end or for a negative length; a negative offset is 0.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn sub(cell: u32, string: u32, offset: i32, length: i32) {
    let bytes = unsafe { block_bytes(string) };
    let start = offset.max(0) as usize;
    let subset = if start >= bytes.len() || length < 0 { &[][..] } else { &bytes[start..start + clamped(length, bytes.len() - start)] };
    unsafe { write_block(cell, subset) };
}

/// To Upper Case: ASCII letters only.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn mayus(cell: u32, string: u32) {
    unsafe { write_block(cell, &block_bytes(string).to_ascii_uppercase()) };
}

/// To Lower Case: ASCII letters only.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn minus(cell: u32, string: u32) {
    unsafe { write_block(cell, &block_bytes(string).to_ascii_lowercase()) };
}

/// Reverse String: the bytes in reverse order.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn invertir(cell: u32, string: u32) {
    let reversed: Vec<u8> = unsafe { block_bytes(string) }.iter().rev().copied().collect();
    unsafe { write_block(cell, &reversed) };
}

/// Rotate String: the first byte goes to the end.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn rotar(cell: u32, string: u32) {
    let mut rotated = unsafe { block_bytes(string) }.to_vec();
    if !rotated.is_empty() {
        rotated.rotate_left(1);
    }
    unsafe { write_block(cell, &rotated) };
}

/// Trim Whitespace at `location`'s ends (the order of the location's values is unverified).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn recortar(cell: u32, string: u32, location: i32) {
    let mut trimmed = unsafe { block_bytes(string) };
    if location != TRIM_END_ONLY {
        let start = trimmed.iter().position(|&byte| !is_whitespace(byte)).unwrap_or(trimmed.len());
        trimmed = &trimmed[start..];
    }
    if location != TRIM_START_ONLY {
        let end = trimmed.iter().rposition(|&byte| !is_whitespace(byte)).map_or(0, |last| last + 1);
        trimmed = &trimmed[..end];
    }
    unsafe { write_block(cell, trimmed) };
}

/// Replace Substring: `length` bytes at `offset` replaced by `substring`, into `result_cell`, and the bytes replaced into
/// `replaced_cell`; an offset outside the string leaves it as it is.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn reemplazar(result_cell: u32, replaced_cell: u32, string: u32, substring: u32, offset: i32, length: i32) {
    let (bytes, substring) = unsafe { (block_bytes(string), block_bytes(substring)) };
    if offset < 0 || offset as usize > bytes.len() {
        unsafe {
            write_block(result_cell, bytes);
            write_block(replaced_cell, &[]);
        }
        return;
    }
    let start = offset as usize;
    let end = start + clamped(length, bytes.len() - start);
    let result = [&bytes[..start], substring, &bytes[end..]].concat();
    let replaced = bytes[start..end].to_vec();
    unsafe {
        write_block(result_cell, &result);
        write_block(replaced_cell, &replaced);
    }
}

/// Search and Replace String without regular expressions: the result into `cell`, the offset past the last
/// replacement into `offset_past_cell` (−1 when none); gives the number of replacements. An empty search string matches
/// before every byte and at the end.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn buscar(cell: u32, offset_past_cell: u32, string: u32, search: u32, replace: u32, offset: i32, flags: i32) -> i32 {
    let (bytes, search, replace) = unsafe { (block_bytes(string), block_bytes(search), block_bytes(replace)) };
    let ignore_case = flags & IGNORE_CASE != 0;
    let matches_at = |at: usize| at + search.len() <= bytes.len() && (if ignore_case { bytes[at..at + search.len()].eq_ignore_ascii_case(search) } else { &bytes[at..at + search.len()] == search });
    let start = clamped(offset, bytes.len());
    let mut result = bytes[..start].to_vec();
    let (mut at, mut count, mut offset_past) = (start, 0, -1);
    while let Some(found) = (at..=bytes.len()).find(|&candidate| matches_at(candidate)) {
        result.extend_from_slice(&bytes[at..found]);
        result.extend_from_slice(replace);
        count += 1;
        offset_past = result.len() as i32;
        at = found + search.len();
        if search.is_empty() {
            // An empty string matches at every position: the next byte is passed.
            result.extend_from_slice(&bytes[found..(found + 1).min(bytes.len())]);
            at = found + 1;
        }
        if flags & REPLACE_ALL == 0 || at > bytes.len() {
            break;
        }
    }
    result.extend_from_slice(&bytes[at.min(bytes.len())..]);
    unsafe {
        write_block(cell, &result);
        *(offset_past_cell as usize as *mut i32) = offset_past;
    }
    count
}

fn ordering_number(ordering: Ordering) -> i32 {
    ordering as i32
}

/// Comparing strings: byte by byte, the shorter first when one begins the other; −1, 0 or 1.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn cmp(first: u32, second: u32) -> i32 {
    ordering_number(unsafe { block_bytes(first) }.cmp(unsafe { block_bytes(second) }))
}

/// The same, ignoring ASCII case (a Case's Case Insensitive Match; non-ASCII letters unverified).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn cmp_ci(first: u32, second: u32) -> i32 {
    let lower = |cell: u32| unsafe { block_bytes(cell) }.to_ascii_lowercase();
    ordering_number(lower(first).cmp(&lower(second)))
}
