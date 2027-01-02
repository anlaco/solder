//! The Property Node of a control or an indicator (DT-072), run inside the module (DT-143): its rows, top to bottom,
//! over the panel's state in the Run's memory (panel_state.rs). It never waits and asks no host.
//!
//! The rules are LabVIEW's, measured in labview-captures/reports/2026-10-30-panel-property-node-behavior.md,
//! 2026-11-03-control-reference-run.md and 2026-11-03-control-reference-errors.md: with an error in nothing runs, the
//! read rows give their defaults and the error passes; a warning in runs and passes; a failing row stops the node and
//! the rows after it give defaults, unless Ignore Errors inside Node is on, when every row runs and the error is still
//! given. The error names the row and, after "<APPEND>", the property; with Ignore Errors on, only the row.

use crate::error_out::{has_error, pass_on, pass_warning, write};
use crate::memory::{block_bytes, write_block};
use crate::event_run::with_events_locked;
use crate::list_rules::is_list_property;
use crate::panel_list::{read_list_property, write_list_property};
use crate::panel_state::{with_panel, PanelObject, ValueStorage, HEIGHT, LABEL, LEFT, TOP, VISIBLE, WIDTH};
use crate::property_rows::{error_source, Row, Rows};

/// Value read, or Value (Signaling) written, of a Boolean with a latch mechanical action (measured).
const LATCH_VALUE_READ: i32 = 1193;
/// A reference that is not a valid refnum (measured on a null refnum).
const INVALID_REFNUM: i32 = 1055;
/// A caption's row of a control that has none (measured on the Caption row; Caption.Text: unverified).
const NO_CAPTION: i32 = 1320;

/// The properties, numbered as `PANEL_PROPERTIES` of core/compiler/panel-state.ts.
mod property {
    pub const VALUE: u32 = 0;
    pub const VISIBLE: u32 = 1;
    pub const DISABLED: u32 = 2;
    pub const KEY_FOCUS: u32 = 3;
    pub const LABEL_TEXT: u32 = 4;
    pub const POSITION: u32 = 5;
    pub const BOUNDS: u32 = 6;
    pub const HAS_CAPTION: u32 = 7;
    pub const VALUE_SIGNALING: u32 = 9;
}

/// Runs the rows of `table` over `object`, or over the object `refnum` names when it is 0 (an explicit node).
#[unsafe(no_mangle)]
pub extern "C" fn panel_property_node(table: u32, records: u32, object: u32, refnum: u32, ignore_errors: u32, error_in: u32, error_out: u32, chain_index: i32) {
    let rows = Rows::new(table, records);
    if unsafe { has_error(error_in) } {
        rows.give_defaults(0);
        return unsafe { pass_on(error_out, error_in) };
    }
    let linked = if object != 0 { Some(PanelObject(object)) } else { PanelObject::of_refnum(refnum) };
    // A refnum that names no control fails the whole node, whatever a warning in said and with Ignore Errors on too; its
    // source names no row (measured, 2026-11-03-control-reference-errors.md Q2, Q3, Q6).
    let Some(object) = linked else {
        rows.give_defaults(0);
        return unsafe { write(error_out, true, INVALID_REFNUM, &error_source(None, chain_index)) };
    };
    match run_rows(rows, object, ignore_errors != 0) {
        None => unsafe { pass_warning(error_out, error_in) },
        Some((index, code)) => {
            let mut source = error_source(Some(index), chain_index);
            if ignore_errors == 0 {
                source.extend_from_slice(b"<APPEND>\nProperty Name: <b>");
                source.extend_from_slice(rows.row(index).name());
                source.extend_from_slice(b"</b>");
            }
            unsafe { write(error_out, true, code, &source) };
        }
    }
}

/// Runs the rows and gives the first that failed, with its code.
fn run_rows(rows: Rows, object: PanelObject, ignore_errors: bool) -> Option<(usize, i32)> {
    let mut failure = None;
    for index in 0..rows.count {
        let Err(code) = run_row(rows.row(index), object) else { continue };
        rows.row(index).give_default();
        failure = failure.or(Some((index, code)));
        if !ignore_errors {
            rows.give_defaults(index + 1);
            break;
        }
    }
    failure
}

