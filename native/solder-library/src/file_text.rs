//! Write to Text File and Read from Text File, computed inside the module (DT-125) as core/runtime/file-io.mjs computed
//! them. Each works on a refnum wired, a path it opens, or the file chosen in its dialog, and hands on the open refnum
//! (measured, labview-captures/reports/2026-10-26-file-io-behavior.md).

use crate::error_out::{has_error, pass_on};
use crate::file_common::{finish, open_file_of, opened_with_answer, operations, Dialog, FileInput, Opened, NOT_A_REFNUM};
use crate::file_record::{put_word, Record, Request, DONE};
use crate::memory::{write_block, write_string_array};

const WRITE_TO_TEXT_FILE: &[u8] = b"Write to Text File";
const READ_FROM_TEXT_FILE: &[u8] = b"Read from Text File";

// The inputs both keep first, in the order of their `_begin`.
const PROMPT: usize = 0;
const PROMPT_WIRED: usize = 1;
const FILE: usize = 2;
const FILE_IS_PATH: usize = 3;
const FILE_WIRED: usize = 4;

const OPENING: u32 = 1;
const WORKING: u32 = 2;

fn file_input(record: Record, dialog: Dialog, operation: u32) -> FileInput {
    let prompt = if record.input(PROMPT_WIRED) != 0 { record.input(PROMPT) } else { 0 };
    FileInput { file: record.input(FILE), is_path: record.input(FILE_IS_PATH) != 0, wired: record.input(FILE_WIRED) != 0, dialog, prompt, operation }
}

/// The open file of a text function, or its failure with Not A Refnum and cancelled as measured; on Ready, `work` asks
/// for the function's own request.
fn on_opened(record: Record, opened: Opened, [refnum_out, cancelled_out]: [usize; 2], fail: fn(Record, i32) -> i32, work: fn(Record) -> i32) -> i32 {
    match opened {
        Opened::Waits => record.waiting(),
        Opened::Failed(code) => {
            if record.cancelled() {
                put_word(record.input(cancelled_out), 1);
            }
            // A refnum that is not open gives Not A Refnum (measured).
            put_word(record.input(refnum_out), NOT_A_REFNUM);
            fail(record, code)
        }
        Opened::Ready(refnum) => {
            put_word(record.input(refnum_out), refnum);
            record.set_refnum(refnum);
            record.set_stage(WORKING);
            work(record)
        }
    }
}

// Write to Text File's inputs after the file's, as kept in its record.
const WRITE_TEXT: usize = 5;
const WRITE_IS_LINES: usize = 6;
const WRITE_CONVERT_EOL: usize = 7;
const WRITE_ERROR_IN: usize = 8;
const WRITE_REFNUM_OUT: usize = 9;
const WRITE_CANCELLED_OUT: usize = 10;
const WRITE_ERROR_OUT: usize = 11;
const WRITE_CHAIN: usize = 12;
const WRITE_OUTPUTS: [usize; 2] = [WRITE_REFNUM_OUT, WRITE_CANCELLED_OUT];

/// Write to Text File: a path is replaced or created (measured); an array of strings is written as lines. With an error
/// in it gives Not A Refnum (measured).
#[unsafe(no_mangle)]
pub extern "C" fn file_write_text_begin(
    record: u32, prompt: u32, prompt_wired: u32, file: u32, file_is_path: u32, file_wired: u32, text: u32, text_is_lines: u32, convert_end_of_line: u32, error_in: u32,
    refnum_out: u32, cancelled_out: u32, error_out: u32, chain_index: i32,
) -> i32 {
    let record = Record(record);
    record.keep_inputs(&[prompt, prompt_wired, file, file_is_path, file_wired, text, text_is_lines, convert_end_of_line, error_in, refnum_out, cancelled_out, error_out, chain_index as u32]);
    let with_error = unsafe { has_error(error_in) };
    put_word(refnum_out, if file_is_path != 0 || file_wired == 0 || with_error { NOT_A_REFNUM } else { file });
    put_word(cancelled_out, 0);
    if with_error {
        unsafe { pass_on(error_out, error_in) };
        return DONE;
    }
    record.set_stage(OPENING);
    let opened = open_file_of(record, file_input(record, Dialog::WriteText, operations::REPLACE_OR_CREATE));
    on_opened(record, opened, WRITE_OUTPUTS, finish_write, ask_write)
}

