//! How the values of a Call Library Function Node are laid out for a C function, and read back after the call (DT-080,
//! DT-088, DT-144), as the JavaScript host did before: numbers, the four string formats, arrays by their data and
//! arrays in LabVIEW's handles. Only bytes, so its tests run on the host.
//!
//! The layouts are `extcode.h`'s: a string's block is `{ int32 length; bytes }` and an array's `{ int32 sizes[N];
//! elements }`, little-endian. On a 64-bit system the elements start where their own size aligns them
//! (labview-captures/reports/2026-11-08-labview-memory-manager-imports.md).

use alloc::vec::Vec;

/// The kinds of C number, numbered as the request carries them (native/solder-io/src/library_request.rs).
const NUMBER_SIZES: [usize; 10] = [1, 2, 4, 8, 1, 2, 4, 8, 4, 8];
const FIRST_UNSIGNED: u8 = 4;
const F32: u8 = 8;
const F64: u8 = 9;

/// The bytes of a length, or of one dimension size, in a block: LabVIEW's `int32`.
const LENGTH_BYTES: usize = 4;
/// The most letters a Pascal string's length byte counts.
const PASCAL_STRING_MOST_LETTERS: usize = 255;

/// The size in bytes of a C number of `kind`.
pub fn number_size(kind: u8) -> usize {
    NUMBER_SIZES[usize::from(kind)]
}

/// The C bytes of a number kept in a row record as eight bytes: a float as an F64, an integer as an I64.
pub fn number_bytes(kind: u8, record_bits: i64) -> Vec<u8> {
    if kind == F32 {
        return (f64::from_bits(record_bits as u64) as f32).to_le_bytes().to_vec();
    }
    record_bits.to_le_bytes()[..number_size(kind)].to_vec()
}

/// The eight bytes of the row record for the C number `bytes`: what [`number_bytes`] reads; 0 for too few bytes.
pub fn number_record_bits(kind: u8, bytes: &[u8]) -> i64 {
    let size = number_size(kind);
    if bytes.len() < size {
        return 0;
    }
    let mut word = [0; 8];
    word[..size].copy_from_slice(&bytes[..size]);
    let bits = i64::from_le_bytes(word);
    match kind {
        F32 => f64::from(f32::from_bits(bits as u32)).to_bits() as i64,
        _ if kind >= FIRST_UNSIGNED => bits,
        _ => {
            let unused = 64 - 8 * size as u32;
            (bits << unused) >> unused
        }
    }
}

/// A number of a row record as a count of bytes: 0 for a negative one or a NaN.
pub fn number_as_size(kind: u8, record_bits: i64) -> usize {
    if kind == F32 || kind == F64 {
        return f64::from_bits(record_bits as u64) as usize;
    }
    if kind >= FIRST_UNSIGNED {
        return usize::try_from(record_bits as u64).unwrap_or(usize::MAX);
    }
    usize::try_from(record_bits.max(0)).unwrap_or(usize::MAX)
}

/// A C string's buffer: the text and its ending zero, in at least `minimum_size` bytes, the rest zero.
pub fn c_string_buffer(text: &[u8], minimum_size: usize) -> Vec<u8> {
    let mut buffer = text.to_vec();
    buffer.resize(minimum_size.max(text.len() + 1), 0);
    buffer
}

/// The text of a C string: the bytes up to its first zero.
pub fn text_of_c_string(bytes: &[u8]) -> &[u8] {
    let end = bytes.iter().position(|&byte| byte == 0).unwrap_or(bytes.len());
    &bytes[..end]
}

/// A Pascal string as a library receives it (DT-088 §7, measured 2026-11-12): its length byte, then its letters, cut to
/// 255 as LabVIEW cuts them. It always gets 256 bytes, the most a Pascal string holds, so a library that writes a longer
/// string than it was given stays inside it, where LabVIEW gives only the room the string came with.
pub fn pascal_string_buffer(text: &[u8]) -> Vec<u8> {
    let letters = &text[..text.len().min(PASCAL_STRING_MOST_LETTERS)];
    let mut buffer = Vec::with_capacity(1 + PASCAL_STRING_MOST_LETTERS);
    buffer.push(letters.len() as u8);
    buffer.extend_from_slice(letters);
    buffer.resize(1 + PASCAL_STRING_MOST_LETTERS, 0);
    buffer
}

