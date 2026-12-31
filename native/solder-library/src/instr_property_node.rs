//! The Property Node of a VISA session (class Instr, DT-072 §5), computed inside the module (DT-143) as the VISA
//! functions are (visa.rs, DT-128): the host answers only what the session holds, one attribute at a time, over the
//! same request record. Measured in LabVIEW 2026 Q3 with NI-VISA 26.5
//! (labview-captures/reports/2026-10-26-visa-property-node-behavior.md): the node opens a name that has no live session,
//! as Write and Read do, and a row's error names the row alone.

use alloc::vec::Vec;

use crate::error_out::{has_error, pass_on, pass_warning, write};
use crate::memory::block_bytes;
use crate::property_rows::{error_source, Row, Rows};
use crate::visa::pass_resource;
use crate::visa_record::{Record, Request, DONE};

/// The properties the module answers itself, from the resource name; the others are the host's attributes, numbered as
/// `INSTR_PROPERTIES` of core/compiler/nodes/instr-properties.ts.
const RESOURCE_NAME: u32 = 1;
const RESOURCE_CLASS: u32 = 2;
const TIMEOUT: u32 = 3;

/// VI_ERROR_NSUP_ATTR_STATE: a value the attribute does not take (measured).
const UNSUPPORTED_VALUE: i32 = -1073807330;
/// The largest Timeout Value VISA takes: 2147483648 and above are refused (measured).
const LARGEST_TIMEOUT_MS: i64 = 2147483647;

// The inputs the node keeps in its record.
const TABLE: usize = 0;
const RECORDS: usize = 1;
const ERROR_OUT: usize = 2;
const CHAIN: usize = 3;
const RESOURCE_OUT: usize = 4;
const IGNORE_ERRORS: usize = 5;
/// The row whose answer the host is asked for; SESSION_ROW while it is asked for the session.
const CURRENT_ROW: usize = 6;
const SESSION_ROW: u32 = u32::MAX;

#[unsafe(no_mangle)]
pub extern "C" fn instr_property_node_begin(record: u32, table: u32, records: u32, resource_in: u32, ignore_errors: u32, error_in: u32, resource_out: u32, error_out: u32, chain_index: i32) -> i32 {
    let record = Record(record);
    record.keep_inputs(&[table, records, error_out, chain_index as u32, resource_out, ignore_errors, SESSION_ROW]);
    pass_resource(resource_out, resource_in);
    if unsafe { has_error(error_in) } {
        Rows::new(table, records).give_defaults(0);
        unsafe { pass_on(error_out, error_in) };
        return DONE;
    }
    // What error out holds unless a row fails.
    unsafe { pass_warning(error_out, error_in) };
    record.ask(Request::Session, resource_out)
}

#[unsafe(no_mangle)]
pub extern "C" fn instr_property_node_step(record: u32) -> i32 {
    let record = Record(record);
    let rows = Rows::new(record.input(TABLE), record.input(RECORDS));
    let status = record.answer_status();
    let current = record.input(CURRENT_ROW);
    if current == SESSION_ROW {
        if status < 0 {
            rows.give_defaults(0);
            fail(record, 0, status);
            return DONE;
        }
        return run_from(record, rows, 0);
    }
    let index = current as usize;
    let row = rows.row(index);
    if status < 0 {
        return row_failed(record, rows, index, status);
    }
    if !row.writes() {
        give_attribute(row, record.answer_count());
    }
    run_from(record, rows, index + 1)
}

/// Runs the rows from `first` on, until one has to ask the host.
fn run_from(record: Record, rows: Rows, first: usize) -> i32 {
    for index in first..rows.count {
        let row = rows.row(index);
        match row.property() {
            RESOURCE_NAME => row.set_string(resource_name(record)),
            RESOURCE_CLASS => row.set_string(&resource_class(resource_name(record))),
            TIMEOUT if row.writes() && row.bits() > LARGEST_TIMEOUT_MS => return row_failed(record, rows, index, UNSUPPORTED_VALUE),
            attribute => {
                record.keep_input(CURRENT_ROW, index as u32);
                record.set_data(attribute);
                if !row.writes() {
                    return record.ask(Request::GetAttribute, record.input(RESOURCE_OUT));
                }
                record.set_number(if row.is_boolean() { u32::from(row.boolean()) } else { row.bits() as u32 });
                return record.ask(Request::SetAttribute, record.input(RESOURCE_OUT));
            }
        }
    }
    DONE
}

/// The row at `index` failed: it stops the node, or with Ignore Errors inside Node the rows after it still run.
fn row_failed(record: Record, rows: Rows, index: usize, status: i32) -> i32 {
    rows.row(index).give_default();
    if !unsafe { has_error(record.input(ERROR_OUT)) } {
        fail(record, index, status);
    }
    if record.input(IGNORE_ERRORS) != 0 {
        return run_from(record, rows, index + 1);
    }
    rows.give_defaults(index + 1);
    DONE
}

fn fail(record: Record, index: usize, status: i32) {
    unsafe { write(record.input(ERROR_OUT), true, status, &error_source(Some(index), record.input(CHAIN) as i32)) };
}

fn give_attribute(row: Row, value: u32) {
    if row.is_boolean() {
        row.set_boolean(value != 0);
    } else {
        row.set_bits(i64::from(value));
    }
}

fn resource_name<'a>(record: Record) -> &'a [u8] {
    unsafe { block_bytes(record.input(RESOURCE_OUT)) }
}

/// A resource's class, the last part of its name: `SOCKET` for `TCPIP0::…::SOCKET` (measured), `INSTR` for
/// `ASRL1::INSTR`; an alias such as `COM1` is taken as `INSTR` (unverified).
fn resource_class(name: &[u8]) -> Vec<u8> {
    match name.windows(2).rposition(|pair| pair == b"::") {
        Some(separator) => name[separator + 2..].to_ascii_uppercase(),
        None => b"INSTR".to_vec(),
    }
}
