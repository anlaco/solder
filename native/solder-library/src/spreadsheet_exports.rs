//! Array To Spreadsheet String and Spreadsheet String To Array (the former `cad` imports of the same names,
//! core/compiler/host-imports.mjs), computed inside the module (DT-120) by spreadsheet.rs. The compiler passes the
//! result's cell, the handles of the format, the array or text and the delimiter, the element type numbered as
//! SPREADSHEET_ELEMENTS of core/compiler/nodes/files.mjs, and the dimensions.

use alloc::vec::Vec;

use crate::format::Arg;
use crate::memory::{array_elements, block_bytes, new_array, windows_rules, write_block};
use crate::spreadsheet::{Element, Value, array_to_text, text_to_array};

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

/// Array To Spreadsheet String. A time format (%t, %T) is not done yet: it traps the Run.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn array_to_spreadsheet(cell: u32, format: u32, array: u32, delimiter: u32, element_code: i32, dimensions: i32) {
    let stored = Stored::of(element_code);
    let (elements, sizes) = unsafe { array_elements(array, dimensions as usize) };
    let count: usize = sizes.iter().product();
    let args: Vec<Arg> = (0..count).map(|index| unsafe { stored.read(elements + index * stored.bytes() as usize) }).collect();
    let end_of_line: &[u8] = if windows_rules() { b"\r\n" } else { b"\n" };
    let columns = sizes.last().copied().unwrap_or(0);
    let Ok(text) = array_to_text(unsafe { block_bytes(format) }, &args, columns, unsafe { block_bytes(delimiter) }, end_of_line) else {
        core::arch::wasm32::unreachable()
    };
    unsafe { write_block(cell, &text) };
}

/// Spreadsheet String To Array.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn spreadsheet_to_array(cell: u32, format: u32, text: u32, delimiter: u32, element_code: i32, dimensions: i32) {
    let stored = Stored::of(element_code);
    let (sizes, values) = text_to_array(unsafe { block_bytes(format) }, unsafe { block_bytes(text) }, unsafe { block_bytes(delimiter) }, dimensions as usize, stored.element());
    let elements = unsafe { new_array(cell, &sizes, stored.bytes(), matches!(stored, Stored::Text)) };
    for (index, value) in values.into_iter().enumerate() {
        unsafe { stored.write(elements + index * stored.bytes() as usize, value) };
    }
}