/// The letters a Pascal string holds: as many as its length byte says, and no more than the bytes have.
pub fn text_of_pascal_string(bytes: &[u8]) -> &[u8] {
    match bytes.split_first() {
        Some((&length, letters)) => &letters[..letters.len().min(usize::from(length))],
        None => &[],
    }
}

/// A string's handle block, as LabVIEW's `LStr` is: its length, then its bytes.
pub fn string_block(text: &[u8]) -> Vec<u8> {
    let mut block = Vec::with_capacity(LENGTH_BYTES + text.len());
    block.extend_from_slice(&(text.len() as i32).to_le_bytes());
    block.extend_from_slice(text);
    block
}

/// The text a string's block holds after a call: the bytes its length says, and no more than the block has, since a
/// library may leave a length that its block does not back; a negative length is none, and so is no block (a null handle).
pub fn text_of_string_block(block: &[u8]) -> &[u8] {
    let Some(declared) = size_at(block, 0) else { return &[] };
    let bytes = &block[LENGTH_BYTES..];
    &bytes[..bytes.len().min(declared)]
}

/// Where an array's elements start in its block: after its dimension sizes, padded to the elements' alignment.
fn elements_offset(dimensions: usize, element_size: usize) -> usize {
    (LENGTH_BYTES * dimensions).next_multiple_of(element_size)
}

/// An array's handle block: its dimension sizes and, where their alignment puts them, its elements row by row.
pub fn array_block(sizes: &[usize], elements: &[u8], element_size: usize) -> Vec<u8> {
    let header = elements_offset(sizes.len(), element_size);
    let mut block = Vec::with_capacity(header + elements.len());
    for &size in sizes {
        block.extend_from_slice(&(size as i32).to_le_bytes());
    }
    block.resize(header, 0);
    block.extend_from_slice(elements);
    block
}

/// The dimension sizes and the elements' bytes an array's block holds after a call. Elements that the block does not
/// back are left out: the first dimension shrinks to the rows there are, as a library that made the block smaller
/// leaves it. No block (a null handle) is an empty array.
pub fn array_of_block(block: &[u8], dimensions: usize, element_size: usize) -> (Vec<usize>, &[u8]) {
    let header = elements_offset(dimensions, element_size);
    let Some(elements) = block.get(header..) else { return (alloc::vec![0; dimensions], &[]) };
    let mut sizes: Vec<usize> = (0..dimensions).map(|dimension| size_at(block, dimension).unwrap_or(0)).collect();
    // A library may leave any sizes there: their product must not wrap round to a small one.
    let row_bytes = sizes[1..].iter().fold(element_size, |product, &size| product.saturating_mul(size));
    sizes[0] = if row_bytes == 0 { 0 } else { sizes[0].min(elements.len() / row_bytes) };
    let taken = sizes[0] * row_bytes;
    (sizes, &elements[..taken])
}

/// The `index`-th 32-bit size of a block, 0 for a negative one, or none when the block ends before it.
fn size_at(block: &[u8], index: usize) -> Option<usize> {
    let start = LENGTH_BYTES * index;
    let bytes = block.get(start..start + LENGTH_BYTES)?;
    Some(i32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]).max(0) as usize)
}

/// Takes `length` (4 bytes, little-endian) and that many bytes from the front of `rest`: how the answer carries each
/// value. What is not there is empty.
pub fn take_counted<'a>(rest: &mut &'a [u8]) -> &'a [u8] {
    let Some((length, after)) = rest.split_first_chunk::<LENGTH_BYTES>() else { return &[] };
    let (bytes, after) = after.split_at(after.len().min(u32::from_le_bytes(*length) as usize));
    *rest = after;
    bytes
}

/// Appends `bytes` to `request` after their length, as [`take_counted`] reads them.
pub fn put_counted(request: &mut Vec<u8>, bytes: &[u8]) {
    request.extend_from_slice(&(bytes.len() as u32).to_le_bytes());
    request.extend_from_slice(bytes);
}

/// Appends a name to `request` after its length in 2 bytes; a name longer than that counts is cut, and is not found.
pub fn put_name(request: &mut Vec<u8>, name: &[u8]) {
    let name = &name[..name.len().min(usize::from(u16::MAX))];
    request.extend_from_slice(&(name.len() as u16).to_le_bytes());
    request.extend_from_slice(name);
}

#[cfg(test)]
#[path = "library_layout_tests.rs"]
mod tests;
