//! Array To Spreadsheet String and Spreadsheet String To Array (the former `cad` imports of the same names,
//! core/compiler/host-imports.mjs), computed inside the module (DT-120) by spreadsheet.rs. The compiler passes the
//! result's cell, the handles of the format, the array or text and the delimiter, the element type numbered as
//! SPREADSHEET_ELEMENTS of core/compiler/nodes/files.mjs, and the dimensions.

use alloc::vec::Vec;

use crate::format::Arg;
use crate::memory::{array_elements, block_bytes, new_array, string_array_cells, windows_rules, write_block};
use crate::spreadsheet::{Element, Value, array_to_text, rows_to_array, text_to_array, transposed};

/// SPREADSHEET_ELEMENTS, in its order: DBL, SGL, I8, I16, I32, I64, U8, U16, U32, U64, string.
#[derive(Clone, Copy)]
enum Stored {
    Double,
    Single,
    Integer { bits: u32, signed: bool },
    Text,
}

/// A cell, an element of an array of strings.
const CELL_BYTES: u32 = 4;

impl Stored {
    fn of(code: i32) -> Stored {
        const INTEGERS: [(u32, bool); 8] = [(8, true), (16, true), (32, true), (64, true), (8, false), (16, false), (32, false), (64, false)];
        match code {
            0 => Stored::Double,
            1 => Stored::Single,
            2..=9 => {
                let (bits, signed) = INTEGERS[(code - 2) as usize];
                Stored::Integer { bits, signed }
            }
            _ => Stored::Text,
        }
    }

    fn bytes(self) -> u32 {
        match self {
            Stored::Double => 8,
            Stored::Single => 4,
            Stored::Integer { bits, .. } => bits / 8,
            Stored::Text => CELL_BYTES,
        }
    }

    fn element(self) -> Element {
        match self {
            Stored::Double | Stored::Single => Element::Real,
            Stored::Integer { bits, signed } => Element::Integer { bits, signed },
            Stored::Text => Element::Text,
        }
    }

    /// The element at `address`, as the format takes it.
    unsafe fn read<'a>(self, address: usize) -> Arg<'a> {
        unsafe {
            match self {
                Stored::Double => Arg::Real(core::ptr::read_unaligned(address as *const f64)),
                Stored::Single => Arg::Real(f64::from(core::ptr::read_unaligned(address as *const f32))),
                Stored::Integer { bits, signed } => Arg::Integer { value: read_integer(address, bits, signed), bits, signed },
                Stored::Text => Arg::Text(block_bytes(address as u32)),
            }
        }
    }

    /// Writes `value` at `address`; a real into a SGL rounds to nearest.
    unsafe fn write(self, address: usize, value: Value) {
        unsafe {
            match (self, value) {
                (Stored::Double, Value::Real(real)) => core::ptr::write_unaligned(address as *mut f64, real),
                (Stored::Single, Value::Real(real)) => core::ptr::write_unaligned(address as *mut f32, real as f32),
                (Stored::Integer { bits, .. }, Value::Integer(integer)) => write_integer(address, bits, integer),
                (Stored::Text, Value::Text(text)) => write_block(address as u32, text),
                _ => {}
            }
        }
    }
}

unsafe fn read_integer(address: usize, bits: u32, signed: bool) -> i128 {
    unsafe {
        match (bits, signed) {
            (8, true) => i128::from(*(address as *const i8)),
            (16, true) => i128::from(core::ptr::read_unaligned(address as *const i16)),
            (32, true) => i128::from(core::ptr::read_unaligned(address as *const i32)),
            (64, true) => i128::from(core::ptr::read_unaligned(address as *const i64)),
            (8, false) => i128::from(*(address as *const u8)),
            (16, false) => i128::from(core::ptr::read_unaligned(address as *const u16)),
            (32, false) => i128::from(core::ptr::read_unaligned(address as *const u32)),
            _ => i128::from(core::ptr::read_unaligned(address as *const u64)),
        }
    }
}

/// The low `bits` of `integer` (already in its type's range) at `address`, little-endian.
unsafe fn write_integer(address: usize, bits: u32, integer: i128) {
    let bytes = (integer as u64).to_le_bytes();
    unsafe { core::ptr::copy_nonoverlapping(bytes.as_ptr(), address as *mut u8, (bits / 8) as usize) };
}

/// The size in each of `dimensions` and the elements of the array whose cell is `cell`, as the format takes them.
unsafe fn read_array<'a>(cell: u32, dimensions: usize, stored: Stored) -> (Vec<usize>, Vec<Arg<'a>>) {
    let (elements, sizes) = unsafe { array_elements(cell, dimensions) };
    let count: usize = sizes.iter().product();
    let args = (0..count).map(|index| unsafe { stored.read(elements + index * stored.bytes() as usize) }).collect();
    (sizes, args)
}

