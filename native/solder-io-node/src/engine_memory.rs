//! A Run's memory for JavaScript (DT-114 §3): made, measured and grown, and reached either as an `ArrayBuffer` over its
//! pages (Node) or through the calls below (Electron, whose V8 refuses external buffers). The calls check their bounds
//! as a DataView does and read and write little-endian, as WebAssembly does; the atomics are sequentially consistent,
//! as WebAssembly's are, so a value written by a thread of the pool is seen whole.

use std::ffi::c_void;
use std::ptr::null_mut;
use std::sync::atomic::{AtomicI32, AtomicI64, Ordering};

use napi::bindgen_prelude::{BigInt, Uint8Array};
use napi::sys;
use napi::Env;
use napi_derive::napi;

use crate::engine_values::RawValue;

fn to_napi_error(error: solder_engine::Error) -> napi::Error {
    napi::Error::from_reason(format!("{error:?}"))
}

/// A new shared memory of `initial` pages that may grow to `maximum`; its id.
#[napi]
pub fn engine_new_memory(initial: u32, maximum: u32) -> napi::Result<u32> {
    solder_engine::new_memory(initial, maximum).map_err(to_napi_error)
}

pub fn registered_memory(id: u32) -> napi::Result<solder_engine::SharedMemory> {
    solder_engine::memory(id).ok_or_else(|| napi::Error::from_reason("the Run's memory is gone"))
}

/// The memory's size in bytes now.
#[napi]
pub fn engine_memory_size(id: u32) -> napi::Result<f64> {
    Ok(registered_memory(id)?.data_size() as f64)
}

/// Grows the memory by `pages`; the size it had, in pages, or -1 when it cannot grow.
#[napi]
pub fn engine_memory_grow(id: u32, pages: u32) -> napi::Result<i32> {
    Ok(registered_memory(id)?.grow(pages as u64).map_or(-1, |old| old as i32))
}

unsafe extern "C" fn keep_memory(_env: sys::napi_env, _data: *mut c_void, _hint: *mut c_void) {}

/// An `ArrayBuffer` over the memory as it is now, without copying. Node only: Electron refuses external buffers
/// (DT-114, `napi_no_external_buffers_allowed`), and there the memory is reached through calls.
#[napi]
pub fn engine_memory_buffer(env: Env, id: u32) -> napi::Result<RawValue> {
    let memory = registered_memory(id)?;
    let base = memory.data().as_ptr() as *mut c_void;
    let mut buffer = null_mut();
    // The memory stays mapped while it is registered, and its base never moves (its whole maximum is reserved).
    let status = unsafe { sys::napi_create_external_arraybuffer(env.raw(), base, memory.data_size(), Some(keep_memory), null_mut(), &mut buffer) };
    if status != sys::Status::napi_ok {
        return Err(napi::Error::from_reason(format!("this host gives no external buffers (N-API status {status})")));
    }
    Ok(RawValue(buffer))
}


thread_local! {
    /// The memory this thread reached last, with the registry's generation then: a call by calls is one access, and
    /// the registry's lock costs more than the access itself.
    static LAST_MEMORY: std::cell::RefCell<Option<(u32, u64, solder_engine::SharedMemory)>> = const { std::cell::RefCell::new(None) };
}

/// Memory `id`, from this thread's cache while no memory has been forgotten since it was looked up.
fn cached_memory(id: u32) -> napi::Result<solder_engine::SharedMemory> {
    let generation = solder_engine::registry_generation();
    let cached = LAST_MEMORY.with(|last| last.borrow().as_ref().filter(|(cached_id, cached_generation, _)| *cached_id == id && *cached_generation == generation).map(|(_, _, memory)| memory.clone()));
    if let Some(memory) = cached {
        return Ok(memory);
    }
    let memory = registered_memory(id)?;
    LAST_MEMORY.with(|last| *last.borrow_mut() = Some((id, generation, memory.clone())));
    Ok(memory)
}

/// V8's words when a DataView is read outside its bytes.
const OUT_OF_BOUNDS: &str = "Offset is outside the bounds of the DataView";

