//! The store of globals (DT-116) for JavaScript: what a Run on V8 asks in Node, what the I/O process serves to a page's
//! Runs (`core/runtime/io-protocol.mjs`), and what the editor uses to forget a global nothing uses any more. The same
//! store the engine's native imports reach, so a Run on V8 and one on wasmtime in this process see one value.

use napi::bindgen_prelude::Buffer;
use napi_derive::napi;
use solder_engine::globals;

/// The slot of the item with this signature, of the global `global_key`.
#[napi]
pub fn global_slot(global_key: String, signature: String) -> u32 {
    globals::slot_of(&global_key, &signature)
}

/// The item's flat bytes, or null while it has no value.
#[napi]
pub fn global_read(slot: u32) -> Option<Buffer> {
    globals::read(slot).map(Buffer::from)
}

/// The item's value becomes `bytes`.
#[napi]
pub fn global_write(slot: u32, bytes: Buffer) {
    globals::write(slot, &bytes);
}

/// The item's value becomes `bytes` if it has none yet; whether it did.
#[napi]
pub fn global_init(slot: u32, bytes: Buffer) -> bool {
    globals::init(slot, &bytes)
}

/// How many times the item has changed, which an open front panel of the global compares before reading it; null for
/// a slot that does not exist. A count past 2^53 would lose its last digits as a JavaScript number, a change missed
/// only if exactly that many came between two looks.
#[napi]
pub fn global_changes(slot: u32) -> Option<f64> {
    globals::changes(slot).map(|count| count as f64)
}

/// Every item of the global `global_key` loses its value.
#[napi]
pub fn global_forget(global_key: String) {
    globals::forget(&global_key);
}
