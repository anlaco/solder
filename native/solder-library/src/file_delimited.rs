//! Write and Read Delimited Spreadsheet's files, computed inside the module (DT-125) as core/runtime/file-io.mjs
//! computed them (DT-067 §9): the text written and the arrays read are the runtime library's already
//! (spreadsheet_exports.rs); here is the file. Their errors are raised by LabVIEW's own subVIs, whose sources name them
//! (measured, labview-captures/reports/2026-10-26-file-io-behavior.md §7 and 2026-10-28-delimited-spreadsheet.md Q3).

use crate::delimited_rows::read_delimited_rows;
use crate::error_out::{call_chain, has_error, pass_on, pass_warning, write};
use crate::file_common::{codes, operations, path_of_name, put_path, rules, system_name_of, Dialog, READ_WRITE};
use crate::file_record::{put_word, Record, Request, DONE};
use crate::memory::write_string_array;
use crate::paths::{self, Path};

/// Write Delimited Spreadsheet's error source, through LabVIEW's subVIs, by its instance.
const WRITE_CHAIN_START: &[u8] = b"Open/Create/Replace File in Write Spreadsheet String.vi->Write Delimited Spreadsheet (";
const WRITE_CHAIN_END: &[u8] = b").vi";
/// The element codes of core/compiler/nodes/files.mjs SPREADSHEET_ELEMENTS: DBL and SGL, then the integers, then string.
const FIRST_INTEGER_ELEMENT: u32 = 2;
const STRING_ELEMENT: u32 = 10;
/// Read Delimited Spreadsheet's error sources (measured).
const READ_OPEN_SOURCE: &[u8] = b"Open File+.vi:Open File";
const READ_DIALOG_SOURCE: &[u8] = b"Open File+.vi:File Dialog";
const READ_END_OF_FILE_SOURCE: &[u8] = b"Read File+ (string): Read File";
/// The warning Read Delimited Spreadsheet gives when it was asked for more rows than there were (measured).
const END_OF_FILE_WARNING: i32 = 4;
/// The mark after read of a Read Delimited Spreadsheet that read nothing (measured on an error and a cancelled dialog).
const NOTHING_READ: i32 = -1;
/// Read all of a file.
const ALL_BYTES: i64 = -1;

/// A request's `text out` that asks the host to write no text.
const NO_CELL: u32 = 0;

const CHOOSING: u32 = 1;
const OPENING: u32 = 2;
const MOVING: u32 = 3;
const WRITING: u32 = 4;
const READING: u32 = 5;
const CLOSING: u32 = 6;

/// The file the record names a path for: opens it, or gives the code and source of why it cannot.
fn ask_open_path(record: Record, path: &Path, operation: u32) -> Result<i32, i32> {
    let name = system_name_of(path).ok_or(codes::NOT_AN_ABSOLUTE_PATH)?;
    record.set_name(&name);
    record.set_text_in(record.name_cell());
    record.set_number(operation);
    record.set_second_number(READ_WRITE);
    record.set_stage(OPENING);
    Ok(record.ask(Request::Open))
}

fn ask_choose(record: Record, dialog: Dialog) -> i32 {
    record.set_number(dialog as u32);
    record.set_second_number(0);
    record.set_prompt(0);
    record.set_text_out(record.name_cell());
    record.set_stage(CHOOSING);
    record.ask(Request::Choose)
}

/// Closes the file the function opened; its name is not written back, as the record's name already holds it.
fn ask_close(record: Record) -> i32 {
    record.set_refnum(record.opened_refnum());
    record.set_text_out(NO_CELL);
    record.set_stage(CLOSING);
    record.ask(Request::Close)
}

// Write Delimited Spreadsheet's inputs, as kept in its record (in the order of `file_write_spreadsheet_begin`).
const WRITE_PATH: usize = 0;
const WRITE_PATH_WIRED: usize = 1;
const WRITE_TEXT: usize = 2;
const WRITE_ELEMENT: usize = 3;
const WRITE_APPEND: usize = 4;
const WRITE_ERROR_IN: usize = 5;
const WRITE_NEW_PATH: usize = 6;
const WRITE_ERROR_OUT: usize = 7;
const WRITE_CHAIN: usize = 8;
/// Where Write keeps the code of a write that failed, while it closes the file: the record's count.
const WRITE_FAILURE: usize = 9;

