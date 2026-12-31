//! One and Two Button Dialog (DT-176): the message and the buttons they show. What the button pressed means is the node's
//! (core/compiler/nodes/button-dialogs.ts).

use crate::dialog_record::ask_with_buttons;
use crate::file_record::DONE;
use crate::memory::block_bytes;

/// The text of the button named at `cell`: `usual` when the name is empty or not wired (measured).
unsafe fn button_text<'a>(cell: u32, usual: &'a [u8]) -> &'a [u8] {
    match unsafe { block_bytes(cell) } {
        b"" => usual,
        name => name,
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn one_button_dialog_begin(record: u32, message: u32, button: u32) -> i32 {
    unsafe { ask_with_buttons(record, block_bytes(message), &[button_text(button, b"OK")]) }
}

#[unsafe(no_mangle)]
pub extern "C" fn one_button_dialog_step(_record: u32) -> i32 {
    DONE
}

#[unsafe(no_mangle)]
pub extern "C" fn two_button_dialog_begin(record: u32, message: u32, true_button: u32, false_button: u32) -> i32 {
    unsafe { ask_with_buttons(record, block_bytes(message), &[button_text(true_button, b"OK"), button_text(false_button, b"Cancel")]) }
}

#[unsafe(no_mangle)]
pub extern "C" fn two_button_dialog_step(_record: u32) -> i32 {
    DONE
}