fn run_row(row: Row, object: PanelObject) -> Result<(), i32> {
    match (row.property(), row.writes()) {
        (property::VALUE, true) => write_value(row, object),
        // Measured: labview-captures/reports/2026-12-22-event-structure-runtime-scripted.md.
        (property::VALUE_SIGNALING, _) if object.is_latch() => return Err(LATCH_VALUE_READ),
        (property::VALUE_SIGNALING, _) => signal_value(object, || write_value(row, object)),
        (property::VALUE, false) if object.is_latch() => return Err(LATCH_VALUE_READ),
        (property::VALUE, false) => read_value(row, object),
        (number, true) if is_list_property(number) => return write_list_property(row, object),
        (number, false) if is_list_property(number) => return read_list_property(row, object),
        (_, true) => return write_state(row, object),
        (_, false) => return read_state(row, object),
    }
    Ok(())
}

/// Value read from the object's record. The row's type is the object's: the wires of any other are broken.
fn read_value(row: Row, object: PanelObject) {
    match object.value_storage() {
        ValueStorage::F64 | ValueStorage::I64 => row.set_bits(object.scalar(true)),
        ValueStorage::F32 => row.set_bits(f64::from(f32::from_bits(object.scalar(false) as u32)).to_bits() as i64),
        ValueStorage::I32 if row.is_boolean() => row.set_boolean(object.scalar(false) as u32 != 0),
        ValueStorage::I32 => row.set_bits(object.scalar(false)),
        ValueStorage::String => object.read_string(|cell| row.set_string(unsafe { block_bytes(cell) })),
        ValueStorage::Flat => object.flatten_into(row.read_cell()),
    }
}

fn write_value(row: Row, object: PanelObject) {
    match object.value_storage() {
        ValueStorage::F64 | ValueStorage::I64 => object.set_scalar(row.bits(), true),
        ValueStorage::F32 => object.set_scalar(i64::from((f64::from_bits(row.bits() as u64) as f32).to_bits()), false),
        ValueStorage::I32 if row.is_boolean() => object.set_scalar(i64::from(row.boolean()), false),
        ValueStorage::I32 => object.set_scalar(object.kept(row.bits()), false),
        ValueStorage::String => object.write_string(|cell| unsafe { write_block(cell, row.string()) }),
        ValueStorage::Flat => object.write_flat(row.written_cell()),
    }
}

/// Runs `write`, which writes the object's Value, with its Value Change for the Event Structures that handle it (DT-146 §2).
fn signal_value(object: PanelObject, write: impl FnOnce()) {
    let Some(change) = object.value_change() else { return write() };
    with_events_locked(|| {
        object.flatten_into(change.old_cell);
        write();
        object.flatten_into(change.new_cell);
        change.raise();
    });
}

fn read_state(row: Row, object: PanelObject) -> Result<(), i32> {
    with_panel(|panel| {
        match row.property() {
            property::VISIBLE => row.set_boolean(panel.get(object, VISIBLE) != 0),
            property::DISABLED => row.set_bits(i64::from(panel.disabled(object))),
            property::KEY_FOCUS => row.set_boolean(panel.has_key_focus(object)),
            property::LABEL_TEXT => row.set_string(unsafe { block_bytes(object.0 + LABEL) }),
            property::POSITION => row.set_pair(panel.get(object, LEFT), panel.get(object, TOP)),
            property::BOUNDS => row.set_pair(panel.get(object, WIDTH), panel.get(object, HEIGHT)),
            // Solder's controls have no caption yet.
            property::HAS_CAPTION => row.set_boolean(false),
            _ => return Err(NO_CAPTION),
        }
        Ok(())
    })
}

fn write_state(row: Row, object: PanelObject) -> Result<(), i32> {
    let number = row.property();
    with_panel(|panel| {
        match number {
            property::VISIBLE => panel.set(object, VISIBLE, u32::from(row.boolean()), number),
            property::DISABLED => panel.set_disabled(object, row.bits() as u32, number),
            property::KEY_FOCUS => panel.set_key_focus(object, row.boolean(), number),
            property::LABEL_TEXT => {
                if unsafe { block_bytes(object.0 + LABEL) } != row.string() {
                    unsafe { write_block(object.0 + LABEL, row.string()) };
                    panel.note_change(object, number);
                }
            }
            property::POSITION => {
                let (left, top) = row.pair();
                panel.set(object, LEFT, left, number);
                panel.set(object, TOP, top, number);
            }
            _ => return Err(NO_CAPTION),
        }
        Ok(())
    })
}
