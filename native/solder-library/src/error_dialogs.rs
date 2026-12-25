//! The error dialogs computed inside the module (DT-141): automatic error handling and the error handlers (DT-043, DT-159)
//! decide their error, compose its message and write their outputs here; the host is only asked to show the dialog,
//! through `io.dialog_request(record)`, whose answer is the button pressed (core/runtime/dialog-requests.mjs for V8 and
//! the editor). Each is a `_begin` the node calls and a `_step` it calls after the host answers, as the file functions
//! are (core/compiler/nodes/request-steps.ts).
//!
//! The record (core/compiler/nodes/error-dialogs.ts `DIALOG_RECORD_BYTES`): what to show, and two cells of its own for
//! the source and the composed message.

use alloc::vec::Vec;

use crate::error_message::{UserCodes, error_message, message_with, origin_of};
use crate::error_out::{call_chain, code, has_error, pass_on, write};
use crate::file_record::{DONE, REQUEST_WAITS};
use crate::memory::{array_elements, block_bytes, string_array_cells, write_block};

const KIND: usize = 0;
const DIALOG_TYPE: usize = 4;
const STATUS: usize = 8;
const CODE: usize = 12;
const SOURCE_CELL: usize = 16;
const MESSAGE_CELL: usize = 20;
const NODE: usize = 24;

/// Which dialog the host is asked for, numbered as core/runtime/dialog-requests.mjs reads them.
#[repr(u32)]
enum Dialog {
    /// Automatic error handling's: Continue or Stop, for the node `NODE` of the compiled OVI's `automaticos`.
    Automatic = 1,
    /// The Simple and the General Error Handler's, of their `type of dialog`.
    ErrorHandler = 2,
}

/// The error cluster's source cell (core/compiler/wasm-types.ts, clusterLayout(ERROR)).
const ERROR_SOURCE: u32 = 8;

fn put(record: u32, field: usize, value: u32) {
    unsafe { *((record as usize + field) as *mut u32) = value };
}

/// Fills the record with the dialog to show for the error `status`, `code`, `source`, and asks for it.
fn ask(record: u32, dialog: Dialog, status: bool, error_code: i32, source: &[u8], message: &[u8]) -> i32 {
    put(record, KIND, dialog as u32);
    put(record, STATUS, u32::from(status));
    put(record, CODE, error_code as u32);
    unsafe {
        write_block(record + SOURCE_CELL as u32, source);
        write_block(record + MESSAGE_CELL as u32, message);
    }
    REQUEST_WAITS
}

/// Automatic error handling (DT-043): the error out at `error_out` of the node `node_index` of `automaticos`, which
/// carries an error, is shown; the host ends the Run on Stop.
#[unsafe(no_mangle)]
pub extern "C" fn automatic_error_begin(record: u32, error_out: u32, node_index: u32) -> i32 {
    put(record, NODE, node_index);
    let source = unsafe { block_bytes(error_out + ERROR_SOURCE) }.to_vec();
    let error_code = unsafe { code(error_out) };
    ask(record, Dialog::Automatic, true, error_code, &source, &error_message(true, error_code, &source))
}

#[unsafe(no_mangle)]
pub extern "C" fn automatic_error_step(_record: u32) -> i32 {
    DONE
}

/// The two rows of `[exception action]` that do something.
const CANCEL_ON_MATCH: u32 = 1;
const SET_ON_MATCH: u32 = 2;
/// The rows of `type of dialog` that show warnings too; the first four but 0, `no dialog`, show errors.
const ALL_WITH_DIALOG: core::ops::RangeInclusive<u32> = 1..=4;
const SHOWS_WARNINGS: core::ops::RangeInclusive<u32> = 3..=4;
/// Added to the record's `type of dialog` when the dialog has no link to search for the code.
const WITHOUT_LINK: u32 = 16;

/// An error as the handler decides it.
struct Decided {
    status: bool,
    code: i32,
    source: Vec<u8>,
}

