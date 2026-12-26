//! The engine (DT-113, DT-114) for Node: wasmtime runs a Run's module on the JavaScript thread that instantiates
//! it, and each bridged import calls its JavaScript function synchronously, inside the same native call. The
//! instance's exports are JavaScript functions with the shape `WebAssembly.Instance` gives them, so the runtime
//! calls `exports.run_thread(…)` on either engine.
//!
//! Three things the JavaScript API does are kept: an exception thrown by an import goes through the module and
//! reaches the export's caller as the same object; an import may call the instance's exports again (a bridge that
//! resizes a block calls `redimensionar`); a trap is a `WebAssembly.RuntimeError` with V8's words.

use std::cell::RefCell;
use std::collections::HashMap;
use std::ffi::c_void;
use std::ptr::null_mut;
use std::rc::Rc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, LazyLock, Mutex};

use napi::bindgen_prelude::Uint8Array;
use napi::sys;
use napi::Env;
use napi_derive::napi;
use solder_engine::{Error, Func, Killed, ValType};
use wasmtime::{Caller, Extern, Instance, Store, Val};

use crate::engine_errors::{throw_error, throw_range_error, throw_runtime_error};
use crate::engine_finished;
use crate::engine_values::{from_js, property, set_property, to_js, undefined, RawValue};

/// What a store holds: the thread's environment, the JavaScript function of each import (none for the memory), and
/// the exception an import threw while it is on its way out of the module.
///
/// The references to the functions are weak. They remember the whole Run, the instance's exports among them, and the exports hold
/// the store: with strong ones no part of that ring could ever be collected, and each Run left its memory behind. What keeps
/// the functions alive is the exports, by a property of theirs ([`KEPT_BY_EXPORT`]), a ring that V8 sees whole.
pub(crate) struct JsBridge {
    env: sys::napi_env,
    functions: Vec<sys::napi_ref>,
    result_types: Vec<Vec<ValType>>,
    thrown: Option<sys::napi_ref>,
    size: MemorySize,
}

impl Drop for JsBridge {
    fn drop(&mut self) {
        for reference in self.functions.iter().copied().chain(self.thrown).filter(|reference| !reference.is_null()) {
            unsafe { sys::napi_delete_reference(self.env, reference) };
        }
    }
}

/// The property of each export with what its instance needs alive: the imports' functions and the memory's size cell.
const KEPT_BY_EXPORT: &str = "solderKeeps";
/// The references of a weak reference: none.
const WEAK: u32 = 0;

/// Where JavaScript reads the memory's size without a call (DT-114 §3): the one element of the `Float64Array` the
/// memory's object holds, written before every import runs and after every export returns, so its view of the
/// memory follows a growth made by any thread as soon as it could have learned of it.
#[derive(Clone)]
pub(crate) struct MemorySize {
    memory: solder_engine::SharedMemory,
    cell: *mut f64,
}

impl MemorySize {
    pub(crate) fn publish(&self) {
        // The cell belongs to an array that every export keeps alive ([`KEPT_BY_EXPORT`]), the one running now among them.
        unsafe { self.cell.write(self.memory.data_size() as f64) };
    }
}

/// An instance, its store and its Run's memory id, shared by the functions of its exports; the store is dropped with
/// the last of them.
pub(crate) struct InstanceCell {
    pub(crate) store: RefCell<Store<JsBridge>>,
    pub(crate) instance: Instance,
    pub(crate) run: u32,
}

thread_local! {
    /// The callers of the imports running now on this thread, innermost last, by the instance they belong to: an
    /// export called from inside an import runs through its caller, since the store is already in use.
    static CALLERS: RefCell<Vec<(*const InstanceCell, *mut c_void)>> = const { RefCell::new(Vec::new()) };
    /// The instance whose store an import runs in, set while the import runs.
    static RUNNING: RefCell<Vec<*const InstanceCell>> = const { RefCell::new(Vec::new()) };
}

