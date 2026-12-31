//! The request record of a file function (DT-125): a place of the node where the function's steps keep their state, the
//! request the clump parks on and the answer the host writes back. A request goes to the disk (`io.file_request`) or to
//! the user (`io.file_dialog_request`), each its own import (DT-142), answered by core/runtime/file-requests.mjs and, on
//! wasmtime, the disk by native/solder-engine/src/native_files.rs. The layout is shared with the hosts:
//! `REQUEST_RECORD_BYTES` in core/compiler/nodes/files.ts.

use alloc::vec::Vec;

use crate::memory::{block_bytes, write_block, write_string_array};

/// The record's bytes: core/compiler/nodes/files.ts `REQUEST_RECORD_BYTES`.
pub const RECORD_BYTES: usize = 148;
/// How many inputs of its node a function keeps in the record.
pub const INPUT_SLOTS: usize = 16;

const STAGE: usize = 0;
const SUB_STAGE: usize = 4;
const REQUEST: usize = 8;
const REQUEST_REFNUM: usize = 12;
const REQUEST_NUMBER: usize = 16;
const REQUEST_SECOND_NUMBER: usize = 20;
const REQUEST_COUNT: usize = 24;
const TEXT_IN: usize = 32;
const TEXT_OUT: usize = 36;
const PROMPT: usize = 40;
const ANSWER_ERROR: usize = 44;
const ANSWER_REFNUM: usize = 48;
const ANSWER_BOOLEAN: usize = 52;
const ANSWER_SIZE: usize = 56;
const HAS_FILE_TEXT: usize = 64;
/// A cell of the record's own: the name of the file the function works on, as the system writes it.
const NAME_CELL: usize = 68;
const OPENED_REFNUM: usize = 72;
const CANCELLED: usize = 76;
const INPUTS: usize = 80;
/// A cell of the record's own: Read Lines' answer, its lines packed in one block (DT-142 §3).
const LINES_CELL: usize = 144;
/// A packed line's length before its bytes.
const LINE_LENGTH_BYTES: usize = 4;

/// What the host is asked to do, numbered as core/runtime/file-requests.mjs reads them.
#[derive(Clone, Copy)]
#[repr(u32)]
pub enum Request {
    /// Open the file named in `text in` with the operation `number` and the access `second number`: error, refnum.
    Open = 1,
    /// Close `refnum`: error, and the file's name into `text out`.
    Close = 2,
    /// Write the string in `text in` at `refnum`'s position, converting the ends of line if `number`: error.
    Write = 3,
    /// Write the array of strings in `text in` as lines, converting if `number`: error.
    WriteLines = 4,
    /// Read `count` bytes (all for -1) into `text out`, converting if `number`: error.
    Read = 5,
    /// Read the next line into `text out`, converting if `number`: error.
    ReadLine = 6,
    /// Read `count` lines (all for -1): error, and the lines packed into the record's lines cell (DT-142 §3).
    ReadLines = 7,
    /// The size of `refnum`: error, size.
    Size = 8,
    /// Move `refnum`'s position to its end: error.
    MoveToEnd = 9,
    /// Delete the file or folder named in `text in`, with what it holds if `number`: error.
    Delete = 10,
    /// The name of the open `refnum` into `text out`, empty when it is not open.
    Name = 11,
    /// Ask with the dialog of function `number` (and Open's operation `second number`), titled by `prompt` when it is
    /// not 0: the Boolean whether a file was chosen, its name into `text out`.
    Choose = 12,
    /// Ask whether to replace the file named in `text in`: the Boolean.
    ConfirmReplace = 13,
    /// Ask whether to delete the file named in `text in`, with `prompt` when it is not 0: the Boolean.
    ConfirmDelete = 14,
    /// Show File Dialog: its selection `number`, its existence `second number`, several items if `refnum`, `prompt`,
    /// the start's system name in the record's name (empty for none), and at `text in` the addresses of four cells: the
    /// default name, the pattern, the pattern label and the button label. The answer: error 43 for a Cancel, else the
    /// Boolean whether the item exists and the names into `text out`, one as a string or several as an array.
    FileDialog = 15,
}

/// What a step answers its clump: done, a request to the disk waits in the record, or a question to the user does
/// (DT-142 §2; core/compiler/nodes/request-steps.ts).
pub const DONE: i32 = 0;
pub const REQUEST_WAITS: i32 = 1;
pub const USER_WAITS: i32 = 2;



/// The request record at an address of the Run's memory.
#[derive(Clone, Copy)]
pub struct Record(pub u32);

impl Record {
    fn address(self, offset: usize) -> usize {
        self.0 as usize + offset
    }
    fn get(self, offset: usize) -> u32 {
        unsafe { *(self.address(offset) as *const u32) }
    }
    fn set(self, offset: usize, value: u32) {
        unsafe { *(self.address(offset) as *mut u32) = value }
    }

    pub fn stage(self) -> u32 {
        self.get(STAGE)
    }
    pub fn set_stage(self, stage: u32) {
        self.set(STAGE, stage)
    }
    pub fn sub_stage(self) -> u32 {
        self.get(SUB_STAGE)
    }
    pub fn set_sub_stage(self, stage: u32) {
        self.set(SUB_STAGE, stage)
    }

