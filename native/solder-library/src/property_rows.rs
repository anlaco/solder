//! The rows of a Property Node (DT-072, DT-143), as core/compiler/nodes/property-node.ts lays them out: a table that
//! says what each row is, and a record for each with its value (core/compiler/nodes/host-rows.ts). The rules every
//! class shares are here: LabVIEW's, measured in labview-captures/reports/2026-10-30-panel-property-node-behavior.md
//! and 2026-10-26-visa-property-node-behavior.md.

use alloc::vec::Vec;

use crate::error_out::source_of;
use crate::memory::{array_elements, block_bytes, write_block};

const FUNCTION_NAME: &[u8] = b"Property Node";

// A row of the table: its property's name (a string's cell), its number, whether it writes, and its value's kind.
const TABLE_ROW_BYTES: u32 = 16;
const TABLE_PROPERTY: u32 = 4;
const TABLE_WRITES: u32 = 8;
const TABLE_KIND: u32 = 12;

// A row's record: a string read goes to the cell the bits word names, any other value into the record.
const RECORD_BYTES: u32 = 16;
const RECORD_BITS: u32 = 4;
const RECORD_VALUE: u32 = 8;

/// The kinds of value whose default is not eight zero bytes in the record: `ROW_KIND` of host-rows.ts.
const KIND_STRING: u32 = 4;
const KIND_CLUSTER: u32 = 5;

fn word(address: u32) -> u32 {
    unsafe { *(address as usize as *const u32) }
}

/// A Property Node's rows: the cell of its table and the address of its records.
#[derive(Clone, Copy)]
pub struct Rows {
    table: u32,
    records: u32,
    pub count: usize,
}

/// One row.
#[derive(Clone, Copy)]
pub struct Row {
    entry: u32,
    record: u32,
}

impl Rows {
    pub fn new(table_cell: u32, records: u32) -> Rows {
        let (table, sizes) = unsafe { array_elements(table_cell, 1) };
        Rows { table: table as u32, records, count: sizes[0] / (TABLE_ROW_BYTES as usize / 4) }
    }
    pub fn row(self, index: usize) -> Row {
        Row { entry: self.table + index as u32 * TABLE_ROW_BYTES, record: self.records + index as u32 * RECORD_BYTES }
    }
    /// The rows from `first` on do not run: those that read give their type's default.
    pub fn give_defaults(self, first: usize) {
        (first..self.count).for_each(|index| self.row(index).give_default());
    }
}

impl Row {
    pub fn property(self) -> u32 {
        word(self.entry + TABLE_PROPERTY)
    }
    pub fn writes(self) -> bool {
        word(self.entry + TABLE_WRITES) != 0
    }
    /// The property's name, as an error's source gives it.
    pub fn name<'a>(self) -> &'a [u8] {
        unsafe { block_bytes(word(self.entry)) }
    }

    pub fn give_default(self) {
        if self.writes() {
            return;
        }
        match word(self.entry + TABLE_KIND) {
            KIND_STRING => self.set_string(b""),
            KIND_CLUSTER => self.set_pair(0, 0),
            _ => self.set_bits(0),
        }
    }

    /// The value's eight bytes: an integer as an I64, a float as an F64.
    pub fn bits(self) -> i64 {
        unsafe { *((self.record + RECORD_VALUE) as usize as *const i64) }
    }
    pub fn set_bits(self, bits: i64) {
        unsafe { *((self.record + RECORD_VALUE) as usize as *mut i64) = bits };
    }
    pub fn boolean(self) -> bool {
        word(self.record + RECORD_VALUE) != 0
    }
    /// A Boolean, an I32 in the record; the bytes after it are not read.
    pub fn set_boolean(self, value: bool) {
        self.set_bits(i64::from(value));
    }
    pub fn is_boolean(self) -> bool {
        const KIND_BOOLEAN: u32 = 3;
        word(self.entry + TABLE_KIND) == KIND_BOOLEAN
    }
    /// The bytes of the string a write row carries.
    pub fn string<'a>(self) -> &'a [u8] {
        unsafe { block_bytes(self.written_cell()) }
    }
    pub fn set_string(self, bytes: &[u8]) {
        unsafe { write_block(self.read_cell(), bytes) };
    }
    /// The cell of the string, or of the flat bytes, that a write row carries.
    pub fn written_cell(self) -> u32 {
        word(self.record + RECORD_VALUE)
    }
    /// The cell where a read row's string, or its flat bytes, go.
    pub fn read_cell(self) -> u32 {
        word(self.record + RECORD_BITS)
    }
    /// The two words of a cluster (Position: Left, Top; Bounds: Width, Height), which goes by address.
    pub fn pair(self) -> (u32, u32) {
        let cluster = word(self.record + RECORD_VALUE);
        (word(cluster), word(cluster + 4))
    }
    pub fn set_pair(self, first: u32, second: u32) {
        let cluster = word(self.record + RECORD_VALUE) as usize;
        unsafe {
            *(cluster as *mut u32) = first;
            *((cluster + 4) as *mut u32) = second;
        }
    }
}

/// The source of an error about the row at `index`, or about the whole node when there is none.
pub fn error_source(index: Option<usize>, chain_index: i32) -> Vec<u8> {
    unsafe { source_of(FUNCTION_NAME, index.map(|index| index + 1), chain_index) }
}
