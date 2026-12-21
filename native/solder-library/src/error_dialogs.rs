//! The error dialogs computed inside the module (DT-141): automatic error handling and the Simple Error Handler (DT-043)
//! decide their error, compose its message and write their outputs here; the host is only asked to show the dialog,
//! through `io.dialog_request(record)`, whose answer is the button pressed (core/runtime/dialog-requests.mjs for V8 and
//! the editor). Each is a `_begin` the node calls and a `_step` it calls after the host answers, as the file functions
//! are (core/compiler/nodes/request-steps.ts).
//!
//! The record (core/compiler/nodes/error-dialogs.ts `DIALOG_RECORD_BYTES`): what to show, and two cells of its own for
//! the source and the composed message.

use crate::error_message::error_message;
use crate::error_out::{code, has_error, write};
use crate::file_record::{DONE, REQUEST_WAITS};
use crate::memory::{block_bytes, write_block};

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
    /// The Simple Error Handler's, of its `type of dialog`.
    SimpleErrorHandler = 2,
}

/// The error cluster's source cell (core/compiler/wasm-types.ts, clusterLayout(ERROR)).
const ERROR_SOURCE: u32 = 8;

fn put(record: u32, field: usize, value: u32) {
    unsafe { *((record as usize + field) as *mut u32) = value };
}

/// Fills the record with the dialog to show for the error `status`, `code`, `source`, and asks for it.
fn ask(record: u32, dialog: Dialog, status: bool, error_code: i32, source: &[u8]) -> i32 {
    put(record, KIND, dialog as u32);
    put(record, STATUS, u32::from(status));
    put(record, CODE, error_code as u32);
    unsafe {
        write_block(record + SOURCE_CELL as u32, source);
        write_block(record + MESSAGE_CELL as u32, &error_message(status, error_code, source));
    }
    REQUEST_WAITS
}

/// Automatic error handling (DT-043): the error out at `error_out` of the node `node_index` of `automaticos`, which
/// carries an error, is shown; the host ends the Run on Stop.
#[unsafe(no_mangle)]
pub extern "C" fn automatic_error_begin(record: u32, error_out: u32, node_index: u32) -> i32 {
    put(record, NODE, node_index);
    let source = unsafe { block_bytes(error_out + ERROR_SOURCE) }.to_vec();
    ask(record, Dialog::Automatic, true, unsafe { code(error_out) }, &source)
}

#[unsafe(no_mangle)]
pub extern "C" fn automatic_error_step(_record: u32) -> i32 {
    DONE
}

/// The Simple Error Handler (DT-043): its error is error in's, or, with none there and a code that is not 0, the one of
/// `error_code` and the source at `source_cell` (unverified in LabVIEW: a warning at error in). Writes error out, source
/// out and message, and shows the dialog only for an error. `dialog_type` other than 1 is unverified in LabVIEW: the
/// host is told it and shows the same dialog, as before.
#[unsafe(no_mangle)]
pub extern "C" fn simple_error_handler_begin(record: u32, error_in: u32, error_code: i32, source_cell: u32, dialog_type: u32, error_out: u32, source_out: u32, message: u32) -> i32 {
    let takes_code = unsafe { !has_error(error_in) } && error_code != 0;
    let (status, decided_code, source) = if takes_code {
        (true, error_code, unsafe { block_bytes(source_cell) }.to_vec())
    } else {
        (unsafe { has_error(error_in) }, unsafe { code(error_in) }, unsafe { block_bytes(error_in + ERROR_SOURCE) }.to_vec())
    };
    unsafe {
        write(error_out, status, decided_code, &source);
        write_block(source_out, &source);
        write_block(message, &error_message(status, decided_code, &source));
    }
    if !status {
        return DONE;
    }
    put(record, DIALOG_TYPE, dialog_type);
    ask(record, Dialog::SimpleErrorHandler, status, decided_code, &source)
}

#[unsafe(no_mangle)]
pub extern "C" fn simple_error_handler_step(_record: u32) -> i32 {
    DONE
}