/// The address of `length` bytes at `address` in memory `id`, once they are inside it (and aligned to `alignment`).
fn place(id: u32, address: u32, length: usize, alignment: usize) -> napi::Result<*mut u8> {
    let memory = cached_memory(id)?;
    let start = address as usize;
    if start.checked_add(length).is_none_or(|end| end > memory.data_size()) {
        return Err(napi::Error::new(napi::Status::InvalidArg, OUT_OF_BOUNDS));
    }
    if start % alignment != 0 {
        return Err(napi::Error::new(napi::Status::InvalidArg, "an atomic access must be aligned to its size"));
    }
    // The memory stays mapped while it is registered; `data()` is its pages as cells, which other threads may change.
    Ok(unsafe { memory.data().as_ptr().add(start) }.cast::<u8>().cast_mut())
}

/// Reads `N` bytes at `address`, as they are now (another thread may be writing them, as with a DataView over shared
/// memory: the runtime takes a lock or an atomic for a value that must not tear).
fn read_bytes<const N: usize>(id: u32, address: u32) -> napi::Result<[u8; N]> {
    let source = place(id, address, N, 1)?;
    let mut bytes = [0u8; N];
    unsafe { std::ptr::copy_nonoverlapping(source, bytes.as_mut_ptr(), N) };
    Ok(bytes)
}

fn write_bytes(id: u32, address: u32, bytes: &[u8]) -> napi::Result<()> {
    let target = place(id, address, bytes.len(), 1)?;
    unsafe { std::ptr::copy_nonoverlapping(bytes.as_ptr(), target, bytes.len()) };
    Ok(())
}

/// The number kinds of `NUMBER_KINDS` in core/runtime/memory-access.mjs, by their code.
const INT8: u32 = 0;
const UINT8: u32 = 1;
const INT16: u32 = 2;
const UINT16: u32 = 3;
const INT32: u32 = 4;
const UINT32: u32 = 5;
const FLOAT32: u32 = 6;
const FLOAT64: u32 = 7;

fn unknown_kind(kind: u32) -> napi::Error {
    napi::Error::from_reason(format!("there is no number kind {kind}"))
}

/// The number of kind `kind` at `address`, as a DataView's getter gives it.
#[napi]
pub fn engine_memory_get(id: u32, address: u32, kind: u32) -> napi::Result<f64> {
    Ok(match kind {
        INT8 => i8::from_le_bytes(read_bytes(id, address)?) as f64,
        UINT8 => u8::from_le_bytes(read_bytes(id, address)?) as f64,
        INT16 => i16::from_le_bytes(read_bytes(id, address)?) as f64,
        UINT16 => u16::from_le_bytes(read_bytes(id, address)?) as f64,
        INT32 => i32::from_le_bytes(read_bytes(id, address)?) as f64,
        UINT32 => u32::from_le_bytes(read_bytes(id, address)?) as f64,
        FLOAT32 => f32::from_le_bytes(read_bytes(id, address)?) as f64,
        FLOAT64 => f64::from_le_bytes(read_bytes(id, address)?),
        _ => return Err(unknown_kind(kind)),
    })
}

/// ECMAScript's ToInt32 and ToUint32 share their bits: the number truncated modulo 2³².
fn wrap_to_u32(value: f64) -> u32 {
    if !value.is_finite() {
        return 0;
    }
    value.trunc().rem_euclid(4_294_967_296.0) as u32
}

/// Writes `value` as a number of kind `kind` at `address`, as a DataView's setter does.
#[napi]
pub fn engine_memory_set(id: u32, address: u32, kind: u32, value: f64) -> napi::Result<()> {
    let bits = wrap_to_u32(value);
    match kind {
        INT8 | UINT8 => write_bytes(id, address, &(bits as u8).to_le_bytes()),
        INT16 | UINT16 => write_bytes(id, address, &(bits as u16).to_le_bytes()),
        INT32 | UINT32 => write_bytes(id, address, &bits.to_le_bytes()),
        FLOAT32 => write_bytes(id, address, &(value as f32).to_le_bytes()),
        FLOAT64 => write_bytes(id, address, &value.to_le_bytes()),
        _ => Err(unknown_kind(kind)),
    }
}

