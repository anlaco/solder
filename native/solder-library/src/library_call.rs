//! The Call Library Function Node (DT-080), computed inside the module (DT-144) as the JavaScript host did before:
//! the node calls `library_call_begin`, which writes the call into its request block, encoded as it travels, and once
//! the host has made it (`io.library_request`) `library_call_step`, which reads the answer block. The host understands
//! nothing of the node: the encoding is native/solder-io/src/library_request.rs's.
//!
//! Measured (labview-captures/reports/2026-11-06-clfn-run.md): a path wired on the diagram that names no library is 7, a
//! file that is not one 12, a library without the function 15, all with the source "Call Library Function Node in
//! <OVI>" and a return value of 0; an empty path calls nothing and gives no error. With an error in, nothing is called,
//! the return is 0, each output is its input and the error passes; a warning calls and passes too
//! (labview-captures/reports/2026-11-14-clfn-error-in.md).

use alloc::vec::Vec;

use crate::error_out::{has_error, pass_on, source_of, write};
use crate::file_common::{system_name_of, NOT_A_PATH_TEXT};
use crate::file_record::{put_i64, put_word};
use crate::library_layout::{
    array_block, array_of_block, c_string_buffer, number_as_size, number_bytes, number_record_bits, number_size, pascal_string_buffer, put_counted, put_name, string_block,
    take_counted, text_of_c_string, text_of_pascal_string, text_of_string_block,
};
use crate::memory::{array_elements, block_bytes, new_array, write_block};
use crate::paths;

const FUNCTION_NAME: &[u8] = b"Call Library Function Node";
const DONE: i32 = 0;
const REQUEST_WAITS: i32 = 1;

// The node's request record (`LIBRARY_RECORD` in core/compiler/nodes/call-library.ts): the block the host reads, the
// one it answers into, and what the step needs of the begin's arguments.
const REQUEST_CELL: u32 = 0;
const ANSWER_CELL: u32 = 4;
const TABLE: u32 = 8;
const RECORDS: u32 = 12;
const ERROR_IN: u32 = 16;
const ERROR_OUT: u32 = 20;
const CHAIN: u32 = 24;

// The node's table, as core/compiler/nodes/call-library.ts writes it: a header and a row per parameter, in I32s.
const HEADER_WORDS: usize = 4;
const HEADER_LIBRARY: usize = 0;
const HEADER_FUNCTION: usize = 1;
const HEADER_RETURN_KIND: usize = 2;
const HEADER_FLAGS: usize = 3;
const PARAMETER_WORDS: usize = 4;
const PARAMETER_PASSING: usize = 0;
const PARAMETER_NUMBER_KIND: usize = 1;
const PARAMETER_MINIMUM_SIZE: usize = 2;
const PARAMETER_DIMENSIONS: usize = 3;

/// The flags of the call the host reads (Run in UI thread); the others are the node's alone.
const FLAGS_SENT: u32 = 1;
const FLAG_PATH_ON_DIAGRAM: u32 = 2;

// A value's record (core/compiler/nodes/host-rows.ts): a number, or the cell or address that came in, in the value; the
// cell or address of the output in the bits word.
const RECORD_BYTES: u32 = 16;
const RECORD_OUTPUT: u32 = 4;
const RECORD_VALUE: u32 = 8;

// How the request says an argument goes, after the kinds of number (library_request.rs `argument`).
const BUFFER: u8 = 10;
const HANDLE: u8 = 11;
const HANDLE_POINTER: u8 = 12;
const TASK_RECORD_CELL: u8 = 13;
const TASK_OBJECT: u8 = 14;
/// The return kinds after the numbers.
const RETURNS_NOTHING: u8 = 20;
const FIRST_STRING_RETURN: u8 = 21;

// A DAQ task in memory (`DAQ_TASK_LAYOUT` of core/model/daq-name.ts): its name's cell, its number, its record's address.
const TASK_NUMBER: u32 = 4;
const TASK_RECORD: u32 = 8;
/// The task the host answers: its record's address in 8 bytes, its number in 4, and its name.
const TASK_ANSWER_NAME: usize = 12;

/// The code when the answer has no status: the host failed, as when the library ends the process (DT-080 §2).
const EXTERNAL_CODE_EXCEPTION: i32 = 1097;

