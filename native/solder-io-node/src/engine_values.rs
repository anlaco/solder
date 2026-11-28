//! Values between JavaScript and the engine, as the WebAssembly JavaScript API converts them (DT-114 §2): an i32 is a
//! number taken by ToInt32, an i64 a BigInt, f32 and f64 numbers. The raw N-API calls are kept here.

use std::ffi::CString;
use std::ptr::null_mut;

use napi::bindgen_prelude::{FromNapiValue, ToNapiValue, TypeName, ValueType};
use napi::sys;
use solder_engine::{Error, ValType};
use wasmtime::Val;

/// A JavaScript value passed through untouched.
pub struct RawValue(pub sys::napi_value);

impl TypeName for RawValue {
    fn type_name() -> &'static str {
        "unknown"
    }
    fn value_type() -> ValueType {
        ValueType::Unknown
    }
}

impl FromNapiValue for RawValue {
    unsafe fn from_napi_value(_env: sys::napi_env, value: sys::napi_value) -> napi::Result<Self> {
        Ok(RawValue(value))
    }
}

impl ToNapiValue for RawValue {
    unsafe fn to_napi_value(_env: sys::napi_env, value: Self) -> napi::Result<sys::napi_value> {
        Ok(value.0)
    }
}

/// `object[name]`, or `undefined`.
pub fn property(env: sys::napi_env, object: sys::napi_value, name: &str) -> sys::napi_value {
    let name = CString::new(name).expect("a property name has no NUL");
    let mut value = null_mut();
    unsafe { sys::napi_get_named_property(env, object, name.as_ptr(), &mut value) };
    value
}

/// Sets `object[name] = value`.
pub fn set_property(env: sys::napi_env, object: sys::napi_value, name: &str, value: sys::napi_value) {
    let name = CString::new(name).expect("a property name has no NUL");
    unsafe { sys::napi_set_named_property(env, object, name.as_ptr(), value) };
}

pub fn undefined(env: sys::napi_env) -> sys::napi_value {
    let mut value = null_mut();
    unsafe { sys::napi_get_undefined(env, &mut value) };
    value
}

/// A WebAssembly value as JavaScript sees it.
pub fn to_js(env: sys::napi_env, value: &Val) -> sys::napi_value {
    let mut out = null_mut();
    unsafe {
        match value {
            Val::I32(number) => sys::napi_create_int32(env, *number, &mut out),
            Val::I64(number) => sys::napi_create_bigint_int64(env, *number, &mut out),
            Val::F32(bits) => sys::napi_create_double(env, f32::from_bits(*bits) as f64, &mut out),
            Val::F64(bits) => sys::napi_create_double(env, f64::from_bits(*bits), &mut out),
            _ => sys::napi_get_undefined(env, &mut out),
        };
    }
    out
}

/// ECMAScript's ToInt32: the number truncated, modulo 2³², as a signed 32-bit integer; NaN and the infinities are 0.
fn to_int32(number: f64) -> i32 {
    if !number.is_finite() {
        return 0;
    }
    const TWO_TO_32: f64 = 4_294_967_296.0;
    let modulo = number.trunc().rem_euclid(TWO_TO_32);
    modulo as u32 as i32
}

fn to_number(env: sys::napi_env, value: sys::napi_value) -> Result<f64, Error> {
    let mut double = 0.0;
    // Almost every value is a number already: one call reads it; anything else is coerced, as ToNumber does.
    if unsafe { sys::napi_get_value_double(env, value, &mut double) } == sys::Status::napi_ok {
        return Ok(double);
    }
    let mut number = null_mut();
    let status = unsafe { sys::napi_coerce_to_number(env, value, &mut number) };
    if status != sys::Status::napi_ok {
        return Err(Error::msg("a value that is not a number reached WebAssembly"));
    }
    unsafe { sys::napi_get_value_double(env, number, &mut double) };
    Ok(double)
}

fn to_bigint64(env: sys::napi_env, value: sys::napi_value) -> Result<i64, Error> {
    let mut kind = 0;
    unsafe { sys::napi_typeof(env, value, &mut kind) };
    if kind == sys::ValueType::napi_bigint {
        let (mut number, mut lossless) = (0i64, false);
        unsafe { sys::napi_get_value_bigint_int64(env, value, &mut number, &mut lossless) };
        return Ok(number);
    }
    // The JavaScript API throws a TypeError for a number; the runtime never passes one, so it is taken as it is.
    Ok(to_number(env, value)? as i64)
}

/// A JavaScript value as WebAssembly value of type `kind`.
pub fn from_js(env: sys::napi_env, value: sys::napi_value, kind: &ValType) -> Result<Val, Error> {
    Ok(match kind {
        ValType::I32 => Val::I32(to_int32(to_number(env, value)?)),
        ValType::I64 => Val::I64(to_bigint64(env, value)?),
        ValType::F32 => Val::F32((to_number(env, value)? as f32).to_bits()),
        ValType::F64 => Val::F64(to_number(env, value)?.to_bits()),
        other => return Err(Error::msg(format!("the engine does not pass values of type {other}"))),
    })
}

#[cfg(test)]
mod tests {
    use super::to_int32;

    #[test]
    fn to_int32_wraps_as_ecmascript_does() {
        assert_eq!(to_int32(f64::NAN), 0);
        assert_eq!(to_int32(f64::INFINITY), 0);
        assert_eq!(to_int32(-1.9), -1);
        assert_eq!(to_int32(4_294_967_295.0), -1);
        assert_eq!(to_int32(2_147_483_648.0), i32::MIN);
        assert_eq!(to_int32(-4_294_967_297.0), -1);
    }
}
