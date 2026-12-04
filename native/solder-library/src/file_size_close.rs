//! Close File and Get File Size, computed inside the module (DT-125) as core/runtime/file-io.mjs computed them. Each is
//! a `_begin` the node calls with its inputs and the places of its outputs, and a `_step` it calls after each request the
//! host answers (file_record.rs); both answer DONE or REQUEST_WAITS.

use crate::error_out::{has_error, pass_on, pass_warning, source_of, write};
use crate::file_common::{codes, finish, open_file_of, opened_with_answer, operations, path_of_name, put_path, Dialog, FileInput, Opened, NOT_A_REFNUM};
use crate::file_record::{put_i64, put_word, Record, Request, DONE, REQUEST_WAITS};
use crate::paths::Path;

const CLOSE_FILE: &[u8] = b"Close File";
const GET_FILE_SIZE: &[u8] = b"Get File Size";

// Close File's inputs, as kept in its record.
const CLOSE_ERROR_IN: usize = 0;
const CLOSE_PATH: usize = 1;
const CLOSE_ERROR_OUT: usize = 2;
const CLOSE_CHAIN: usize = 3;

/// Close File gives the file's path; it closes the file even with an error in, which passes unchanged (measured).
#[unsafe(no_mangle)]
pub extern "C" fn file_close_begin(record: u32, refnum: u32, error_in: u32, path_cell: u32, error_out: u32, chain_index: i32) -> i32 {
    let record = Record(record);
    record.keep_inputs(&[error_in, path_cell, error_out, chain_index as u32]);
    put_path(path_cell, &Path::empty());
    record.set_refnum(refnum);
    record.set_text_out(record.name_cell());
    record.ask(Request::Close)
}

#[unsafe(no_mangle)]
pub extern "C" fn file_close_step(record: u32) -> i32 {
    let record = Record(record);
    let (error_in, error_out) = (record.input(CLOSE_ERROR_IN), record.input(CLOSE_ERROR_OUT));
    let error = record.answer_error();
    if error == codes::NO_ERROR {
        put_path(record.input(CLOSE_PATH), &path_of_name(record.name()));
    }
    unsafe {
        if has_error(error_in) {
            pass_on(error_out, error_in);
        } else if error != codes::NO_ERROR {
            // A refnum that is not open is error 1 with no path in the source (measured).
            write(error_out, true, error, &source_of(CLOSE_FILE, None, record.input(CLOSE_CHAIN) as i32));
        } else {
            pass_warning(error_out, error_in);
        }
    }
    DONE
}

// Get File Size's inputs, as kept in its record.
const SIZE_FILE: usize = 0;
const SIZE_IS_PATH: usize = 1;
const SIZE_ERROR_IN: usize = 2;
const SIZE_REFNUM_OUT: usize = 3;
const SIZE_OUT: usize = 4;
const SIZE_ERROR_OUT: usize = 5;
const SIZE_CHAIN: usize = 6;

const OPENING: u32 = 1;
const SIZING: u32 = 2;

fn size_input(record: Record) -> FileInput {
    let operation = operations::OPEN;
    FileInput { file: record.input(SIZE_FILE), is_path: record.input(SIZE_IS_PATH) != 0, wired: true, dialog: Dialog::ReadText, prompt: 0, operation }
}

/// Get File Size: by path it opens the file and hands on the open refnum (measured); with an error in, the refnum
/// passes (unverified with a refnum wired) and nothing is done.
#[unsafe(no_mangle)]
pub extern "C" fn file_size_begin(record: u32, file: u32, is_path: u32, error_in: u32, refnum_out: u32, size_out: u32, error_out: u32, chain_index: i32) -> i32 {
    let record = Record(record);
    record.keep_inputs(&[file, is_path, error_in, refnum_out, size_out, error_out, chain_index as u32]);
    put_word(refnum_out, if is_path != 0 { NOT_A_REFNUM } else { file });
    put_i64(size_out, 0);
    if unsafe { has_error(error_in) } {
        unsafe { pass_on(error_out, error_in) };
        return DONE;
    }
    record.set_stage(OPENING);
    size_of_opened(record, open_file_of(record, size_input(record)))
}

#[unsafe(no_mangle)]
pub extern "C" fn file_size_step(record: u32) -> i32 {
    let record = Record(record);
    if record.stage() == OPENING {
        return size_of_opened(record, opened_with_answer(record, size_input(record)));
    }
    let error = record.answer_error();
    put_i64(record.input(SIZE_OUT), record.answer_size());
    finish_size(record, error)
}

fn size_of_opened(record: Record, opened: Opened) -> i32 {
    match opened {
        Opened::Waits => REQUEST_WAITS,
        Opened::Failed(code) => {
            // A refnum that is not open gives Not A Refnum (measured).
            put_word(record.input(SIZE_REFNUM_OUT), NOT_A_REFNUM);
            finish_size(record, code)
        }
        Opened::Ready(refnum) => {
            put_word(record.input(SIZE_REFNUM_OUT), refnum);
            record.set_stage(SIZING);
            record.set_refnum(refnum);
            record.ask(Request::Size)
        }
    }
}

fn finish_size(record: Record, code: i32) -> i32 {
    finish(record, code, GET_FILE_SIZE, [SIZE_ERROR_IN, SIZE_ERROR_OUT, SIZE_CHAIN])
}
