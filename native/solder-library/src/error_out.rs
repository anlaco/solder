//! The error cluster a function computed inside the module leaves (DT-120), as the runtime's formatError and
//! functionSource did: the one that came in, or its own with a source that names the function, the row it is about and
//! the OVIs it ran in, "Format Into String (arg 2) in Parse Reply.ovi->Instrument Protocol.ovi" (spec/04 Rule 21k).
//!
//! The error cluster (core/compiler/wasm-types.ts, clusterLayout(ERROR)): status I32 at 0, code I32 at 4, the source's
//! cell at 8. The call chain is a table the compiler writes (core/compiler/call-chain.ts) at the address in
//! `SCHEDULER + HEADER.callChain`: for each OVI of the module, the block of its name (0 for none) and the cell where
//! its caller writes its own index before calling it (none for the top level).

use alloc::vec::Vec;

use crate::decimal::decimal;
use crate::memory::{block_bytes, write_block};

const STATUS: usize = 0;
const CODE: usize = 4;
const SOURCE: usize = 8;
/// `SCHEDULER + HEADER.callChain` (core/compiler/scheduler-layout.ts).
const CALL_CHAIN_ADDRESS: usize = 144 + 124;
const ENTRY_BYTES: usize = 8;
const CALLER_CELL: usize = 4;
/// The caller cell of the top level: it has none.
const NO_CALLER: u32 = u32::MAX;
const STRING_HEADER_BYTES: usize = 4;

unsafe fn word(address: usize) -> u32 {
    unsafe { *(address as *const u32) }
}

/// Is the error cluster at `cluster` an error?
pub unsafe fn has_error(cluster: u32) -> bool {
    unsafe { word(cluster as usize + STATUS) != 0 }
}

/// Copies the error cluster `incoming` into `outgoing`.
pub unsafe fn pass_on(outgoing: u32, incoming: u32) {
    let (outgoing, incoming) = (outgoing as usize, incoming as usize);
    unsafe {
        *((outgoing + STATUS) as *mut u32) = word(incoming + STATUS);
        *((outgoing + CODE) as *mut u32) = word(incoming + CODE);
        write_block((outgoing + SOURCE) as u32, block_bytes((incoming + SOURCE) as u32));
    }
}

/// Writes an error of `code` into `outgoing`, its source naming the function (`function_name`, a string's cell), the
/// row `arg` (1-based) when it is about one, and the OVIs from the one at `chain_index` up to the top level.
pub unsafe fn raise(outgoing: u32, code: i32, function_name: u32, arg: Option<usize>, chain_index: i32) {
    let source = unsafe { source_of(block_bytes(function_name), arg, chain_index) };
    unsafe { write(outgoing, true, code, &source) };
}

/// A function's error source: its name, the row it is about and the OVIs it ran in,
/// "Format Into String (arg 2) in Parse Reply.ovi->Instrument Protocol.ovi".
pub unsafe fn source_of(function_name: &[u8], arg: Option<usize>, chain_index: i32) -> Vec<u8> {
    let mut source = function_name.to_vec();
    if let Some(arg) = arg {
        source.extend_from_slice(b" (arg ");
        source.extend(decimal(arg as u64));
        source.push(b')');
    }
    let chain = unsafe { call_chain(chain_index as usize) };
    if !chain.is_empty() {
        source.extend_from_slice(b" in ");
        source.extend(chain);
    }
    source
}

/// The error cluster's code.
pub unsafe fn code(cluster: u32) -> i32 {
    unsafe { word(cluster as usize + CODE) as i32 }
}

/// Writes an error cluster into `outgoing`.
pub unsafe fn write(outgoing: u32, status: bool, code: i32, source: &[u8]) {
    let outgoing = outgoing as usize;
    unsafe {
        *((outgoing + STATUS) as *mut u32) = u32::from(status);
        *((outgoing + CODE) as *mut i32) = code;
        write_block((outgoing + SOURCE) as u32, source);
    }
}

/// What a function that raised nothing hands on: a warning that came in, else no error at all (its source dropped).
pub unsafe fn pass_warning(outgoing: u32, incoming: u32) {
    unsafe {
        if code(incoming) != 0 {
            pass_on(outgoing, incoming);
        } else {
            write(outgoing, false, 0, b"");
        }
    }
}

/// The names of the OVIs from the one at `index` up to the top level, joined by "->"; an unnamed one is left out.
pub unsafe fn call_chain(index: usize) -> Vec<u8> {
    let table = unsafe { word(CALL_CHAIN_ADDRESS) } as usize;
    let mut names: Vec<&[u8]> = Vec::new();
    let mut at = index;
    loop {
        // An OVI in a clone (DT-180) is named by the address of an entry of its own, always beyond the table.
        let in_clone = at >= table;
        let entry = if in_clone { at } else { table + at * ENTRY_BYTES };
        let name = unsafe { word(entry) } as usize;
        if name != 0 {
            let length = unsafe { word(name) } as usize;
            names.push(unsafe { core::slice::from_raw_parts((name + STRING_HEADER_BYTES) as *const u8, length) });
        }
        if in_clone {
            at = unsafe { word(entry + CALLER_CELL) } as usize;
            continue;
        }
        let caller_cell = unsafe { word(entry + CALLER_CELL) };
        if caller_cell == NO_CALLER {
            return names.join(b"->".as_slice());
        }
        at = unsafe { word(caller_cell as usize) } as usize;
    }
}