/// The i64 at `address`, as a BigInt.
#[napi]
pub fn engine_memory_get_i64(id: u32, address: u32) -> napi::Result<BigInt> {
    Ok(BigInt::from(i64::from_le_bytes(read_bytes(id, address)?)))
}

/// Writes the BigInt `value` as an i64 at `address` (modulo 2⁶⁴, as setBigInt64 does).
#[napi]
pub fn engine_memory_set_i64(id: u32, address: u32, value: BigInt) -> napi::Result<()> {
    let (wrapped, _lossless) = value.get_i64();
    write_bytes(id, address, &wrapped.to_le_bytes())
}

/// A copy of `length` bytes at `address`.
#[napi]
pub fn engine_memory_read(id: u32, address: u32, length: u32) -> napi::Result<Uint8Array> {
    let source = place(id, address, length as usize, 1)?;
    let mut bytes = vec![0u8; length as usize];
    unsafe { std::ptr::copy_nonoverlapping(source, bytes.as_mut_ptr(), bytes.len()) };
    Ok(Uint8Array::new(bytes))
}

/// The bytes of the block a handle at `handle` points to: its length in the block's first word, then the bytes (a
/// string or a path, DT-042 b). One call where reading the handle, the length and the bytes would be three.
#[napi]
pub fn engine_memory_read_handle(id: u32, handle: u32) -> napi::Result<Uint8Array> {
    let block = u32::from_le_bytes(read_bytes(id, handle)?);
    if block == 0 {
        return Ok(Uint8Array::new(Vec::new()));
    }
    let length = u32::from_le_bytes(read_bytes(id, block)?);
    engine_memory_read(id, block + 4, length)
}

/// Copies `bytes` to `address`.
#[napi]
pub fn engine_memory_write(id: u32, address: u32, bytes: Uint8Array) -> napi::Result<()> {
    write_bytes(id, address, &bytes)
}

/// The atomic operations of `ATOMIC_OPERATIONS` in core/runtime/memory-access.mjs.
const ATOMIC_LOAD: u32 = 0;
const ATOMIC_STORE: u32 = 1;
const ATOMIC_ADD: u32 = 2;

/// An atomic load, store or add on the i32 at `address`; the value before (the value read, for a load).
#[napi]
pub fn engine_memory_atomic32(id: u32, address: u32, operation: u32, value: i32) -> napi::Result<i32> {
    let cell = unsafe { AtomicI32::from_ptr(place(id, address, 4, 4)?.cast()) };
    Ok(match operation {
        ATOMIC_LOAD => cell.load(Ordering::SeqCst),
        ATOMIC_STORE => cell.swap(value, Ordering::SeqCst),
        ATOMIC_ADD => cell.fetch_add(value, Ordering::SeqCst),
        _ => return Err(napi::Error::from_reason(format!("there is no atomic operation {operation}"))),
    })
}

/// An atomic load or store on the i64 at `address`; the value before, as a BigInt.
#[napi]
pub fn engine_memory_atomic64(id: u32, address: u32, operation: u32, value: BigInt) -> napi::Result<BigInt> {
    let cell = unsafe { AtomicI64::from_ptr(place(id, address, 8, 8)?.cast()) };
    let (wrapped, _lossless) = value.get_i64();
    Ok(BigInt::from(match operation {
        ATOMIC_LOAD => cell.load(Ordering::SeqCst),
        ATOMIC_STORE => cell.swap(wrapped, Ordering::SeqCst),
        _ => return Err(napi::Error::from_reason(format!("there is no 64-bit atomic operation {operation}"))),
    }))
}

#[cfg(test)]
mod tests {
    use super::wrap_to_u32;

    #[test]
    fn a_number_is_written_modulo_two_to_the_32_as_a_data_view_does() {
        assert_eq!(wrap_to_u32(-1.0), u32::MAX);
        assert_eq!(wrap_to_u32(4_294_967_296.0 + 5.0), 5);
        assert_eq!(wrap_to_u32(f64::NAN), 0);
        assert_eq!(wrap_to_u32(2.9), 2);
    }
}