/// Writes `values` as an array of `sizes` into `cell`.
unsafe fn write_array<'a>(cell: u32, stored: Stored, sizes: &[usize], values: impl Iterator<Item = Value<'a>>) {
    let elements = unsafe { new_array(cell, sizes, stored.bytes(), matches!(stored, Stored::Text)) };
    for (index, value) in values.enumerate() {
        unsafe { stored.write(elements + index * stored.bytes() as usize, value) };
    }
}

/// The spreadsheet string of `args` in rows of `columns`, each row ending with the Run's end of line (CRLF on Windows'
/// rules, measured; LF on POSIX's, unverified). A time format (%t, %T) is not done yet: it traps the Run.
unsafe fn spreadsheet_text(format: u32, args: &[Arg], columns: usize, delimiter: u32) -> Vec<u8> {
    let end_of_line: &[u8] = if windows_rules() { b"\r\n" } else { b"\n" };
    match array_to_text(unsafe { block_bytes(format) }, args, columns, unsafe { block_bytes(delimiter) }, end_of_line) {
        Ok(text) => text,
        Err(_) => core::arch::wasm32::unreachable(),
    }
}

/// Array To Spreadsheet String.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_to_spreadsheet(cell: u32, format: u32, array: u32, delimiter: u32, element_code: i32, dimensions: i32) {
    let (sizes, args) = unsafe { read_array(array, dimensions as usize, Stored::of(element_code)) };
    let text = unsafe { spreadsheet_text(format, &args, sizes.last().copied().unwrap_or(0), delimiter) };
    unsafe { write_block(cell, &text) };
}

/// Spreadsheet String To Array.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn spreadsheet_to_array(cell: u32, format: u32, text: u32, delimiter: u32, element_code: i32, dimensions: i32) {
    let stored = Stored::of(element_code);
    let (sizes, values) = text_to_array(unsafe { block_bytes(format) }, unsafe { block_bytes(text) }, unsafe { block_bytes(delimiter) }, dimensions as usize, stored.element());
    unsafe { write_array(cell, stored, &sizes, values.into_iter()) };
}

// ——— Write and Read Delimited Spreadsheet: the text inside, the file an import (core/runtime/file-io.mjs) ———

/// Write Delimited Spreadsheet's text into `cell`: the 1D data when wired and not empty, as one row (one column when
/// transposed), else the 2D data, transposed if asked (measured). An integer is formatted as an I64, the instance
/// LabVIEW uses for every integer type. Gives the element type of the data written, for the import's error source.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn delimited_text(cell: u32, format: u32, two_d: u32, two_d_wired: i32, two_d_element: i32, one_d: u32, one_d_wired: i32, one_d_element: i32, transpose: i32, delimiter: u32) -> i32 {
    let (_, one) = if one_d_wired != 0 { unsafe { read_array(one_d, 1, Stored::of(one_d_element)) } } else { (Vec::new(), Vec::new()) };
    let (element_code, rows, columns, args) = if !one.is_empty() {
        let count = one.len();
        let (rows, columns) = if transpose != 0 { (count, 1) } else { (1, count) };
        (one_d_element, rows, columns, one)
    } else {
        let (sizes, args) = if two_d_wired != 0 { unsafe { read_array(two_d, 2, Stored::of(two_d_element)) } } else { (alloc::vec![0, 0], Vec::new()) };
        let (rows, columns) = (sizes[0], sizes[1]);
        if transpose != 0 { (two_d_element, columns, rows, transposed(rows, columns, &args)) } else { (two_d_element, rows, columns, args) }
    };
    let as_i64: Vec<Arg> = args.into_iter().map(|arg| match arg {
        Arg::Integer { value, .. } => Arg::Integer { value, bits: 64, signed: true },
        other => other,
    }).collect();
    debug_assert_eq!(rows * columns, as_i64.len());
    let text = unsafe { spreadsheet_text(format, &as_i64, columns, delimiter) };
    unsafe { write_block(cell, &text) };
    element_code
}

/// Read Delimited Spreadsheet's arrays from the rows its import read from the file (a 1D array of strings in
/// `rows_cell`): all rows into `all_rows_cell`, transposed if asked, and the first of them into `first_row_cell`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn delimited_rows_to_array(all_rows_cell: u32, first_row_cell: u32, format: u32, rows_cell: u32, delimiter: u32, transpose: i32, element_code: i32) {
    let stored = Stored::of(element_code);
    let rows: Vec<&[u8]> = unsafe { string_array_cells(rows_cell) }.map(|cell| unsafe { block_bytes(cell) }).collect();
    let (sizes, values) = rows_to_array(unsafe { block_bytes(format) }, &rows, unsafe { block_bytes(delimiter) }, stored.element());
    let (sizes, values) = if transpose != 0 { (alloc::vec![sizes[1], sizes[0]], transposed(sizes[0], sizes[1], &values)) } else { (sizes, values) };
    let first_row = if sizes[0] == 0 { 0 } else { sizes[1] };
    unsafe {
        write_array(all_rows_cell, stored, &sizes, values.iter().copied());
        write_array(first_row_cell, stored, &[first_row], values[..first_row].iter().copied());
    }
}