/// How a parameter goes to the function: `PASSING` in core/compiler/nodes/call-library.ts.
#[derive(Clone, Copy, PartialEq)]
enum Passing {
    Value,
    Pointer,
    CString,
    PascalString,
    StringHandle,
    StringHandlePointer,
    ArrayData,
    ArrayHandle,
    ArrayHandlePointer,
    TaskRecordCell,
    TaskObject,
}

const PASSINGS: [Passing; 11] = [
    Passing::Value, Passing::Pointer, Passing::CString, Passing::PascalString, Passing::StringHandle, Passing::StringHandlePointer,
    Passing::ArrayData, Passing::ArrayHandle, Passing::ArrayHandlePointer, Passing::TaskRecordCell, Passing::TaskObject,
];

fn word(address: u32) -> u32 {
    unsafe { *(address as usize as *const u32) }
}

/// The node: its table and the records of its values.
struct Node<'a> {
    table: &'a [u32],
    records: u32,
}

/// One parameter and its value's record.
struct Parameter<'a> {
    node: &'a Node<'a>,
    row: &'a [u32],
    record: u32,
}

impl Node<'_> {
    fn new(table_cell: u32, records: u32) -> Self {
        let (words, sizes) = unsafe { array_elements(table_cell, 1) };
        Node { table: unsafe { core::slice::from_raw_parts(words as *const u32, sizes[0]) }, records }
    }
    fn return_kind(&self) -> u8 {
        self.table[HEADER_RETURN_KIND] as u8
    }
    fn parameter(&self, index: usize) -> Parameter<'_> {
        let start = HEADER_WORDS + PARAMETER_WORDS * index;
        // Record 0 is the return value's.
        Parameter { node: self, row: &self.table[start..start + PARAMETER_WORDS], record: self.records + RECORD_BYTES * (index as u32 + 1) }
    }
    fn parameters(&self) -> impl ExactSizeIterator<Item = Parameter<'_>> {
        (0..(self.table.len() - HEADER_WORDS) / PARAMETER_WORDS).map(|index| self.parameter(index))
    }

    /// The call of `library`, encoded as the host makes it.
    fn request(&self, library: &[u8]) -> Vec<u8> {
        let mut request = Vec::new();
        put_name(&mut request, library);
        put_name(&mut request, unsafe { block_bytes(self.table[HEADER_FUNCTION]) });
        request.push(self.return_kind());
        request.push((self.table[HEADER_FLAGS] & FLAGS_SENT) as u8);
        request.extend_from_slice(&(self.parameters().len() as u16).to_le_bytes());
        for parameter in self.parameters() {
            let (kind, bytes) = parameter.argument();
            request.push(kind);
            put_counted(&mut request, &bytes);
        }
        request
    }

    fn give_return(&self, bytes: &[u8]) {
        match self.return_kind() {
            RETURNS_NOTHING => {}
            kind if kind >= FIRST_STRING_RETURN => unsafe { write_block(word(self.records + RECORD_OUTPUT), bytes) },
            kind => put_i64(self.records + RECORD_VALUE, number_record_bits(kind, bytes)),
        }
    }

    /// The outputs of a call: the return value and what the function left in each argument, as the answer carries them.
    fn give_outputs(&self, mut answered: &[u8]) {
        self.give_return(take_counted(&mut answered));
        self.parameters().for_each(|parameter| parameter.give_output(take_counted(&mut answered)));
    }

    /// The outputs when no call is made: the return value 0, and each parameter's output what came in.
    fn give_untouched(&self) {
        self.give_return(&[]);
        self.parameters().for_each(|parameter| parameter.pass_through());
    }
}

