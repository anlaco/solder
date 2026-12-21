//! VISA Open, Write, Read and Close (DT-066), computed inside the module (DT-128) as core/runtime/instrument-io.mjs
//! computed them: each is a `_begin` the node calls with its inputs and the places of its outputs, which asks the host
//! for the I/O alone (visa_record.rs), and a `_step` it calls once the host has answered; both answer DONE or
//! REQUEST_WAITS. Measured in LabVIEW 2026 Q3 with NI-VISA 26.5 (labview-captures/reports/2026-10-25-visa-read-socket.md,
//! 2026-10-26-visa-edges.md, 2026-11-27-visa-close-error-in.md).

use alloc::vec::Vec;

use crate::error_out::{has_error, pass_on, pass_warning, source_of, write};
use crate::file_record::put_word;
use crate::memory::{block_bytes, write_block};
use crate::visa_record::{Record, Request, DONE};

const VISA_OPEN: &[u8] = b"VISA Open";
const VISA_WRITE: &[u8] = b"VISA Write";
const VISA_READ: &[u8] = b"VISA Read";
const VISA_CLOSE: &[u8] = b"VISA Close";

/// VISA's VI_SUCCESS.
const VI_SUCCESS: i32 = 0;
/// A VISA resource name cluster: the name's cell, then the session.
const RESOURCE_SESSION: u32 = 4;

// The inputs every function keeps in its record, in this order; Write and Read keep their count's place after them.
const ERROR_IN: usize = 0;
const ERROR_OUT: usize = 1;
const CHAIN: usize = 2;
const COUNT_OUT: usize = 3;

/// The resource cluster at `incoming` copied into the node's own at `outgoing`: the resource name passes through.
pub fn pass_resource(outgoing: u32, incoming: u32) {
    let name: Vec<u8> = unsafe { block_bytes(incoming) }.to_vec();
    unsafe { write_block(outgoing, &name) };
    put_word(outgoing + RESOURCE_SESSION, unsafe { *((incoming + RESOURCE_SESSION) as usize as *const u32) });
}

/// The error out of a function that ran: a warning that came in is passed on unless the function has its own status
/// (unverified which wins); an error or a warning of its own carries the function and where it ran.
fn finish(record: Record, function_name: &[u8]) -> i32 {
    let (error_in, error_out) = (record.input(ERROR_IN), record.input(ERROR_OUT));
    let status = record.answer_status();
    unsafe {
        if status == VI_SUCCESS {
            pass_warning(error_out, error_in);
        } else {
            write(error_out, status < 0, status, &source_of(function_name, None, record.input(CHAIN) as i32));
        }
    }
    DONE
}

/// What every function but Close does first: the resource name passes and, with an error in, the error passes
/// unchanged and nothing else is done (measured). Answers whether the work goes on.
fn begin(resource_in: u32, error_in: u32, resource_out: u32, error_out: u32) -> bool {
    pass_resource(resource_out, resource_in);
    if unsafe { has_error(error_in) } {
        unsafe { pass_on(error_out, error_in) };
        return false;
    }
    true
}

/// Every Open gives a session of its own (measured: a new refnum each time); its name out is the resource as VISA
/// writes it, which the host writes into the resource out (DT-070 §2).
#[unsafe(no_mangle)]
pub extern "C" fn visa_open_begin(record: u32, resource_in: u32, timeout_ms: u32, error_in: u32, resource_out: u32, error_out: u32, chain_index: i32) -> i32 {
    let record = Record(record);
    record.keep_inputs(&[error_in, error_out, chain_index as u32]);
    if !begin(resource_in, error_in, resource_out, error_out) {
        return DONE;
    }
    record.set_number(timeout_ms);
    record.ask(Request::Open, resource_out)
}

#[unsafe(no_mangle)]
pub extern "C" fn visa_open_step(record: u32) -> i32 {
    finish(Record(record), VISA_OPEN)
}

/// VISA Write: the return count is 0 until the host answers it.
#[unsafe(no_mangle)]
pub extern "C" fn visa_write_begin(record: u32, resource_in: u32, buffer: u32, error_in: u32, resource_out: u32, count_out: u32, error_out: u32, chain_index: i32) -> i32 {
    let record = Record(record);
    record.keep_inputs(&[error_in, error_out, chain_index as u32, count_out]);
    put_word(count_out, 0);
    if !begin(resource_in, error_in, resource_out, error_out) {
        return DONE;
    }
    record.set_data(buffer);
    record.ask(Request::Write, resource_out)
}

#[unsafe(no_mangle)]
pub extern "C" fn visa_write_step(record: u32) -> i32 {
    let record = Record(record);
    put_word(record.input(COUNT_OUT), record.answer_count());
    finish(record, VISA_WRITE)
}

/// VISA Read: the buffer is empty and the count 0 until the host answers them.
#[unsafe(no_mangle)]
pub extern "C" fn visa_read_begin(record: u32, resource_in: u32, byte_count: u32, error_in: u32, resource_out: u32, buffer_cell: u32, count_out: u32, error_out: u32, chain_index: i32) -> i32 {
    let record = Record(record);
    record.keep_inputs(&[error_in, error_out, chain_index as u32, count_out]);
    unsafe { write_block(buffer_cell, &[]) };
    put_word(count_out, 0);
    if !begin(resource_in, error_in, resource_out, error_out) {
        return DONE;
    }
    record.set_number(byte_count);
    record.set_data(buffer_cell);
    record.ask(Request::Read, resource_out)
}

#[unsafe(no_mangle)]
pub extern "C" fn visa_read_step(record: u32) -> i32 {
    let record = Record(record);
    put_word(record.input(COUNT_OUT), record.answer_count());
    finish(record, VISA_READ)
}

/// VISA Close runs with an error in too, which it gives out unchanged (measured): a Read that timed out does not leave
/// its session open. Closing a session that is not open is a warning, not an error (measured).
#[unsafe(no_mangle)]
pub extern "C" fn visa_close_begin(record: u32, resource_in: u32, error_in: u32, error_out: u32, chain_index: i32) -> i32 {
    let record = Record(record);
    record.keep_inputs(&[error_in, error_out, chain_index as u32]);
    record.ask(Request::Close, resource_in)
}

#[unsafe(no_mangle)]
pub extern "C" fn visa_close_step(record: u32) -> i32 {
    let record = Record(record);
    let (error_in, error_out) = (record.input(ERROR_IN), record.input(ERROR_OUT));
    if unsafe { has_error(error_in) } {
        unsafe { pass_on(error_out, error_in) };
        return DONE;
    }
    finish(record, VISA_CLOSE)
}
