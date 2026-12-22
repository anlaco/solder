//! The Call Library Function Node answered in Rust (DT-144): `io.library_request(record)`, whose computing the module
//! does itself (native/solder-library/src/library_call.rs). The import reads the call's message on the Run's thread,
//! parks the clump and makes the call on an I/O thread (or the library UI thread); the answer's message is written back
//! by the Run's driver when it drains the queue of finished operations ([`crate::completions`]). The call is made in the
//! library host, another process, where one is used (a built application, DT-145 §3), and in this process otherwise. For
//! V8 the same call goes through core/runtime/library-requests.mjs and the addon, always in the process.

use solder_io::{LibraryRequest, asks_for_ui_thread, run_on_library_ui_thread};
use solder_library_host::client as library_host;
use wasmtime::{Caller, Error, SharedMemory};

use crate::completions::{self, Completion, Output};
use crate::{io_threads, memory_cells};

/// The record's cells: the call's message and the answer's (library_call.rs).
const REQUEST_CELL: u32 = 0;
const ANSWER_CELL: u32 = 4;
/// What the import answers its clump with: the answer is in the record.
const ANSWERED: i32 = 0;

/// Answers `io.library_request(record)` for the Run `run` over `memory`: parks the clump and starts the call.
pub fn library_request<H>(caller: &mut Caller<'_, H>, memory: &SharedMemory, run: u32, record: i32) -> Result<i32, Error> {
    let record = record as u32;
    let message = memory_cells::block_bytes(memory, (record + REQUEST_CELL) as i32)?;
    let ui_thread = asks_for_ui_thread(&message).map_err(Error::msg)?;
    // Straight to the thread that makes the call: a hop through an I/O thread would only wait for the UI thread.
    let start = if ui_thread { run_on_library_ui_thread } else { io_threads::run };
    completions::start_external_on(caller, run, start, move || {
        let bytes = answer(run, ui_thread, message)?;
        Ok(Completion { answer: ANSWERED, outputs: vec![Output::Block { cell: record + ANSWER_CELL, bytes }] })
    })?;
    Ok(ANSWERED)
}

/// Makes the call of `message` and gives its answer's message, on the thread the call wants.
fn answer(run: u32, ui_thread: bool, message: Vec<u8>) -> Result<Vec<u8>, String> {
    if library_host::is_used() {
        return library_host::call(run, ui_thread, message);
    }
    Ok(LibraryRequest::decode(&message)?.answer_here())
}
