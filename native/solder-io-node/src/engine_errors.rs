//! The JavaScript errors the engine throws (DT-114 §6): the engine's own, and a trap as V8 throws it.

use std::ptr::null_mut;

use napi::sys;

use crate::engine_values::property;

fn js_string(env: sys::napi_env, text: &str) -> sys::napi_value {
    let mut value = null_mut();
    unsafe { sys::napi_create_string_utf8(env, text.as_ptr().cast(), text.len() as isize, &mut value) };
    value
}

pub fn throw_error(env: sys::napi_env, message: &str) -> sys::napi_value {
    let mut error = null_mut();
    unsafe {
        sys::napi_create_error(env, null_mut(), js_string(env, message), &mut error);
        sys::napi_throw(env, error);
    }
    null_mut()
}

pub fn throw_range_error(env: sys::napi_env, message: &str) -> sys::napi_value {
    let mut error = null_mut();
    unsafe {
        sys::napi_create_range_error(env, null_mut(), js_string(env, message), &mut error);
        sys::napi_throw(env, error);
    }
    null_mut()
}

/// Throws `new WebAssembly.RuntimeError(message)`, as V8 does for a trap.
pub fn throw_runtime_error(env: sys::napi_env, message: &str) -> sys::napi_value {
    let mut global = null_mut();
    unsafe { sys::napi_get_global(env, &mut global) };
    let constructor = property(env, property(env, global, "WebAssembly"), "RuntimeError");
    let argv = [js_string(env, message)];
    let mut error = null_mut();
    unsafe {
        sys::napi_new_instance(env, constructor, 1, argv.as_ptr(), &mut error);
        sys::napi_throw(env, error);
    }
    null_mut()
}
