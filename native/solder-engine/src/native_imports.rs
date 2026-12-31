//! The imports the engine answers in Rust (DT-113 §3), defined in the linker in place of a bridge. Each one reaches the
//! Run's memory directly and, where it needs a block of the module's own, asks the module for it through the exported
//! `redimensionar` (`core/compiler/linear-memory.ts`), as the JavaScript host does. An import that waits for the outside
//! (VISA, the disk) parks its clump and finishes through the Run's queue (DT-128 §2). The dialogs stay bridged: they
//! need the editor's windows (DT-141, DT-142).

use wasmtime::{Caller, Error, Linker, SharedMemory};

use crate::{clocks, globals, memory_cells, native_files, native_library, native_visa, wall_clock};

/// The imports answered here, by module and name: the store of globals (DT-116 §4), the clocks (§10), VISA (DT-128),
/// the disk requests of the file functions (DT-142) and the Call Library Function Node's calls (DT-144).
pub const NATIVE_IMPORTS: &[(&str, &str)] = &[
    ("glb", "global_read"),
    ("glb", "global_write"),
    ("glb", "global_init"),
    ("tiempo", "reloj"),
    ("tiempo", "ahora"),
    ("tiempo", "reloj_real"),
    ("tiempo", "wall_clock"),
    ("tiempo", "time_zone"),
    ("tiempo", "locale_words"),
    ("io", "visa_request"),
    ("io", "file_request"),
    ("io", "library_request"),
];

/// What a store-of-globals import answers when it is done (`core/compiler/global-variables.ts`).
const ANSWERED: i32 = 0;
/// What `global_read` answers while the item has no value: the module then gives it the default.
const GLOBAL_ABSENT: i32 = 1;

/// Whether `module.name` is answered in Rust.
pub fn is_native(module: &str, name: &str) -> bool {
    NATIVE_IMPORTS.iter().any(|&(native_module, native_name)| native_module == module && native_name == name)
}

/// Defines the native import `module.name` in `linker`, over the memory of the Run `run`.
pub fn define<H: 'static>(linker: &mut Linker<H>, module: &str, name: &str, run: u32, memory: SharedMemory) -> Result<(), Error> {
    match name {
        "global_read" => linker.func_wrap(module, name, move |caller: Caller<'_, H>, slot: i32, cell: i32| global_read(caller, &memory, slot, cell))?,
        "global_write" => linker.func_wrap(module, name, move |slot: i32, cell: i32| {
            globals::write(slot as u32, &memory_cells::block_bytes(&memory, cell)?);
            Ok(ANSWERED)
        })?,
        "global_init" => linker.func_wrap(module, name, move |slot: i32, cell: i32| {
            globals::init(slot as u32, &memory_cells::block_bytes(&memory, cell)?);
            Ok(ANSWERED)
        })?,
        "reloj" => linker.func_wrap(module, name, move || clocks::millisecond_timer(&memory))?,
        "ahora" => linker.func_wrap(module, name, move || clocks::now(&memory))?,
        "reloj_real" => linker.func_wrap(module, name, move || clocks::real_clock(&memory))?,
        "wall_clock" => linker.func_wrap(module, name, wall_clock::nanoseconds_since_1970)?,
        "time_zone" => linker.func_wrap(module, name, move |seconds: i64, place: i32| wall_clock::write_zone(&memory, seconds, place))?,
        "locale_words" => linker.func_wrap(module, name, move |place: i32, capacity: i32| wall_clock::write_words(&memory, place, capacity))?,
        "visa_request" => linker.func_wrap(module, name, move |mut caller: Caller<'_, H>, record: i32| native_visa::visa_request(&mut caller, &memory, run, record))?,
        "file_request" => linker.func_wrap(module, name, move |mut caller: Caller<'_, H>, record: i32| native_files::file_request(&mut caller, &memory, run, record))?,
        "library_request" => linker.func_wrap(module, name, move |mut caller: Caller<'_, H>, record: i32| native_library::library_request(&mut caller, &memory, run, record))?,
        _ => return Err(Error::msg(format!("{module}.{name} is not an import the engine answers in Rust"))),
    };
    Ok(())
}

/// The item's bytes into the string block of `cell`, which the module resizes to hold them.
fn global_read<H>(mut caller: Caller<'_, H>, memory: &SharedMemory, slot: i32, cell: i32) -> Result<i32, Error> {
    let Some(bytes) = globals::read(slot as u32) else { return Ok(GLOBAL_ABSENT) };
    let resize = caller
        .get_export(memory_cells::RESIZE_EXPORT)
        .and_then(|export| export.into_func())
        .ok_or_else(|| Error::msg("the module does not export redimensionar"))?
        .typed::<(i32, i32), i32>(&caller)?;
    memory_cells::fill_block(&mut caller, &resize, memory, cell, &bytes)?;
    Ok(ANSWERED)
}
