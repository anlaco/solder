//! Open/Create/Replace File and Delete, computed inside the module (DT-125) as core/runtime/file-io.mjs computed them.
//! Each is a `_begin` the node calls with its inputs and the places of its outputs, and a `_step` it calls after each
//! request the host answers (file_record.rs); both answer DONE or REQUEST_WAITS.

use crate::error_out::{has_error, pass_on};
use crate::file_common::{codes, finish, operations, path_of_name, put_path, rules, system_name_of, Dialog, NOT_A_REFNUM};
use crate::file_record::{put_word, Record, Request, DONE};
use crate::paths::{self, Path};

const OPEN_CREATE_REPLACE_FILE: &[u8] = b"Open/Create/Replace File";
const DELETE: &[u8] = b"Delete";

// Open/Create/Replace File's inputs, as kept in its record (in the order of `file_open_begin`), those its steps read.
const OPEN_PROMPT: usize = 0;
const OPEN_PROMPT_WIRED: usize = 1;
const OPEN_PATH_WIRED: usize = 3;
const OPEN_OPERATION: usize = 4;
const OPEN_ACCESS: usize = 5;
const OPEN_ERROR_IN: usize = 6;
const OPEN_REFNUM_OUT: usize = 7;
const OPEN_CANCELLED_OUT: usize = 8;
const OPEN_ERROR_OUT: usize = 9;
const OPEN_CHAIN: usize = 10;

const CHOOSING: u32 = 1;
const OPENING: u32 = 2;
const CONFIRMING: u32 = 3;

/// The prompt's cell when it is wired, else 0: the dialog's own title.
fn prompt_of(record: Record, prompt: usize, wired: usize) -> u32 {
    if record.input(wired) != 0 { record.input(prompt) } else { 0 }
}

/// Open/Create/Replace File: a wired path opened with its operation and access, or the file chosen in its dialog.
#[unsafe(no_mangle)]
pub extern "C" fn file_open_begin(
    record: u32, prompt: u32, prompt_wired: u32, path: u32, path_wired: u32, operation: u32, access: u32, error_in: u32, refnum_out: u32, cancelled_out: u32, error_out: u32,
    chain_index: i32,
) -> i32 {
    let record = Record(record);
    record.keep_inputs(&[prompt, prompt_wired, path, path_wired, operation, access, error_in, refnum_out, cancelled_out, error_out, chain_index as u32]);
    put_word(refnum_out, NOT_A_REFNUM);
    put_word(cancelled_out, 0);
    if unsafe { has_error(error_in) } {
        unsafe { pass_on(error_out, error_in) };
        return DONE;
    }
    if path_wired == 0 {
        record.set_number(Dialog::OpenCreateReplace as u32);
        record.set_second_number(operation);
        record.set_prompt(prompt_of(record, OPEN_PROMPT, OPEN_PROMPT_WIRED));
        record.set_text_out(record.name_cell());
        record.set_stage(CHOOSING);
        return record.ask(Request::Choose);
    }
    let wanted = unsafe { paths::read(path) };
    record.set_has_file_text(true);
    match system_name_of(&wanted) {
        None => {
            record.set_name(&paths::to_text(&wanted, rules()));
            finish_open(record, codes::NOT_AN_ABSOLUTE_PATH)
        }
        Some(name) => {
            record.set_name(&name);
            ask_open(record, operation)
        }
    }
}

/// After the dialog op 5 does not ask again: the system's question took the place of LabVIEW's (measured).
fn chosen_operation(record: Record) -> u32 {
    let operation = record.input(OPEN_OPERATION);
    if record.input(OPEN_PATH_WIRED) == 0 && operation == operations::REPLACE_OR_CREATE_WITH_CONFIRMATION { operations::REPLACE_OR_CREATE } else { operation }
}

fn ask_open(record: Record, operation: u32) -> i32 {
    record.set_text_in(record.name_cell());
    record.set_number(operation);
    record.set_second_number(record.input(OPEN_ACCESS));
    record.set_stage(OPENING);
    record.ask(Request::Open)
}

#[unsafe(no_mangle)]
pub extern "C" fn file_open_step(record: u32) -> i32 {
    let record = Record(record);
    match record.stage() {
        CHOOSING if !record.answer_boolean() => {
            // Measured: a cancelled dialog's source names no file.
            put_word(record.input(OPEN_CANCELLED_OUT), 1);
            record.set_has_file_text(false);
            finish_open(record, codes::CANCELLED)
        }
        CHOOSING => {
            record.set_has_file_text(true);
            ask_open(record, chosen_operation(record))
        }
        // Op 5 on a file that exists asks; on OK the file is opened with op 4, as LabVIEW does once it asked (measured).
        OPENING if record.answer_error() == codes::CANCELLED && chosen_operation(record) == operations::REPLACE_OR_CREATE_WITH_CONFIRMATION => {
            record.set_text_in(record.name_cell());
            record.set_stage(CONFIRMING);
            record.ask(Request::ConfirmReplace)
        }
        CONFIRMING if record.answer_boolean() => ask_open(record, operations::REPLACE_OR_CREATE),
        CONFIRMING => opened(record, codes::CANCELLED, NOT_A_REFNUM),
        _ => opened(record, record.answer_error(), record.answer_refnum()),
    }
}