impl Parameter<'_> {
    fn passing(&self) -> Passing {
        PASSINGS[self.row[PARAMETER_PASSING] as usize]
    }
    fn number_kind(&self) -> u8 {
        self.row[PARAMETER_NUMBER_KIND] as u8
    }
    fn dimensions(&self) -> usize {
        self.row[PARAMETER_DIMENSIONS] as usize
    }
    fn number(&self) -> i64 {
        unsafe { *((self.record + RECORD_VALUE) as usize as *const i64) }
    }
    /// The cell of the string or array that came in, or the address of the task.
    fn incoming(&self) -> u32 {
        word(self.record + RECORD_VALUE)
    }
    fn output(&self) -> u32 {
        word(self.record + RECORD_OUTPUT)
    }
    fn text(&self) -> &[u8] {
        unsafe { block_bytes(self.incoming()) }
    }
    /// The array that came in: its sizes and its elements' bytes, which memory keeps as C does.
    fn array(&self) -> (Vec<usize>, &[u8]) {
        let (elements, sizes) = unsafe { array_elements(self.incoming(), self.dimensions()) };
        let length = sizes.iter().product::<usize>() * number_size(self.number_kind());
        let bytes = if length == 0 { &[][..] } else { unsafe { core::slice::from_raw_parts(elements as *const u8, length) } };
        (sizes, bytes)
    }
    /// The bytes another parameter says this one's buffer has at least; 0 with no Minimum size.
    fn minimum_size(&self) -> usize {
        match self.row[PARAMETER_MINIMUM_SIZE] {
            u32::MAX => 0,
            index => {
                let size = self.node.parameter(index as usize);
                number_as_size(size.number_kind(), size.number())
            }
        }
    }

    /// The argument the parameter gives the function: its kind in the request, and its bytes. A pointer to a handle of
    /// an empty value carries none, a null handle, as LabVIEW passes an empty string or array (measured 2026-11-12,
    /// labview-captures/reports/2026-11-12-clfn-handle-pointers.md; an array of 0 × 3, unverified).
    fn argument(&self) -> (u8, Vec<u8>) {
        let kind = self.number_kind();
        match self.passing() {
            Passing::Value => (kind, number_bytes(kind, self.number())),
            Passing::Pointer => (BUFFER, number_bytes(kind, self.number())),
            Passing::CString => (BUFFER, c_string_buffer(self.text(), self.minimum_size())),
            Passing::PascalString => (BUFFER, pascal_string_buffer(self.text())),
            Passing::StringHandle => (HANDLE, string_block(self.text())),
            Passing::StringHandlePointer => (HANDLE_POINTER, if self.text().is_empty() { Vec::new() } else { string_block(self.text()) }),
            Passing::ArrayData => (BUFFER, self.array().1.to_vec()),
            Passing::ArrayHandle => (HANDLE, self.array_as_block()),
            Passing::ArrayHandlePointer => (HANDLE_POINTER, if self.array().1.is_empty() { Vec::new() } else { self.array_as_block() }),
            Passing::TaskRecordCell => (TASK_RECORD_CELL, self.task_record()),
            Passing::TaskObject => (TASK_OBJECT, self.task_record()),
        }
    }
    fn array_as_block(&self) -> Vec<u8> {
        let (sizes, elements) = self.array();
        array_block(&sizes, elements, number_size(self.number_kind()))
    }
    fn task_record(&self) -> Vec<u8> {
        unsafe { core::slice::from_raw_parts((self.incoming() + TASK_RECORD) as usize as *const u8, 8) }.to_vec()
    }

    /// Writes what the function left in the argument.
    fn give_output(&self, bytes: &[u8]) {
        match self.passing() {
            // A number by value leaves the node as it came, and so does a task given as its task object.
            Passing::Value | Passing::TaskObject => {}
            Passing::Pointer => put_i64(self.record + RECORD_VALUE, number_record_bits(self.number_kind(), bytes)),
            Passing::CString => self.give_text(text_of_c_string(bytes)),
            Passing::PascalString => self.give_text(text_of_pascal_string(bytes)),
            Passing::StringHandle | Passing::StringHandlePointer => self.give_text(text_of_string_block(bytes)),
            Passing::ArrayData => self.give_array(&self.array().0, bytes),
            // The library may have resized the array: its sizes are read from the block, not from what went in.
            Passing::ArrayHandle | Passing::ArrayHandlePointer => {
                let (sizes, elements) = array_of_block(bytes, self.dimensions(), number_size(self.number_kind()));
                self.give_array(&sizes, elements);
            }
            Passing::TaskRecordCell => self.give_task(bytes),
        }
    }
    fn give_text(&self, text: &[u8]) {
        unsafe { write_block(self.output(), text) };
    }
    fn give_array(&self, sizes: &[usize], elements: &[u8]) {
        let start = unsafe { new_array(self.output(), sizes, number_size(self.number_kind()) as u32, false) };
        unsafe { core::ptr::copy_nonoverlapping(elements.as_ptr(), start as *mut u8, elements.len()) };
    }
    /// The task in the cell after the call; a record of 0 is an empty task.
    fn give_task(&self, answered: &[u8]) {
        let Some((header, name)) = answered.split_at_checked(TASK_ANSWER_NAME) else { return self.pass_through() };
        let output = self.output();
        unsafe {
            write_block(output, name);
            core::ptr::copy_nonoverlapping(header.as_ptr(), (output + TASK_RECORD) as usize as *mut u8, 8);
            core::ptr::copy_nonoverlapping(header[8..].as_ptr(), (output + TASK_NUMBER) as usize as *mut u8, 4);
        }
    }

    fn pass_through(&self) {
        match self.passing() {
            Passing::Value | Passing::Pointer | Passing::TaskObject => {}
            Passing::CString | Passing::PascalString | Passing::StringHandle | Passing::StringHandlePointer => self.give_text(self.text()),
            Passing::ArrayData | Passing::ArrayHandle | Passing::ArrayHandlePointer => {
                let (sizes, elements) = self.array();
                self.give_array(&sizes, elements);
            }
            Passing::TaskRecordCell => {
                let (incoming, output) = (self.incoming(), self.output());
                self.give_text(self.text());
                put_word(output + TASK_NUMBER, word(incoming + TASK_NUMBER));
                put_word(output + TASK_RECORD, word(incoming + TASK_RECORD));
                put_word(output + TASK_RECORD + 4, word(incoming + TASK_RECORD + 4));
            }
        }
    }
}