fn ask_write(record: Record) -> i32 {
    record.set_text_in(record.input(WRITE_TEXT));
    record.set_number(record.input(WRITE_CONVERT_EOL));
    record.ask(if record.input(WRITE_IS_LINES) != 0 { Request::WriteLines } else { Request::Write })
}

#[unsafe(no_mangle)]
pub extern "C" fn file_write_text_step(record: u32) -> i32 {
    let record = Record(record);
    if record.stage() == OPENING {
        let opened = opened_with_answer(record, file_input(record, Dialog::WriteText, operations::REPLACE_OR_CREATE));
        return on_opened(record, opened, WRITE_OUTPUTS, finish_write, ask_write);
    }
    finish_write(record, record.answer_error())
}

fn finish_write(record: Record, code: i32) -> i32 {
    finish(record, code, WRITE_TO_TEXT_FILE, [WRITE_ERROR_IN, WRITE_ERROR_OUT, WRITE_CHAIN])
}

// Read from Text File's inputs after the file's, as kept in its record.
const READ_COUNT: usize = 5;
const READ_MODE: usize = 6;
const READ_CONVERT_EOL: usize = 7;
const READ_ERROR_IN: usize = 8;
const READ_REFNUM_OUT: usize = 9;
const READ_TEXT_OUT: usize = 10;
const READ_CANCELLED_OUT: usize = 11;
const READ_ERROR_OUT: usize = 12;
const READ_CHAIN: usize = 13;
const READ_OUTPUTS: [usize; 2] = [READ_REFNUM_OUT, READ_CANCELLED_OUT];

/// How Read from Text File reads (core/compiler/nodes/files.ts READ_MODE): bytes, lines with Read Lines and count
/// wired, or the next line with count unwired (measured).
const BYTES: u32 = 0;
const LINES: u32 = 1;

/// Read from Text File: a path is opened (a missing file is error 7, measured). With an error in the refnum passes.
#[unsafe(no_mangle)]
pub extern "C" fn file_read_text_begin(
    record: u32, prompt: u32, prompt_wired: u32, file: u32, file_is_path: u32, file_wired: u32, count: i32, mode: u32, convert_end_of_line: u32, error_in: u32,
    refnum_out: u32, text_out: u32, cancelled_out: u32, error_out: u32, chain_index: i32,
) -> i32 {
    let record = Record(record);
    record.keep_inputs(&[prompt, prompt_wired, file, file_is_path, file_wired, count as u32, mode, convert_end_of_line, error_in, refnum_out, text_out, cancelled_out, error_out, chain_index as u32]);
    put_word(refnum_out, if file_is_path != 0 || file_wired == 0 { NOT_A_REFNUM } else { file });
    put_word(cancelled_out, 0);
    unsafe {
        if mode == LINES {
            write_string_array(text_out, core::iter::empty());
        } else {
            write_block(text_out, b"");
        }
    }
    if unsafe { has_error(error_in) } {
        unsafe { pass_on(error_out, error_in) };
        return DONE;
    }
    record.set_stage(OPENING);
    let opened = open_file_of(record, file_input(record, Dialog::ReadText, operations::OPEN));
    on_opened(record, opened, READ_OUTPUTS, finish_read, ask_read)
}

fn ask_read(record: Record) -> i32 {
    let lines = record.input(READ_MODE) == LINES;
    record.set_text_out(if lines { record.lines_cell() } else { record.input(READ_TEXT_OUT) });
    record.set_count(i64::from(record.input(READ_COUNT) as i32));
    record.set_number(record.input(READ_CONVERT_EOL));
    record.ask(match record.input(READ_MODE) {
        BYTES => Request::Read,
        LINES => Request::ReadLines,
        _ => Request::ReadLine,
    })
}

#[unsafe(no_mangle)]
pub extern "C" fn file_read_text_step(record: u32) -> i32 {
    let record = Record(record);
    if record.stage() == OPENING {
        let opened = opened_with_answer(record, file_input(record, Dialog::ReadText, operations::OPEN));
        return on_opened(record, opened, READ_OUTPUTS, finish_read, ask_read);
    }
    if record.input(READ_MODE) == LINES {
        record.unpack_lines_into(record.input(READ_TEXT_OUT));
    }
    finish_read(record, record.answer_error())
}

fn finish_read(record: Record, code: i32) -> i32 {
    finish(record, code, READ_FROM_TEXT_FILE, [READ_ERROR_IN, READ_ERROR_OUT, READ_CHAIN])
}