fn opened(record: Record, error: i32, refnum: u32) -> i32 {
    put_word(record.input(OPEN_REFNUM_OUT), if error == codes::NO_ERROR { refnum } else { NOT_A_REFNUM });
    if error == codes::CANCELLED {
        put_word(record.input(OPEN_CANCELLED_OUT), 1);
    }
    finish_open(record, error)
}

fn finish_open(record: Record, code: i32) -> i32 {
    finish(record, code, OPEN_CREATE_REPLACE_FILE, [OPEN_ERROR_IN, OPEN_ERROR_OUT, OPEN_CHAIN])
}

// Delete's inputs, as kept in its record (in the order of `file_delete_begin`), those its steps read.
const DELETE_PROMPT: usize = 0;
const DELETE_PROMPT_WIRED: usize = 1;
const DELETE_ENTIRE_HIERARCHY: usize = 4;
const DELETE_CONFIRM: usize = 5;
const DELETE_ERROR_IN: usize = 6;
const DELETE_DELETED_PATH: usize = 7;
const DELETE_CANCELLED_OUT: usize = 8;
const DELETE_ERROR_OUT: usize = 9;
const DELETE_CHAIN: usize = 10;

const DELETING: u32 = 2;

/// Delete: the deleted path is the one given, also on an error (a relative one too), except an empty path or Not A
/// Path, which give the empty path (measured). An unwired path asks with Delete's dialog, and a Cancel gives Not A Path
/// and a source with no file (measured); `confirm` asks before deleting (DT-067, amendment of 2026-10-29).
#[unsafe(no_mangle)]
pub extern "C" fn file_delete_begin(
    record: u32, prompt: u32, prompt_wired: u32, path: u32, path_wired: u32, entire_hierarchy: u32, confirm: u32, error_in: u32, deleted_path: u32, cancelled_out: u32,
    error_out: u32, chain_index: i32,
) -> i32 {
    let record = Record(record);
    record.keep_inputs(&[prompt, prompt_wired, path, path_wired, entire_hierarchy, confirm, error_in, deleted_path, cancelled_out, error_out, chain_index as u32]);
    let wanted = if path_wired != 0 { unsafe { paths::read(path) } } else { Path::not_a_path() };
    let shown_as_empty = path_wired != 0 && (wanted.kind == paths::NOT_A_PATH || wanted.is_empty());
    if shown_as_empty {
        put_path(deleted_path, &Path::empty());
    } else {
        put_path(deleted_path, &wanted);
    }
    put_word(cancelled_out, 0);
    if unsafe { has_error(error_in) } {
        unsafe { pass_on(error_out, error_in) };
        return DONE;
    }
    if path_wired == 0 {
        record.set_number(Dialog::Delete as u32);
        record.set_second_number(0);
        record.set_prompt(prompt_of(record, DELETE_PROMPT, DELETE_PROMPT_WIRED));
        record.set_text_out(record.name_cell());
        record.set_stage(CHOOSING);
        return record.ask(Request::Choose);
    }
    record.set_has_file_text(true);
    match system_name_of(&wanted) {
        None => {
            record.set_name(&paths::to_text(&wanted, rules()));
            finish_delete(record, codes::NOT_AN_ABSOLUTE_PATH)
        }
        Some(name) => {
            record.set_name(&name);
            confirm_or_delete(record)
        }
    }
}

/// Unverified: whether confirm asks again after Delete's own dialog; it does here.
fn confirm_or_delete(record: Record) -> i32 {
    record.set_text_in(record.name_cell());
    if record.input(DELETE_CONFIRM) != 0 {
        record.set_prompt(prompt_of(record, DELETE_PROMPT, DELETE_PROMPT_WIRED));
        record.set_stage(CONFIRMING);
        return record.ask(Request::ConfirmDelete);
    }
    ask_delete(record)
}

fn ask_delete(record: Record) -> i32 {
    record.set_text_in(record.name_cell());
    record.set_number(record.input(DELETE_ENTIRE_HIERARCHY));
    record.set_stage(DELETING);
    record.ask(Request::Delete)
}

#[unsafe(no_mangle)]
pub extern "C" fn file_delete_step(record: u32) -> i32 {
    let record = Record(record);
    match record.stage() {
        CHOOSING if !record.answer_boolean() => {
            put_word(record.input(DELETE_CANCELLED_OUT), 1);
            record.set_has_file_text(false);
            finish_delete(record, codes::CANCELLED)
        }
        CHOOSING => {
            put_path(record.input(DELETE_DELETED_PATH), &path_of_name(record.name()));
            record.set_has_file_text(true);
            confirm_or_delete(record)
        }
        CONFIRMING if record.answer_boolean() => ask_delete(record),
        CONFIRMING => {
            put_word(record.input(DELETE_CANCELLED_OUT), 1);
            finish_delete(record, codes::CANCELLED)
        }
        _ => finish_delete(record, record.answer_error()),
    }
}

fn finish_delete(record: Record, code: i32) -> i32 {
    finish(record, code, DELETE, [DELETE_ERROR_IN, DELETE_ERROR_OUT, DELETE_CHAIN])
}
