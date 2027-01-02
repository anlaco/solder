//! Solder's execution engine (DT-113, DT-114): wasmtime running the module Solder's compiler makes. There is one
//! [`Engine`] per process; a Run's compiled [`Module`] and its [`SharedMemory`] are found by id from any thread, so
//! each thread of a pool instantiates the same module over the same memory in a [`Store`] of its own.
//!
//! Each function the module imports is either native (Rust, in this crate) or a bridge to the host that embeds the
//! engine: in stage 0 every one was a bridge, answered by the JavaScript runtime of today ([`Host`]); the store of
//! globals and the clocks (DT-116) are the first answered in Rust. An import that waits for the outside never blocks a
//! thread of the Run: it parks its clump and finishes through the Run's queue of finished operations ([`completions`],
//! DT-128 §2).

mod clocks;
pub mod completions;
pub mod globals;
mod io_threads;
mod memory_cells;
mod native_files;
mod native_imports;
mod native_library;
mod native_visa;
pub mod run_host;
mod visa_attributes;
mod registry;
mod traps;
mod wall_clock;

use std::sync::LazyLock;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use std::mem::MaybeUninit;

use wasmtime::{Caller, Config, Engine, ExternType, Instance, Linker, Module, Store, UpdateDeadline, Val, ValRaw};

pub use registry::{compile, memory, new_memory, registry_generation};
pub use traps::{v8_trap_text, TrapText};
pub use wasmtime::{Error, Func, SharedMemory, ValType};

pub use native_imports::NATIVE_IMPORTS;

/// The version of the host contract this engine answers (DT-126 §4): the same number as `HOST_CONTRACT_VERSION` in
/// `core/compiler/host-imports.ts`, which every compiled module carries; the JavaScript side refuses to use an engine
/// whose number differs.
pub const HOST_CONTRACT_VERSION: u32 = 11;

/// The oldest contract whose modules this engine still runs, for the applications already delivered (DT-145, "`solder build`"):
/// what 8 adds, a module of 7 never needs, since it always empties its inbox (DT-146 §6), it does not import what 9 does, the date (DT-158),
/// never asks for the dialogs with buttons of 10 (DT-176), and never takes a question back, as 11 does (DT-189).
pub const OLDEST_HOST_CONTRACT: u32 = 7;

static ENGINE: LazyLock<Engine> = LazyLock::new(|| {
    let mut config = Config::new();
    // The compiler declares its memory shared and emits the threads proposal's atomics (DT-063 §2).
    config.wasm_threads(true);
    config.shared_memory(true);
    // Abort of last resort (DT-114 §5): a store traps at its next epoch check once its Run is killed.
    config.epoch_interruption(true);
    Engine::new(&config).expect("wasmtime's configuration is fixed and valid")
});

/// The process' one engine.
pub fn engine() -> &'static Engine {
    &ENGINE
}

/// What embeds the engine answers for each bridged import, on the thread that runs the instance.
pub trait Host: 'static {
    /// Calls the bridge of import number `index` (its place in the module's import section) with `args`, writing
    /// `results`. The `caller` lets the host call the instance's exports again before it returns.
    fn call_bridge(caller: &mut Caller<'_, Self>, index: usize, args: &[Val], results: &mut [Val]) -> Result<(), Error>
    where
        Self: Sized;
}

/// What a store holds besides its host: whether its Run was killed by the abort of last resort.
pub struct Killed(Arc<AtomicBool>);

impl Killed {
    pub fn new() -> Self {
        Self(Arc::new(AtomicBool::new(false)))
    }
    /// The flag `handle` gave, shared with the stores already made with it.
    pub fn from_handle(flag: Arc<AtomicBool>) -> Self {
        Self(flag)
    }
    /// A handle another thread may use to kill the store.
    pub fn handle(&self) -> Arc<AtomicBool> {
        self.0.clone()
    }
}

impl Default for Killed {
    fn default() -> Self {
        Self::new()
    }
}

/// Forgets the Run of memory `id` when it ends: its queue of finished operations, the files it left open (closed, as
/// LabVIEW closes them, DT-142 §5), its library host, if a call of it never returns (DT-134, 2026-12-21 §7), and its
/// memory (freed once no store uses it). The VISA sessions it left open stay
/// open, as LabVIEW leaves them.
pub fn forget_memory(id: u32) {
    completions::close_queue(id);
    native_files::close_files_left_open(id);
    solder_library_host::end_run(id);
    registry::forget_memory(id);
}

/// Ends a round of the Run of memory `id` that another follows (Run Continuously, DT-160): the files it left open are closed, as at the
/// end of a Run; its queue of finished operations stays.
pub fn end_round(id: u32) {
    native_files::close_files_left_open(id);
}