    /// Where the record keeps input `index`.
    pub fn input_address(self, index: usize) -> u32 {
        self.address(INPUTS + 4 * index) as u32
    }
    /// The node's input `index` that the function kept.
    pub fn input(self, index: usize) -> u32 {
        self.get(INPUTS + 4 * index)
    }
    /// Keeps `value` in the record's input slot `index`, for a function's own use between steps.
    pub fn keep_input(self, index: usize, value: u32) {
        self.set(INPUTS + 4 * index, value);
    }
    pub fn keep_inputs(self, inputs: &[u32]) {
        for (index, &input) in inputs.iter().take(INPUT_SLOTS).enumerate() {
            self.set(INPUTS + 4 * index, input);
        }
    }

    /// Asks the host for `request`; the fields it reads are set by the caller first. Answers what the step waits for.
    pub fn ask(self, request: Request) -> i32 {
        self.set(REQUEST, request as u32);
        self.waiting()
    }
    /// What a step that asked waits for: the disk or the user, by the request it left in the record.
    pub fn waiting(self) -> i32 {
        let asks_the_user = (Request::Choose as u32..=Request::FileDialog as u32).contains(&self.get(REQUEST));
        if asks_the_user { USER_WAITS } else { REQUEST_WAITS }
    }
    /// The record's own cell for Read Lines' packed answer.
    pub fn lines_cell(self) -> u32 {
        self.address(LINES_CELL) as u32
    }
    /// Makes the lines the host packed into the lines cell the array of strings of `cell`.
    pub fn unpack_lines_into(self, cell: u32) {
        let packed = unsafe { block_bytes(self.lines_cell()) };
        let lines = packed_lines(packed);
        unsafe { write_string_array(cell, lines.into_iter()) };
    }
    pub fn set_refnum(self, refnum: u32) {
        self.set(REQUEST_REFNUM, refnum)
    }
    pub fn set_number(self, number: u32) {
        self.set(REQUEST_NUMBER, number)
    }
    pub fn set_second_number(self, number: u32) {
        self.set(REQUEST_SECOND_NUMBER, number)
    }
    pub fn set_count(self, count: i64) {
        unsafe { core::ptr::write_unaligned(self.address(REQUEST_COUNT) as *mut i64, count) }
    }
    /// The cell whose string or array the request takes.
    pub fn set_text_in(self, cell: u32) {
        self.set(TEXT_IN, cell)
    }
    /// The cell the host writes the request's text or array into.
    pub fn set_text_out(self, cell: u32) {
        self.set(TEXT_OUT, cell)
    }
    /// The cell of a prompt, 0 for none.
    pub fn set_prompt(self, cell: u32) {
        self.set(PROMPT, cell)
    }

    pub fn answer_error(self) -> i32 {
        self.get(ANSWER_ERROR) as i32
    }
    pub fn answer_refnum(self) -> u32 {
        self.get(ANSWER_REFNUM)
    }
    pub fn answer_boolean(self) -> bool {
        self.get(ANSWER_BOOLEAN) != 0
    }
    pub fn answer_size(self) -> i64 {
        unsafe { core::ptr::read_unaligned(self.address(ANSWER_SIZE) as *const i64) }
    }

    /// The record's own cell for the name of the file the function works on.
    pub fn name_cell(self) -> u32 {
        self.address(NAME_CELL) as u32
    }
    pub fn name(self) -> &'static [u8] {
        unsafe { block_bytes(self.name_cell()) }
    }
    pub fn set_name(self, name: &[u8]) {
        unsafe { write_block(self.name_cell(), name) }
    }

    /// The file an error's source names after a line break, or none (`set_name` holds it).
    pub fn has_file_text(self) -> bool {
        self.get(HAS_FILE_TEXT) != 0
    }
    pub fn set_has_file_text(self, has: bool) {
        self.set(HAS_FILE_TEXT, u32::from(has))
    }
    pub fn opened_refnum(self) -> u32 {
        self.get(OPENED_REFNUM)
    }
    pub fn set_opened_refnum(self, refnum: u32) {
        self.set(OPENED_REFNUM, refnum)
    }
    pub fn cancelled(self) -> bool {
        self.get(CANCELLED) != 0
    }
    pub fn set_cancelled(self, cancelled: bool) {
        self.set(CANCELLED, u32::from(cancelled))
    }
}

/// Writes a 32-bit output of the node, a refnum or a Boolean, at its place.
pub fn put_word(place: u32, value: u32) {
    unsafe { *(place as usize as *mut u32) = value }
}

/// Writes an I64 output of the node at its place.
pub fn put_i64(place: u32, value: i64) {
    unsafe { core::ptr::write_unaligned(place as usize as *mut i64, value) }
}

/// The lines of a packed answer: each its length (4 bytes, little-endian) and its bytes; a cut tail is left out.
pub fn packed_lines(mut packed: &[u8]) -> Vec<&[u8]> {
    let mut lines = Vec::new();
    while packed.len() >= LINE_LENGTH_BYTES {
        let length = u32::from_le_bytes([packed[0], packed[1], packed[2], packed[3]]) as usize;
        let Some(line) = packed.get(LINE_LENGTH_BYTES..LINE_LENGTH_BYTES + length) else { break };
        lines.push(line);
        packed = &packed[LINE_LENGTH_BYTES + length..];
    }
    lines
}
