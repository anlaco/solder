//! File Dialog (DT-069, DT-067 (d2)), computed inside the module (DT-125) as core/runtime/file-io.mjs computed it;
//! measured in labview-captures/reports/2026-10-29-file-dialog-run.md: with an error in it shows no dialog and passes the
//! error; a warning passes on an OK and a Cancel replaces it with error 43; a Cancel gives Not A Path (an empty array
//! with several items), exists false, cancelled true. The host shows the dialog with its own words
//! (core/runtime/file-dialogs.mjs fileDialogRequest).

use alloc::vec::Vec;

use crate::error_out::{call_chain, has_error, pass_on, pass_warning, write};
use crate::file_common::{codes, path_of_name, put_path, system_name_of};
use crate::file_record::{put_word, Record, Request, DONE};
use crate::memory::{block_bytes, string_array_cells, write_block, write_string_array};
use crate::paths::{self, Path};

// File Dialog's inputs, as kept in its record (in the order of `file_dialog_begin`). The host reads the four texts from
// DEFAULT_NAME on as consecutive cells.
const DEFAULT_NAME: usize = 2;
const MULTIPLE: usize = 9;
const ERROR_IN: usize = 10;
const SELECTED: usize = 11;
const EXISTS_OUT: usize = 12;
const CANCELLED_OUT: usize = 13;
const ERROR_OUT: usize = 14;
const CHAIN: usize = 15;

const FILE_DIALOG: &[u8] = b"File Dialog";
/// File Dialog's source ends with an end of line (measured: `File Dialog->fd.vi\r\n`).
const SOURCE_END: &[u8] = b"\r\n";

#[unsafe(no_mangle)]
pub extern "C" fn file_dialog_begin(
    record: u32, start_path: u32, start_wired: u32, default_name: u32, pattern: u32, pattern_label: u32, button_label: u32, prompt: u32, selection: u32, existence: u32,
    multiple: u32, error_in: u32, selected: u32, exists_out: u32, cancelled_out: u32, error_out: u32, chain_index: i32,
) -> i32 {
    let record = Record(record);
    record.keep_inputs(&[
        start_path, start_wired, default_name, pattern, pattern_label, button_label, prompt, selection, existence, multiple, error_in, selected, exists_out, cancelled_out, error_out,
        chain_index as u32,
    ]);
    select_nothing(record);
    put_word(exists_out, 0);
    put_word(cancelled_out, 0);
    if unsafe { has_error(error_in) } {
        unsafe { pass_on(error_out, error_in) };
        return DONE;
    }
    let start_name = if start_wired != 0 { system_name_of(&unsafe { paths::read(start_path) }).unwrap_or_default() } else { Vec::new() };
    record.set_name(&start_name);
    record.set_number(selection);
    record.set_second_number(existence);
    record.set_refnum(multiple);
    record.set_prompt(prompt);
    record.set_text_in(record.input_address(DEFAULT_NAME));
    // Several items come as their names packed, as Read Lines' lines do (DT-142 §3); one item as a name into the record's.
    record.set_text_out(if multiple != 0 { record.lines_cell() } else { record.name_cell() });
    record.ask(Request::FileDialog)
}

/// Not A Path, or an empty array with several items (measured).
fn select_nothing(record: Record) {
    let selected = record.input(SELECTED);
    if record.input(MULTIPLE) != 0 {
        unsafe { write_string_array(selected, core::iter::empty()) };
    } else {
        put_path(selected, &Path::not_a_path());
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn file_dialog_step(record: u32) -> i32 {
    let record = Record(record);
    let error_out = record.input(ERROR_OUT);
    if record.answer_error() == codes::CANCELLED {
        put_word(record.input(CANCELLED_OUT), 1);
        unsafe { write(error_out, true, codes::CANCELLED, &cancelled_source(record)) };
        return DONE;
    }
    let selected = record.input(SELECTED);
    if record.input(MULTIPLE) != 0 {
        record.unpack_lines_into(selected);
        // The names become paths in place: an array of paths is laid out as an array of strings (DT-067).
        for element in unsafe { string_array_cells(selected) } {
            let path = path_of_name(unsafe { block_bytes(element) });
            unsafe { write_block(element, &paths::encode(&path)) };
        }
    } else {
        put_path(selected, &path_of_name(record.name()));
    }
    put_word(record.input(EXISTS_OUT), u32::from(record.answer_boolean()));
    unsafe { pass_warning(error_out, record.input(ERROR_IN)) };
    DONE
}

/// File Dialog's source: its name, the VI it ran in after "->", and an end of line (measured).
fn cancelled_source(record: Record) -> Vec<u8> {
    let mut source = FILE_DIALOG.to_vec();
    let caller = unsafe { call_chain(record.input(CHAIN) as usize) };
    if !caller.is_empty() {
        source.extend_from_slice(b"->");
        source.extend(caller);
    }
    source.extend_from_slice(SOURCE_END);
    source
}