impl Decided {
    /// Error in's when it is an error; else the one of `error_code`, when it is not 0, and the source at `source_cell`; else what
    /// came in, a warning or nothing (measured, reports/2026-12-25-errors-and-run.md §a).
    unsafe fn of(error_in: u32, error_code: i32, source_cell: u32) -> Decided {
        let bytes = |cell| unsafe { block_bytes(cell) }.to_vec();
        if unsafe { !has_error(error_in) } && error_code != 0 {
            return Decided { status: true, code: error_code, source: bytes(source_cell) };
        }
        Decided { status: unsafe { has_error(error_in) }, code: unsafe { code(error_in) }, source: bytes(error_in + ERROR_SOURCE) }
    }

    /// The same after `[exception action]`: an error or a warning of that code, and of that source unless it is empty, is
    /// cancelled, or made an error.
    fn after_exception(self, action: u32, exception_code: i32, exception_source: &[u8]) -> Decided {
        let matches = self.code == exception_code && (exception_source.is_empty() || exception_source == origin_of(&self.source));
        match action {
            CANCEL_ON_MATCH if matches => Decided { status: false, code: 0, source: Vec::new() },
            SET_ON_MATCH if matches => Decided { status: true, ..self },
            _ => self,
        }
    }

    fn is_warning(&self) -> bool {
        !self.status && self.code != 0
    }
}

/// The codes and the descriptions the user gives, from the cells of their arrays.
unsafe fn user_codes<'a>(codes: u32, descriptions: u32) -> UserCodes<'a> {
    let (start, sizes) = unsafe { array_elements(codes, 1) };
    let count = sizes.first().copied().unwrap_or(0);
    let codes = if count == 0 { &[][..] } else { unsafe { core::slice::from_raw_parts(start as *const i32, count) } };
    UserCodes { codes, descriptions: unsafe { string_array_cells(descriptions) }.map(|cell| unsafe { block_bytes(cell) }).collect() }
}

/// The General Error Handler, and the Simple one, which is it with nothing in the inputs it does not have (DT-043, DT-159): decides
/// its error, writes error out, source out and message, and shows the dialog of its type.
#[unsafe(no_mangle)]
pub extern "C" fn error_handler_begin(
    record: u32, error_in: u32, error_code: i32, source_cell: u32, dialog_type: u32, action: u32, exception_code: i32, exception_source: u32, codes: u32, descriptions: u32, shows_link: u32, error_out: u32,
    source_out: u32, message: u32,
) -> i32 {
    let user = unsafe { user_codes(codes, descriptions) };
    let decided = unsafe { Decided::of(error_in, error_code, source_cell) }.after_exception(action, exception_code, unsafe { block_bytes(exception_source) });
    let is_shown = ALL_WITH_DIALOG.contains(&dialog_type) && (decided.status || (decided.is_warning() && SHOWS_WARNINGS.contains(&dialog_type)));
    // A warning that a dialog leaves out is no error in the message either (measured), but it is with no dialog at all.
    let is_silenced = decided.is_warning() && ALL_WITH_DIALOG.contains(&dialog_type) && !is_shown;
    let text = if is_silenced { error_message(false, 0, b"") } else { message_with(decided.status, decided.code, &decided.source, &user) };
    unsafe {
        write(error_out, decided.status, decided.code, &decided.source);
        write_block(source_out, &decided.source);
        write_block(message, &text);
    }
    if !is_shown {
        return DONE;
    }
    let has_link = shows_link != 0 && decided.status && !user.codes.contains(&decided.code);
    put(record, DIALOG_TYPE, dialog_type | if has_link { 0 } else { WITHOUT_LINK });
    ask(record, Dialog::ErrorHandler, decided.status, decided.code, &decided.source, &text)
}

#[unsafe(no_mangle)]
pub extern "C" fn error_handler_step(_record: u32) -> i32 {
    DONE
}