/// The kill flag of each Run, by its memory's id (DT-114 §5).
static KILL_FLAGS: LazyLock<Mutex<HashMap<u32, Arc<AtomicBool>>>> = LazyLock::new(|| Mutex::new(HashMap::new()));

fn kill_flag(memory: u32) -> Killed {
    let killed = Killed::new();
    let mut flags = KILL_FLAGS.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    let flag = flags.entry(memory).or_insert_with(|| killed.handle()).clone();
    Killed::from_handle(flag)
}

impl solder_engine::Host for JsBridge {
    fn call_bridge(caller: &mut Caller<'_, Self>, index: usize, args: &[Val], results: &mut [Val]) -> Result<(), Error> {
        let env = caller.data().env;
        caller.data().size.publish();
        // A scope of its own, so that the values of a million calls inside one export do not pile up in V8.
        let mut scope = null_mut();
        unsafe { sys::napi_open_handle_scope(env, &mut scope) };
        let outcome = run_bridge(caller, index, args, results);
        unsafe { sys::napi_close_handle_scope(env, scope) };
        outcome
    }
}

fn run_bridge(caller: &mut Caller<'_, JsBridge>, index: usize, args: &[Val], results: &mut [Val]) -> Result<(), Error> {
    let env = caller.data().env;
    let function_ref = caller.data().functions[index];
    let cell = RUNNING.with(|running| *running.borrow().last().expect("an import runs inside an export call"));
    let caller_pointer = caller as *mut Caller<'_, JsBridge> as *mut c_void;
    CALLERS.with(|callers| callers.borrow_mut().push((cell, caller_pointer)));
    let answer = call_js(env, function_ref, args);
    CALLERS.with(|callers| callers.borrow_mut().pop());
    let returned = match answer {
        Ok(returned) => returned,
        Err(exception) => {
            let mut reference = null_mut();
            unsafe { sys::napi_create_reference(env, exception, 1, &mut reference) };
            if let Some(older) = caller.data_mut().thrown.replace(reference) {
                unsafe { sys::napi_delete_reference(env, older) };
            }
            return Err(Error::msg("an import threw"));
        }
    };
    for (position, result) in results.iter_mut().enumerate() {
        let kind = caller.data().result_types[index][position].clone();
        *result = from_js(env, returned, &kind)?;
    }
    Ok(())
}

/// The most parameters an import has (a file function with its error and outputs: 17).
const MOST_IMPORT_ARGUMENTS: usize = 24;

/// Calls a JavaScript function with `args`; the exception it threw, if it threw one.
fn call_js(env: sys::napi_env, function_ref: sys::napi_ref, args: &[Val]) -> Result<sys::napi_value, sys::napi_value> {
    let (mut function, mut receiver, mut returned) = (null_mut(), null_mut(), null_mut());
    unsafe {
        sys::napi_get_reference_value(env, function_ref, &mut function);
        sys::napi_get_undefined(env, &mut receiver);
    }
    let mut argv = [null_mut(); MOST_IMPORT_ARGUMENTS];
    for (slot, arg) in argv.iter_mut().zip(args) {
        *slot = to_js(env, arg);
    }
    let status = unsafe { sys::napi_call_function(env, receiver, function, args.len(), argv.as_ptr(), &mut returned) };
    if status == sys::Status::napi_ok {
        return Ok(returned);
    }
    let mut exception = null_mut();
    unsafe { sys::napi_get_and_clear_last_exception(env, &mut exception) };
    Err(exception)
}

/// One export as a JavaScript function: its instance and its function.
struct ExportData {
    cell: Rc<InstanceCell>,
    size: MemorySize,
    func: Func,
    params: Vec<ValType>,
    results: Vec<ValType>,
}

