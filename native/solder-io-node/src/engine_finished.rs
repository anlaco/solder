//! The Run's queue of finished operations (DT-128 §2) for the JavaScript driver of today. The runtime opens a Run's
//! queue with a function to call when an operation finishes (`engineOpenFinishedQueue`): a thread-safe function, since
//! an operation finishes on an I/O thread of Rust, which asks the driver for a turn on the JavaScript thread. There the
//! driver calls `drain_finished(thread)` on the coordinator's exports, which writes each finished operation's outputs
//! and wakes its clump. The driver knows nothing of what the operations are.

use std::ffi::c_void;
use std::ptr::null_mut;
use std::rc::Rc;
use std::sync::Arc;

use napi::bindgen_prelude::Unknown;
use napi::sys;
use napi::threadsafe_function::{ThreadsafeFunction, ThreadsafeFunctionCallMode};
use napi::Status;
use napi_derive::napi;
use solder_engine::{completions, Error};

use crate::engine::{InstanceCell, MemorySize};
use crate::engine_errors::{throw_error, throw_range_error, throw_runtime_error};

/// The function the coordinator's exports carry besides the module's own.
pub(crate) const DRAIN_EXPORT: &str = "drain_finished";

/// What the driver gives to be told: called with nothing, on the JavaScript thread.
type OnFinished = ThreadsafeFunction<(), Unknown<'static>, (), Status, false>;

/// Opens the queue of the Run of memory `id` before it starts; `on_finished` is called on this thread whenever an
/// operation of the Run finishes. The queue, and with it the function, goes when the Run's memory is forgotten.
#[napi]
pub fn engine_open_finished_queue(id: u32, on_finished: OnFinished) {
    completions::open_queue(
        id,
        Arc::new(move || {
            // The JavaScript thread runs it at its next turn; a Run already over has no one to tell.
            on_finished.call((), ThreadsafeFunctionCallMode::NonBlocking);
        }),
    );
}

/// The coordinator's instance, for the drain.
struct DrainData {
    cell: Rc<InstanceCell>,
    size: MemorySize,
}

/// `drain_finished(thread)` as a JavaScript function over the instance of `cell`.
pub(crate) fn drain_function(env: sys::napi_env, cell: Rc<InstanceCell>, size: MemorySize) -> sys::napi_value {
    let data = Box::into_raw(Box::new(DrainData { cell, size }));
    let mut function = null_mut();
    unsafe {
        sys::napi_create_function(env, DRAIN_EXPORT.as_ptr().cast(), DRAIN_EXPORT.len() as isize, Some(call_drain), data.cast(), &mut function);
        sys::napi_add_finalizer(env, function, data.cast(), Some(drop_drain_data), null_mut(), null_mut());
    }
    function
}

unsafe extern "C" fn drop_drain_data(_env: sys::napi_env, data: *mut c_void, _hint: *mut c_void) {
    drop(unsafe { Box::from_raw(data.cast::<DrainData>()) });
}

/// Drains the Run's finished operations, waking their clumps on the thread given: how many it woke.
unsafe extern "C" fn call_drain(env: sys::napi_env, info: sys::napi_callback_info) -> sys::napi_value {
    let mut argc = 1;
    let mut argv = [null_mut(); 1];
    let mut data = null_mut();
    unsafe { sys::napi_get_cb_info(env, info, &mut argc, argv.as_mut_ptr(), null_mut(), &mut data) };
    let drain = unsafe { &*data.cast::<DrainData>() };
    let mut thread = 0;
    if argc < 1 || unsafe { sys::napi_get_value_int32(env, argv[0], &mut thread) } != sys::Status::napi_ok {
        return throw_error(env, "drain_finished takes the thread whose deque the clumps are woken on");
    }
    let outcome = match drain.cell.store.try_borrow_mut() {
        Ok(mut store) => completions::drain(&mut *store, &drain.cell.instance, thread, drain.cell.run),
        // The driver drains between turns, never from inside an import.
        Err(_) => Err(Error::msg("drain_finished was called while its instance runs")),
    };
    // Writing a block may have grown the memory.
    drain.size.publish();
    match outcome {
        Ok(woken) => {
            let mut count = null_mut();
            unsafe { sys::napi_create_uint32(env, woken as u32, &mut count) };
            count
        }
        Err(error) => throw_failure(env, &error),
    }
}

/// A trap in V8's words (a Run killed traps in `wake_external`), or the engine's error.
fn throw_failure(env: sys::napi_env, error: &Error) -> sys::napi_value {
    match solder_engine::v8_trap_text(error) {
        Some(text) if text.range_error => throw_range_error(env, text.message),
        Some(text) => throw_runtime_error(env, text.message),
        None => throw_error(env, &format!("{error}")),
    }
}
