//! The record of a dialog to the user (DT-141, DT-176), which `io.dialog_request(record)` hands to the host: which dialog, what it
//! says, and where the host writes the button pressed. The host reads it in core/runtime/dialog-requests.mjs and in
//! native/solder-engine/src/run_host/questions.rs.

use crate::file_record::REQUEST_WAITS;
use crate::memory::write_block;

pub const KIND: usize = 0;
pub const DIALOG_TYPE: usize = 4;
pub const STATUS: usize = 8;
pub const CODE: usize = 12;
pub const SOURCE_CELL: usize = 16;
pub const MESSAGE_CELL: usize = 20;
pub const NODE: usize = 24;
/// The place of the button pressed, from 0 on the left, or -1 when the window was closed: the host's answer.
pub const BUTTON_PRESSED: usize = 28;
/// A cell for the text of each button, as many as `DIALOG_TYPE` says in a dialog of buttons.
const BUTTON_CELLS: usize = 32;
const CELL_BYTES: usize = 4;
const CLOSED: i32 = -1;

/// Which dialog the host is asked for, numbered as the hosts read them.
#[repr(u32)]
pub enum Dialog {
    /// Automatic error handling's: Continue or Stop, for the node `NODE` of the compiled OVI's `automaticos`.
    Automatic = 1,
    /// The Simple and the General Error Handler's, of their `type of dialog`.
    ErrorHandler = 2,
    /// A message and its buttons.
    Buttons = 3,
}

pub fn put(record: u32, field: usize, value: u32) {
    unsafe { *((record as usize + field) as *mut u32) = value };
}

/// Fills the record with `message` and the text of each button, and asks for the dialog.
pub fn ask_with_buttons(record: u32, message: &[u8], buttons: &[&[u8]]) -> i32 {
    put(record, KIND, Dialog::Buttons as u32);
    put(record, DIALOG_TYPE, buttons.len() as u32);
    put(record, BUTTON_PRESSED, CLOSED as u32);
    unsafe { write_block(record + MESSAGE_CELL as u32, message) };
    for (place, button) in buttons.iter().enumerate() {
        unsafe { write_block(record + (BUTTON_CELLS + place * CELL_BYTES) as u32, button) };
    }
    REQUEST_WAITS
}