/// Instantiates `bytes` on this thread with `imports` (`{ module: { name: function } }`, the memory given as the
/// object `engineMemory` makes, carrying `engineMemoryId`) and answers its exports, functions only.
#[napi]
pub fn engine_instantiate(env: Env, bytes: Uint8Array, imports: RawValue) -> napi::Result<RawValue> {
    let raw_env = env.raw();
    let module = solder_engine::compile(&bytes).map_err(to_napi_error)?;
    let mut functions = Vec::new();
    let mut result_types = Vec::new();
    let mut memory_id = None;
    let mut size_cell = null_mut();
    let mut kept = null_mut();
    unsafe { sys::napi_create_array(raw_env, &mut kept) };
    for (position, import) in module.imports().enumerate() {
        let value = property(raw_env, property(raw_env, imports.0, import.module()), import.name());
        if import.ty().memory().is_some() {
            memory_id = Some(number_property(raw_env, value, "engineMemoryId")? as u32);
            let array = property(raw_env, value, "engineSizeCell");
            size_cell = size_cell_of(raw_env, array)?;
            unsafe { sys::napi_set_element(raw_env, kept, position as u32, array) };
            functions.push(null_mut());
            result_types.push(Vec::new());
            continue;
        }
        let signature = import.ty().func().cloned().ok_or_else(|| napi::Error::from_reason("only functions and the memory are imported"))?;
        result_types.push(signature.results().collect());
        let mut reference = null_mut();
        unsafe {
            sys::napi_set_element(raw_env, kept, position as u32, value);
            sys::napi_create_reference(raw_env, value, WEAK, &mut reference);
        }
        functions.push(reference);
    }
    let memory_id = memory_id.ok_or_else(|| napi::Error::from_reason("the module imports no memory"))?;
    let memory = solder_engine::memory(memory_id).ok_or_else(|| napi::Error::from_reason("the Run's memory is gone"))?;
    MODULES.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).insert(memory_id, module.clone());
    let size = MemorySize { memory: memory.clone(), cell: size_cell };
    let bridge = JsBridge { env: raw_env, functions, result_types, thrown: None, size: size.clone() };
    let (mut store, instance) = solder_engine::instantiate(&module, memory_id, bridge, &kill_flag(memory_id)).map_err(to_napi_error)?;
    let exported: Vec<(String, Func)> = instance
        .exports(&mut store)
        .filter_map(|export| {
            let name = export.name().to_string();
            match export.into_extern() {
                Extern::Func(func) => Some((name, func)),
                _ => None,
            }
        })
        .collect();
    let signatures: Vec<_> = exported.iter().map(|(_, func)| func.ty(&store)).collect();
    let cell = Rc::new(InstanceCell { store: RefCell::new(store), instance, run: memory_id });
    let mut exports = null_mut();
    unsafe { sys::napi_create_object(raw_env, &mut exports) };
    for ((name, func), signature) in exported.into_iter().zip(signatures) {
        let data = ExportData { cell: cell.clone(), size: size.clone(), func, params: signature.params().collect(), results: signature.results().collect() };
        let function = export_function(raw_env, &name, data);
        set_property(raw_env, function, KEPT_BY_EXPORT, kept);
        set_property(raw_env, exports, &name, function);
    }
    let drain = engine_finished::drain_function(raw_env, cell, size);
    set_property(raw_env, drain, KEPT_BY_EXPORT, kept);
    set_property(raw_env, exports, engine_finished::DRAIN_EXPORT, drain);
    Ok(RawValue(exports))
}

/// Where the size cell of the memory's object is: `array` is its `engineSizeCell`, a `Float64Array` of one element.
fn size_cell_of(env: sys::napi_env, array: sys::napi_value) -> napi::Result<*mut f64> {
    let (mut kind, mut length, mut data, mut buffer, mut offset) = (0, 0usize, null_mut(), null_mut(), 0usize);
    let status = unsafe { sys::napi_get_typedarray_info(env, array, &mut kind, &mut length, &mut data, &mut buffer, &mut offset) };
    if status != sys::Status::napi_ok || kind != sys::TypedarrayType::float64_array || length != 1 {
        return Err(napi::Error::from_reason("the memory import is not the engine's: it has no engineSizeCell"));
    }
    Ok(data.cast())
}