/// Write Delimited Spreadsheet: with an error in the file is untouched and new file path is Not A Path; an unwired path
/// asks with its dialog, which never asks before replacing (measured); a Cancel is error 43 with no file.
#[unsafe(no_mangle)]
pub extern "C" fn file_write_spreadsheet_begin(record: u32, path: u32, path_wired: u32, text: u32, element: u32, append: u32, error_in: u32, new_path: u32, error_out: u32, chain_index: i32) -> i32 {
    let record = Record(record);
    record.keep_inputs(&[path, path_wired, text, element, append, error_in, new_path, error_out, chain_index as u32, 0]);
    put_path(new_path, &Path::not_a_path());
    if unsafe { has_error(error_in) } {
        unsafe { pass_on(error_out, error_in) };
        return DONE;
    }
    if path_wired == 0 {
        return ask_choose(record, Dialog::WriteDelimited);
    }
    write_to_path(record, unsafe { paths::read(path) })
}

fn write_to_path(record: Record, wanted: Path) -> i32 {
    let operation = if record.input(WRITE_APPEND) != 0 { operations::OPEN_OR_CREATE } else { operations::REPLACE_OR_CREATE };
    match ask_open_path(record, &wanted, operation) {
        Ok(waits) => waits,
        Err(code) => write_failed(record, code, Some(&paths::to_text(&wanted, rules()))),
    }
}

/// The path written: the one wired, or the one chosen in the dialog, whose name the record holds.
fn written_path(record: Record) -> Path {
    if record.input(WRITE_PATH_WIRED) != 0 { unsafe { paths::read(record.input(WRITE_PATH)) } } else { path_of_name(record.name()) }
}

#[unsafe(no_mangle)]
pub extern "C" fn file_write_spreadsheet_step(record: u32) -> i32 {
    let record = Record(record);
    match record.stage() {
        CHOOSING if !record.answer_boolean() => write_failed(record, codes::CANCELLED, None),
        CHOOSING => write_to_path(record, path_of_name(record.name())),
        OPENING if record.answer_error() != codes::NO_ERROR => write_failed(record, record.answer_error(), Some(record.name())),
        OPENING => {
            record.set_opened_refnum(record.answer_refnum());
            record.set_refnum(record.answer_refnum());
            if record.input(WRITE_APPEND) != 0 {
                record.set_stage(MOVING);
                return record.ask(Request::MoveToEnd);
            }
            ask_write(record)
        }
        MOVING if record.answer_error() != codes::NO_ERROR => close_after_write(record, record.answer_error()),
        MOVING => ask_write(record),
        WRITING => close_after_write(record, record.answer_error()),
        _ => finish_write(record),
    }
}

fn ask_write(record: Record) -> i32 {
    record.set_text_in(record.input(WRITE_TEXT));
    record.set_number(0);
    record.set_stage(WRITING);
    record.ask(Request::Write)
}

/// Closes the file after the write, keeping the write's code (in the record's slot after the inputs) for the end; a
/// failed close changes nothing (as JavaScript did; unverified in LabVIEW).
fn close_after_write(record: Record, code: i32) -> i32 {
    record.keep_input(WRITE_FAILURE, code as u32);
    ask_close(record)
}

fn finish_write(record: Record) -> i32 {
    let code = record.input(WRITE_FAILURE) as i32;
    if code != codes::NO_ERROR {
        return write_failed(record, code, Some(record.name()));
    }
    put_path(record.input(WRITE_NEW_PATH), &written_path(record));
    unsafe { pass_warning(record.input(WRITE_ERROR_OUT), record.input(WRITE_ERROR_IN)) };
    DONE
}

/// Write Delimited Spreadsheet's instance, which its error sources name: reals are DBL, integers I64 (measured with I32).
fn write_instance(element: u32) -> &'static [u8] {
    match element {
        STRING_ELEMENT => b"string",
        element if element >= FIRST_INTEGER_ELEMENT => b"I64",
        _ => b"DBL",
    }
}

/// A Write Delimited error: its chain through LabVIEW's subVIs and the VI it ran in, and the file after a line break.
fn write_failed(record: Record, code: i32, file: Option<&[u8]>) -> i32 {
    let mut source = [WRITE_CHAIN_START, write_instance(record.input(WRITE_ELEMENT)), WRITE_CHAIN_END].concat();
    let caller = unsafe { call_chain(record.input(WRITE_CHAIN) as usize) };
    if !caller.is_empty() {
        source.extend_from_slice(b"->");
        source.extend(caller);
    }
    if let Some(file) = file {
        source.extend_from_slice(b"<APPEND>\n");
        source.extend_from_slice(file);
    }
    unsafe { write(record.input(WRITE_ERROR_OUT), true, code, &source) };
    DONE
}