/// The library to call: the dialog's, or the path wired on the diagram; none for an empty path, which calls nothing. A
/// path that names no file gives Not A Path's text, which is not found (7, measured).
fn library_name(node: &Node, path: u32) -> Option<Vec<u8>> {
    if node.table[HEADER_FLAGS] & FLAG_PATH_ON_DIAGRAM == 0 {
        return Some(unsafe { block_bytes(node.table[HEADER_LIBRARY]) }.to_vec());
    }
    let path = unsafe { paths::read(path) };
    if path.is_empty() {
        return None;
    }
    Some(system_name_of(&path).unwrap_or_else(|| NOT_A_PATH_TEXT.to_vec()))
}

#[unsafe(no_mangle)]
pub extern "C" fn library_call_begin(record: u32, table: u32, records: u32, path: u32, error_in: u32, error_out: u32, chain_index: i32) -> i32 {
    let node = Node::new(table, records);
    let library = if unsafe { has_error(error_in) } { None } else { library_name(&node, path) };
    let Some(library) = library else {
        node.give_untouched();
        unsafe { pass_on(error_out, error_in) };
        return DONE;
    };
    for (offset, value) in [(TABLE, table), (RECORDS, records), (ERROR_IN, error_in), (ERROR_OUT, error_out), (CHAIN, chain_index as u32)] {
        put_word(record + offset, value);
    }
    unsafe { write_block(record + REQUEST_CELL, &node.request(&library)) };
    REQUEST_WAITS
}

#[unsafe(no_mangle)]
pub extern "C" fn library_call_step(record: u32) -> i32 {
    let node = Node::new(word(record + TABLE), word(record + RECORDS));
    let error_out = word(record + ERROR_OUT);
    let answer = unsafe { block_bytes(record + ANSWER_CELL) };
    let (status, outputs) = match answer.split_first_chunk::<4>() {
        Some((status, outputs)) => (i32::from_le_bytes(*status), outputs),
        None => (EXTERNAL_CODE_EXCEPTION, &[][..]),
    };
    if status == 0 {
        node.give_outputs(outputs);
        unsafe { pass_on(error_out, word(record + ERROR_IN)) };
    } else {
        node.give_untouched();
        unsafe { write(error_out, true, status, &source_of(FUNCTION_NAME, None, word(record + CHAIN) as i32)) };
    }
    DONE
}