fn number_property(env: sys::napi_env, object: sys::napi_value, name: &str) -> napi::Result<f64> {
    let mut number = 0.0;
    let status = unsafe { sys::napi_get_value_double(env, property(env, object, name), &mut number) };
    if status != sys::Status::napi_ok {
        return Err(napi::Error::from_reason(format!("the memory import is not the engine's: it has no {name}")));
    }
    Ok(number)
}

fn export_function(env: sys::napi_env, name: &str, data: ExportData) -> sys::napi_value {
    let data = Box::into_raw(Box::new(data));
    let mut function = null_mut();
    unsafe {
        sys::napi_create_function(env, name.as_ptr().cast(), name.len() as isize, Some(call_export), data.cast(), &mut function);
        sys::napi_add_finalizer(env, function, data.cast(), Some(drop_export_data), null_mut(), null_mut());
    }
    function
}

unsafe extern "C" fn drop_export_data(_env: sys::napi_env, data: *mut c_void, _hint: *mut c_void) {
    drop(unsafe { Box::from_raw(data.cast::<ExportData>()) });
}

/// The most arguments an export takes (the scheduler's take two; the memory functions up to four).
const MOST_EXPORT_ARGUMENTS: usize = 8;

unsafe extern "C" fn call_export(env: sys::napi_env, info: sys::napi_callback_info) -> sys::napi_value {
    let mut argc = MOST_EXPORT_ARGUMENTS;
    let mut argv = [null_mut(); MOST_EXPORT_ARGUMENTS];
    let mut data = null_mut();
    unsafe { sys::napi_get_cb_info(env, info, &mut argc, argv.as_mut_ptr(), null_mut(), &mut data) };
    let export = unsafe { &*data.cast::<ExportData>() };
    let mut args: [Val; solder_engine::MOST_VALUES] = std::array::from_fn(|_| Val::I32(0));
    for (position, kind) in export.params.iter().enumerate() {
        let value = if position < argc { argv[position] } else { undefined(env) };
        match from_js(env, value, kind) {
            Ok(arg) => args[position] = arg,
            Err(error) => return throw_error(env, &error.to_string()),
        }
    }
    let mut results: [Val; solder_engine::MOST_VALUES] = std::array::from_fn(|_| Val::I32(0));
    let cell = Rc::as_ptr(&export.cell);
    RUNNING.with(|running| running.borrow_mut().push(cell));
    let outcome = call_in_store(export, cell, &args[..export.params.len()], &mut results[..export.results.len()]);
    RUNNING.with(|running| running.borrow_mut().pop());
    export.size.publish();
    match outcome {
        Ok(()) => results[..export.results.len()].first().map_or_else(|| undefined(env), |result| to_js(env, result)),
        Err(error) => throw_outcome(env, export, cell, &error),
    }
}

