//! Format Into String and Scan From String (the former `cad` imports `formatear` and `escanear`,
//! core/compiler/host-imports.mjs), computed inside the module (DT-120) by format_into.rs and scan.rs. Their values go
//! through row records (core/compiler/nodes/host-rows.mjs): FORMAT_ROW_BYTES each, the kind (I32) at 0, the bits (I32)
//! at 4 —for a string output of Scan From String, the cell it is written into— and the value at 8: an F64, an I64, a
//! Boolean's I32 or a string's handle. With an error in, nothing is done: the error passes, the result is empty and
//! each output keeps its default (measured).

use alloc::vec::Vec;

use crate::error_out::{has_error, pass_on, raise};
use crate::format::Arg;
use crate::format_into::{RowKind, format_into_string};
use crate::memory::{block_bytes, system_separator, write_block};
use crate::scan::{Output, scan_from_string};

const ROW_BYTES: usize = 16;
const BITS: usize = 4;
const VALUE: usize = 8;
/// The kinds of row, numbered as host-rows.mjs writes them.
const FLOAT: u32 = 0;
const SIGNED: u32 = 1;
const UNSIGNED: u32 = 2;
const BOOLEAN: u32 = 3;

/// A row of the buffer at `rows`.
struct Row {
    record: usize,
}

impl Row {
    unsafe fn at(rows: u32, index: usize) -> Row {
        Row { record: rows as usize + index * ROW_BYTES }
    }

    unsafe fn word(&self, offset: usize) -> u32 {
        unsafe { *((self.record + offset) as *const u32) }
    }

    /// The row's value, as a scan's output and its default.
    unsafe fn read<'a>(&self) -> Output<'a> {
        let bits = unsafe { self.word(BITS) };
        let value = self.record + VALUE;
        unsafe {
            match self.word(0) {
                FLOAT => Output::Real(core::ptr::read_unaligned(value as *const f64)),
                SIGNED => Output::Integer { value: i128::from(core::ptr::read_unaligned(value as *const i64)), bits, signed: true },
                UNSIGNED => Output::Integer { value: i128::from(core::ptr::read_unaligned(value as *const u64) & low_mask(bits)), bits, signed: false },
                BOOLEAN => Output::Boolean(*(value as *const u32) != 0),
                _ => Output::Text(block_bytes(*(value as *const u32))),
            }
        }
    }

    /// Writes `output` back: a number into the record, a string into its output's cell.
    unsafe fn write(&self, output: Output) {
        let value = self.record + VALUE;
        unsafe {
            match output {
                Output::Real(real) => core::ptr::write_unaligned(value as *mut f64, real),
                Output::Integer { value: integer, .. } => core::ptr::write_unaligned(value as *mut i64, integer as i64),
                Output::Boolean(boolean) => *(value as *mut u32) = u32::from(boolean),
                Output::Text(text) => write_block(self.word(BITS), text),
            }
        }
    }
}

const fn low_mask(bits: u32) -> u64 {
    if bits >= 64 { u64::MAX } else { (1u64 << bits) - 1 }
}

fn as_arg(output: Output) -> (Arg, RowKind) {
    match output {
        Output::Real(real) => (Arg::Real(real), RowKind::Real),
        Output::Integer { value, bits, signed } => (Arg::Integer { value, bits, signed }, RowKind::Integer),
        Output::Boolean(boolean) => (Arg::Boolean(boolean), RowKind::Other),
        Output::Text(text) => (Arg::Text(text), RowKind::Other),
    }
}

/// The system's decimal separator, in UTF-8.
fn separator_bytes(buffer: &mut [u8; 4]) -> &[u8] {
    system_separator().encode_utf8(buffer).as_bytes()
}

unsafe fn read_rows<'a>(rows: u32, count: i32) -> Vec<Output<'a>> {
    (0..count.max(0) as usize).map(|index| unsafe { Row::at(rows, index).read() }).collect()
}

/// Format Into String: the text into `cell`, its error cluster into `error_out`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn format_into_string_rows(cell: u32, format: u32, initial: u32, rows: u32, count: i32, error_in: u32, error_out: u32, function_name: u32, chain_index: i32) {
    if unsafe { has_error(error_in) } {
        unsafe {
            write_block(cell, b"");
            pass_on(error_out, error_in);
        }
        return;
    }
    let (args, kinds): (Vec<Arg>, Vec<RowKind>) = unsafe { read_rows(rows, count) }.into_iter().map(as_arg).unzip();
    let mut buffer = [0; 4];
    let result = format_into_string(unsafe { block_bytes(format) }, unsafe { block_bytes(initial) }, &args, &kinds, separator_bytes(&mut buffer));
    unsafe {
        match result {
            Ok(text) => {
                write_block(cell, &text);
                pass_on(error_out, error_in);
            }
            Err(error) => {
                write_block(cell, b"");
                raise(error_out, error.code, function_name, error.arg, chain_index);
            }
        }
    }
}

/// Scan From String: the outputs into their rows, the remaining string into `cell`, its error cluster into
/// `error_out`; gives the offset past the scan, in bytes.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn scan_from_string_rows(cell: u32, input: u32, format: u32, location: u32, rows: u32, count: i32, error_in: u32, error_out: u32, function_name: u32, chain_index: i32) -> i32 {
    let defaults = unsafe { read_rows(rows, count) };
    let input = unsafe { block_bytes(input) };
    let write_outputs = |values: &[Output]| {
        for (index, &value) in values.iter().enumerate() {
            unsafe { Row::at(rows, index).write(value) };
        }
    };
    if unsafe { has_error(error_in) } {
        write_outputs(&defaults);
        unsafe {
            write_block(cell, b"");
            pass_on(error_out, error_in);
        }
        return 0;
    }
    let mut buffer = [0; 4];
    let scanned = scan_from_string(input, unsafe { block_bytes(format) }, location as usize, &defaults, separator_bytes(&mut buffer));
    write_outputs(&scanned.values);
    unsafe {
        write_block(cell, &input[scanned.position..]);
        match scanned.error {
            Some(error) => raise(error_out, error.code, function_name, error.arg, chain_index),
            None => pass_on(error_out, error_in),
        }
    }
    scanned.position as i32
}