// Read Delimited Spreadsheet's inputs, as kept in its record (in the order of `file_read_spreadsheet_begin`).
const READ_ROWS: usize = 2;
const READ_OFFSET: usize = 3;
const READ_MAX_CHARACTERS: usize = 4;
const READ_ERROR_IN: usize = 5;
const READ_NEW_PATH: usize = 6;
const READ_ROWS_OUT: usize = 7;
const READ_MARK_OUT: usize = 8;
const READ_END_OF_FILE_OUT: usize = 9;
const READ_ERROR_OUT: usize = 10;

/// Read Delimited Spreadsheet: the whole file is read and the rows taken from it as LabVIEW's steps do, into a 1D array
/// of strings; the runtime library makes the arrays of them (`delimited_rows_to_array`). With an error in, or on a
/// failure, it read nothing: no rows, mark -1, EOF? false (measured).
#[unsafe(no_mangle)]
pub extern "C" fn file_read_spreadsheet_begin(
    record: u32, path: u32, path_wired: u32, rows: i32, offset: i32, max_characters: i32, error_in: u32, new_path: u32, rows_out: u32, mark_out: u32, end_of_file_out: u32,
    error_out: u32, _chain_index: i32,
) -> i32 {
    let record = Record(record);
    record.keep_inputs(&[path, path_wired, rows as u32, offset as u32, max_characters as u32, error_in, new_path, rows_out, mark_out, end_of_file_out, error_out]);
    unsafe { write_string_array(rows_out, core::iter::empty()) };
    put_word(mark_out, NOTHING_READ as u32);
    put_word(end_of_file_out, 0);
    put_path(new_path, &Path::not_a_path());
    if unsafe { has_error(error_in) } {
        unsafe { pass_on(error_out, error_in) };
        return DONE;
    }
    if path_wired == 0 {
        return ask_choose(record, Dialog::ReadDelimited);
    }
    read_from_path(record, unsafe { paths::read(path) })
}

fn read_from_path(record: Record, wanted: Path) -> i32 {
    // Measured with a missing file: new file path is the path given.
    put_path(record.input(READ_NEW_PATH), &wanted);
    // Unverified: the source of a relative or empty path; Open File+'s is taken.
    ask_open_path(record, &wanted, operations::OPEN).unwrap_or_else(|code| read_failed(record, code, READ_OPEN_SOURCE))
}

#[unsafe(no_mangle)]
pub extern "C" fn file_read_spreadsheet_step(record: u32) -> i32 {
    let record = Record(record);
    match record.stage() {
        CHOOSING if !record.answer_boolean() => read_failed(record, codes::CANCELLED, READ_DIALOG_SOURCE),
        CHOOSING => read_from_path(record, path_of_name(record.name())),
        OPENING if record.answer_error() != codes::NO_ERROR => read_failed(record, record.answer_error(), READ_OPEN_SOURCE),
        OPENING => {
            record.set_opened_refnum(record.answer_refnum());
            record.set_refnum(record.answer_refnum());
            record.set_count(ALL_BYTES);
            record.set_number(0);
            record.set_text_out(record.name_cell());
            record.set_stage(READING);
            record.ask(Request::Read)
        }
        READING => ask_close(record),
        _ => finish_read(record),
    }
}

/// The rows of the text read, which the record's name cell holds once the file is closed.
fn finish_read(record: Record) -> i32 {
    let read = read_delimited_rows(record.name(), record.input(READ_ROWS) as i32, record.input(READ_OFFSET) as i32, record.input(READ_MAX_CHARACTERS) as i32);
    unsafe { write_string_array(record.input(READ_ROWS_OUT), read.rows.iter().map(|row| row.as_slice())) };
    put_word(record.input(READ_MARK_OUT), read.mark as u32);
    put_word(record.input(READ_END_OF_FILE_OUT), u32::from(read.end_of_file));
    let (error_in, error_out) = (record.input(READ_ERROR_IN), record.input(READ_ERROR_OUT));
    if read.end_of_file {
        // More rows asked for than there were: warning 4 (measured), which replaces a warning that came in.
        unsafe { write(error_out, false, END_OF_FILE_WARNING, READ_END_OF_FILE_SOURCE) };
    } else {
        unsafe { pass_warning(error_out, error_in) };
    }
    DONE
}

fn read_failed(record: Record, code: i32, source: &[u8]) -> i32 {
    unsafe { write(record.input(READ_ERROR_OUT), true, code, source) };
    DONE
}