/// Instantiates `module` in a new store on this thread, its memory imports given the memory of the Run `run` and its
/// function imports answered in Rust or bridged to `host`. The store traps at its next epoch check after `killed` is set
/// and [`kill_all_checks`] runs.
pub fn instantiate<H: Host>(module: &Module, run: u32, host: H, killed: &Killed) -> Result<(Store<H>, Instance), Error> {
    let memory = registry::memory(run).ok_or_else(|| Error::msg("the Run's memory is gone"))?;
    let memory = &memory;
    let mut store = Store::new(engine(), host);
    let flag = killed.handle();
    store.set_epoch_deadline(1);
    store.epoch_deadline_callback(move |_| {
        if flag.load(Ordering::SeqCst) {
            Err(Error::new(wasmtime::Trap::Interrupt))
        } else {
            Ok(UpdateDeadline::Continue(1))
        }
    });
    let mut linker = Linker::new(engine());
    for (index, import) in module.imports().enumerate() {
        match import.ty() {
            ExternType::Memory(_) => {
                linker.define(&store, import.module(), import.name(), memory.clone())?;
            }
            ExternType::Func(_) if native_imports::is_native(import.module(), import.name()) => {
                native_imports::define(&mut linker, import.module(), import.name(), run, memory.clone())?;
            }
            ExternType::Func(signature) => {
                let params: Vec<ValType> = signature.params().collect();
                let results: Vec<ValType> = signature.results().collect();
                let bridge = move |mut caller: Caller<'_, H>, raw: &mut [MaybeUninit<ValRaw>]| call_bridge_raw(&mut caller, index, &params, &results, raw);
                // The checked `func_new` costs about 100 ns a call in wasmtime 48 (measured 2026-11-28); the values are
                // read and written by the import's own signature, which is what `func_new_unchecked` asks for.
                unsafe { linker.func_new_unchecked(import.module(), import.name(), signature, bridge)? };
            }
            other => return Err(Error::msg(format!("the module imports {}.{} of a kind the engine does not give: {other:?}", import.module(), import.name()))),
        }
    }
    let instance = linker.instantiate(&mut store, module)?;
    Ok((store, instance))
}

/// The most parameters or results a function of the module has: an import of the file functions takes 17.
pub const MOST_VALUES: usize = 24;

/// A bridged import called with its values as wasmtime lays them out, read and written by its signature.
fn call_bridge_raw<H: Host>(caller: &mut Caller<'_, H>, index: usize, params: &[ValType], results: &[ValType], raw: &mut [MaybeUninit<ValRaw>]) -> Result<(), Error> {
    let mut args: [Val; MOST_VALUES] = std::array::from_fn(|_| Val::I32(0));
    for (position, kind) in params.iter().enumerate() {
        // wasmtime writes every parameter before it calls the import.
        args[position] = from_raw(unsafe { raw[position].assume_init() }, kind);
    }
    let mut answers: [Val; MOST_VALUES] = std::array::from_fn(|_| Val::I32(0));
    H::call_bridge(caller, index, &args[..params.len()], &mut answers[..results.len()])?;
    for (position, answer) in answers[..results.len()].iter().enumerate() {
        raw[position] = MaybeUninit::new(to_raw(answer));
    }
    Ok(())
}

/// A raw value read as a value of type `kind`.
pub fn from_raw(raw: ValRaw, kind: &ValType) -> Val {
    match kind {
        ValType::I64 => Val::I64(raw.get_i64()),
        ValType::F32 => Val::F32(raw.get_f32()),
        ValType::F64 => Val::F64(raw.get_f64()),
        _ => Val::I32(raw.get_i32()),
    }
}

/// A number value as wasmtime lays it out.
pub fn to_raw(value: &Val) -> ValRaw {
    match value {
        Val::I64(number) => ValRaw::i64(*number),
        Val::F32(bits) => ValRaw::f32(*bits),
        Val::F64(bits) => ValRaw::f64(*bits),
        Val::I32(number) => ValRaw::i32(*number),
        _ => ValRaw::i32(0),
    }
}

/// Calls `func` with `args`, writing `results`, without the checks of `Func::call` (about 360 ns a call in wasmtime 48
/// against 46 ns typed, measured 2026-11-28): the values are laid out by `params` and `results`, `func`'s own types.
pub fn call_func(store: impl wasmtime::AsContextMut, func: &Func, params: &[ValType], args: &[Val], results_types: &[ValType], results: &mut [Val]) -> Result<(), Error> {
    let mut raw = [ValRaw::i32(0); MOST_VALUES];
    for (slot, arg) in raw.iter_mut().zip(args) {
        *slot = to_raw(arg);
    }
    debug_assert!(params.len() <= MOST_VALUES && results_types.len() <= MOST_VALUES);
    let span = params.len().max(results_types.len());
    unsafe { func.call_unchecked(store, &mut raw[..span] as *mut [ValRaw])? };
    for (position, kind) in results_types.iter().enumerate() {
        results[position] = from_raw(raw[position], kind);
    }
    Ok(())
}

/// A host whose bridges answer nothing: enough for the scheduler's exports, which call no import.
struct NoBridges;

impl Host for NoBridges {
    fn call_bridge(_caller: &mut Caller<'_, Self>, _index: usize, _args: &[Val], results: &mut [Val]) -> Result<(), Error> {
        results.iter_mut().for_each(|result| *result = Val::I32(0));
        Ok(())
    }
}

/// The export that raises a Run's abort flag and wakes every thread asleep in the scheduler (DT-063 §9).
const REQUEST_ABORT: &str = "request_abort";

/// Raises the abort flag of the Run `run` of `module` from any thread, through a store of this thread's own: the threads
/// of its pool asleep in `memory.atomic.wait32`, which an epoch does not reach, wake and leave as at an Abort
/// (DT-114 §5).
pub fn request_abort(module: &Module, run: u32) -> Result<(), Error> {
    let (mut store, instance) = instantiate(module, run, NoBridges, &Killed::new())?;
    instance.get_typed_func::<(), ()>(&mut store, REQUEST_ABORT)?.call(&mut store, ())
}

/// Makes every store check its kill flag at once (each running clump traps at its next loop back edge or call).
pub fn kill_all_checks() {
    engine().increment_epoch();
}