/// Find First Error: error in when it is an error, or when none of the codes is; else the first code that is not 0, a warning's
/// too, with the line of its place in `messages`, empty when there is none (measured).
#[unsafe(no_mangle)]
pub extern "C" fn find_first_error(error_out: u32, codes: u32, error_in: u32, messages: u32) {
    let UserCodes { codes, .. } = unsafe { user_codes(codes, 0) };
    let first = codes.iter().position(|code| *code != 0).filter(|_| unsafe { !has_error(error_in) });
    match first {
        Some(place) => unsafe { write(error_out, true, codes[place], line_of(block_bytes(messages), place)) },
        None => unsafe { pass_on(error_out, error_in) },
    }
}

/// The line `place` of `text`, whose lines end at LF, CR or both.
fn line_of(text: &[u8], place: usize) -> &[u8] {
    let mut rest = text;
    for _ in 0..place {
        let Some(end) = rest.iter().position(|byte| matches!(byte, b'\n' | b'\r')) else { return b"" };
        rest = rest[end..].strip_prefix(b"\r\n").unwrap_or(&rest[end + 1..]);
    }
    rest.split(|byte| matches!(byte, b'\n' | b'\r')).next().unwrap_or(b"")
}

/// Error Cluster From Error Code and an Error Ring with its call chain: the source is the OVIs the node runs in, the top one last, the `reason` after
/// "<ERR>" when there is one, and the call chain when it is asked for (measured on a top level; how LabVIEW writes one of several
/// is not: here each on a line).
#[unsafe(no_mangle)]
pub extern "C" fn error_of_code(error_out: u32, status: i32, code: i32, reason: u32, with_chain: i32, chain_index: i32) {
    let reason = unsafe { block_bytes(reason) };
    let names = unsafe { call_chain(chain_index as usize) };
    let mut source = names.clone();
    if !reason.is_empty() {
        source.extend_from_slice(b"<ERR>\n");
        source.extend_from_slice(reason);
    }
    if with_chain != 0 {
        source.extend_from_slice(if reason.is_empty() { b"<APPEND>\n\n" } else { b"\n\n\n" });
        source.extend_from_slice(b"<b>Complete call chain:</b>");
        for name in names.split(|byte| *byte == b'>').map(|name| name.strip_suffix(b"-").unwrap_or(name)) {
            source.extend_from_slice(b"\n     ");
            source.extend_from_slice(name);
        }
    }
    unsafe { write(error_out, status != 0, code, &source) };
}

/// An Error Ring that leaves out the call chain: only its `reason`, after LabVIEW's mark in small letters, or nothing (measured).
#[unsafe(no_mangle)]
pub extern "C" fn error_without_place(error_out: u32, status: i32, code: i32, reason: u32) {
    let reason = unsafe { block_bytes(reason) };
    let source = if reason.is_empty() { Vec::new() } else { [b"<err>", reason].concat() };
    unsafe { write(error_out, status != 0, code, &source) };
}

/// Merge Errors with an array among its inputs: `count` pairs in `inputs`, the address of an error cluster, or the cell of an array
/// of them, and whether it is an array; `error_bytes` go from one
/// error of an array to the next. The first error from the top counts, then the first warning; with neither, no error at all,
/// its source too (measured).
#[unsafe(no_mangle)]
pub unsafe extern "C" fn merge_errors(error_out: u32, inputs: *const [u32; 2], count: u32, error_bytes: u32) {
    let clusters: Vec<u32> = unsafe { core::slice::from_raw_parts(inputs, count as usize) }
        .iter()
        .flat_map(|&[value, is_array]| {
            if is_array == 0 {
                return alloc::vec![value];
            }
            let (start, sizes) = unsafe { array_elements(value, 1) };
            (0..sizes.first().copied().unwrap_or(0)).map(|index| start as u32 + index as u32 * error_bytes).collect()
        })
        .collect();
    let error = clusters.iter().find(|cluster| unsafe { has_error(**cluster) });
    match error.or_else(|| clusters.iter().find(|cluster| unsafe { code(**cluster) } != 0)) {
        Some(cluster) => unsafe { pass_on(error_out, *cluster) },
        None => unsafe { write(error_out, false, 0, b"") },
    }
}