/// Calls the export in its store, or through the caller of the import that is running in it (a reentrant call).
fn call_in_store(export: &ExportData, cell: *const InstanceCell, args: &[Val], results: &mut [Val]) -> Result<(), Error> {
    if let Ok(mut store) = export.cell.store.try_borrow_mut() {
        return solder_engine::call_func(&mut *store, &export.func, &export.params, args, &export.results, results);
    }
    let caller = CALLERS.with(|callers| callers.borrow().iter().rev().find(|(owner, _)| *owner == cell).map(|(_, caller)| *caller));
    let caller = caller.ok_or_else(|| Error::msg("an export was called while its instance runs, from outside its imports"))?;
    // The caller lives on this thread's stack while its import runs, which is the only time it is in `CALLERS`.
    let caller = unsafe { &mut *caller.cast::<Caller<'_, JsBridge>>() };
    solder_engine::call_func(caller, &export.func, &export.params, args, &export.results, results)
}

/// Throws what made an export fail: the exception an import threw, a trap in V8's words, or the engine's error.
fn throw_outcome(env: sys::napi_env, export: &ExportData, cell: *const InstanceCell, error: &Error) -> sys::napi_value {
    if let Some(thrown) = take_thrown(export, cell) {
        let mut exception = null_mut();
        unsafe {
            sys::napi_get_reference_value(env, thrown, &mut exception);
            sys::napi_delete_reference(env, thrown);
            sys::napi_throw(env, exception);
        }
        return null_mut();
    }
    match solder_engine::v8_trap_text(error) {
        Some(text) if text.range_error => throw_range_error(env, text.message),
        Some(text) => throw_runtime_error(env, text.message),
        None => throw_error(env, &format!("{error:?}")),
    }
}

fn take_thrown(export: &ExportData, cell: *const InstanceCell) -> Option<sys::napi_ref> {
    if let Ok(mut store) = export.cell.store.try_borrow_mut() {
        return store.data_mut().thrown.take();
    }
    let caller = CALLERS.with(|callers| callers.borrow().iter().rev().find(|(owner, _)| *owner == cell).map(|(_, caller)| *caller))?;
    let caller = unsafe { &mut *caller.cast::<Caller<'_, JsBridge>>() };
    caller.data_mut().thrown.take()
}

fn to_napi_error(error: Error) -> napi::Error {
    napi::Error::from_reason(format!("{error:?}"))
}

/// A round of Run Continuously ended and another follows over the same memory (DT-160).
#[napi]
pub fn engine_end_round(id: u32) {
    solder_engine::end_round(id);
}

/// Forgets the memory: it is freed when no instance uses it.
#[napi]
pub fn engine_forget_memory(id: u32) {
    solder_engine::forget_memory(id);
    KILL_FLAGS.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).remove(&id);
    GROUPS.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).remove(&id);
    MODULES.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).remove(&id);
}

/// The group of each memory that joined one: in the editor, the engine session (one per window) whose Runs it holds.
static GROUPS: LazyLock<Mutex<HashMap<u32, u32>>> = LazyLock::new(|| Mutex::new(HashMap::new()));

/// Puts memory `id` in `group`, so that [`engine_kill_group`] reaches its Run.
#[napi]
pub fn engine_join_group(id: u32, group: u32) {
    GROUPS.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).insert(id, group);
}

/// The abort of last resort for every Run of `group`, from another thread than the one its clumps hold (DT-114 §5).
#[napi]
pub fn engine_kill_group(group: u32) {
    crate::engine_run::kill_group(group);
    let members: Vec<u32> = GROUPS.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).iter().filter(|(_, owner)| **owner == group).map(|(memory, _)| *memory).collect();
    let flags = KILL_FLAGS.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    for memory in &members {
        if let Some(flag) = flags.get(memory) {
            flag.store(true, Ordering::SeqCst);
        }
    }
    drop(flags);
    solder_engine::kill_all_checks();
    // A clump that never parks now traps; the threads asleep waiting for work are woken by the Run's own Abort.
    for memory in members {
        let module = MODULES.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).get(&memory).cloned();
        if let Some(module) = module {
            // A Run that already ended may have left nothing to abort; there is no one to tell.
            let _ = solder_engine::request_abort(&module, memory);
        }
    }
}

/// The module each memory's instances run, for the abort of last resort.
static MODULES: LazyLock<Mutex<HashMap<u32, wasmtime::Module>>> = LazyLock::new(|| Mutex::new(HashMap::new()));

/// The abort of last resort (DT-114 §5): every clump of the Run of memory `id` traps at its next check.
#[napi]
pub fn engine_kill_run(id: u32) {
    if let Some(flag) = KILL_FLAGS.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).get(&id) {
        flag.store(true, Ordering::SeqCst);
    }
    solder_engine::kill_all_checks();
}

/// The version of the host contract the engine answers (DT-126 §4).
#[napi]
pub fn engine_host_contract() -> u32 {
    solder_engine::HOST_CONTRACT_VERSION
}

/// The imports answered in Rust, as `module.name` (the count of native against bridged, DT-113 §3).
#[napi]
pub fn engine_native_imports() -> Vec<String> {
    solder_engine::NATIVE_IMPORTS.iter().map(|(module, name)| format!("{module}.{name}")).collect()
}
