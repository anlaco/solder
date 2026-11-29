//! The imports the engine answers in Rust (DT-113 §3), defined in the linker in place of a bridge. Each one reaches the
//! Run's memory directly and, where it needs a block of the module's own, asks the module for it through the exported
//! `redimensionar` (`core/compiler/linear-memory.mjs`), as the JavaScript host does. The `tiempo` module's dialogs stay
//! bridged: they need the editor.

use wasmtime::{Caller, Error, Linker, SharedMemory};

use crate::{clocks, globals};

/// The imports answered here, by module and name: the store of globals (DT-116 §4) and the clocks (§10).
pub const NATIVE_IMPORTS: &[(&str, &str)] = &[
    ("glb", "global_read"),
    ("glb", "global_write"),
    ("glb", "global_init"),
    ("tiempo", "reloj"),
    ("tiempo", "ahora"),
    ("tiempo", "reloj_real"),
];

/// What a store-of-globals import answers when it is done (`core/compiler/global-variables.mjs`).
const ANSWERED: i32 = 0;
/// What `global_read` answers while the item has no value: the module then gives it the default.
const GLOBAL_ABSENT: i32 = 1;
/// A string block's first 4 bytes hold its byte count.
const BLOCK_HEADER_BYTES: usize = 4;
/// The module's export that makes a cell's block hold a number of bytes and gives its address.
const RESIZE_EXPORT: &str = "redimensionar";

/// Whether `module.name` is answered in Rust.
pub fn is_native(module: &str, name: &str) -> bool {
    NATIVE_IMPORTS.iter().any(|&(native_module, native_name)| native_module == module && native_name == name)
}

/// Defines the native import `module.name` in `linker`, over the Run's `memory`.
pub fn define<H: 'static>(linker: &mut Linker<H>, module: &str, name: &str, memory: SharedMemory) -> Result<(), Error> {
    match name {
        "global_read" => linker.func_wrap(module, name, move |caller: Caller<'_, H>, slot: i32, cell: i32| global_read(caller, &memory, slot, cell))?,
        "global_write" => linker.func_wrap(module, name, move |slot: i32, cell: i32| {
            globals::write(slot as u32, &block_bytes(&memory, cell)?);
            Ok(ANSWERED)
        })?,
        "global_init" => linker.func_wrap(module, name, move |slot: i32, cell: i32| {
            globals::init(slot as u32, &block_bytes(&memory, cell)?);
            Ok(ANSWERED)
        })?,
        "reloj" => linker.func_wrap(module, name, move || clocks::millisecond_timer(&memory))?,
        "ahora" => linker.func_wrap(module, name, move || clocks::now(&memory))?,
        "reloj_real" => linker.func_wrap(module, name, move || clocks::real_clock(&memory))?,
        _ => return Err(Error::msg(format!("{module}.{name} is not an import the engine answers in Rust"))),
    };
    Ok(())
}

/// The item's bytes into the string block of `cell`, which the module resizes to hold them.
fn global_read<H>(mut caller: Caller<'_, H>, memory: &SharedMemory, slot: i32, cell: i32) -> Result<i32, Error> {
    let Some(bytes) = globals::read(slot as u32) else { return Ok(GLOBAL_ABSENT) };
    let resize = caller
        .get_export(RESIZE_EXPORT)
        .and_then(|export| export.into_func())
        .ok_or_else(|| Error::msg("the module does not export redimensionar"))?
        .typed::<(i32, i32), i32>(&caller)?;
    let block = resize.call(&mut caller, (cell, (BLOCK_HEADER_BYTES + bytes.len()) as i32))? as u32 as usize;
    write_memory(memory, block, &(bytes.len() as u32).to_le_bytes())?;
    write_memory(memory, block + BLOCK_HEADER_BYTES, &bytes)?;
    Ok(ANSWERED)
}

/// The bytes of the string block whose handle is in `cell` (none for an empty cell).
fn block_bytes(memory: &SharedMemory, cell: i32) -> Result<Vec<u8>, Error> {
    let block = u32::from_le_bytes(read_memory::<4>(memory, cell as u32 as usize)?) as usize;
    if block == 0 {
        return Ok(Vec::new());
    }
    let count = u32::from_le_bytes(read_memory::<4>(memory, block)?) as usize;
    let data = memory.data();
    let start = block + BLOCK_HEADER_BYTES;
    let cells = data.get(start..start + count).ok_or_else(out_of_bounds)?;
    // Another thread of the Run may write elsewhere in the memory; these bytes are this node's own block.
    Ok(cells.iter().map(|byte| unsafe { *byte.get() }).collect())
}

fn read_memory<const N: usize>(memory: &SharedMemory, address: usize) -> Result<[u8; N], Error> {
    let cells = memory.data().get(address..address + N).ok_or_else(out_of_bounds)?;
    Ok(std::array::from_fn(|index| unsafe { *cells[index].get() }))
}

fn write_memory(memory: &SharedMemory, address: usize, bytes: &[u8]) -> Result<(), Error> {
    let cells = memory.data().get(address..address + bytes.len()).ok_or_else(out_of_bounds)?;
    for (cell, byte) in cells.iter().zip(bytes) {
        unsafe { *cell.get() = *byte };
    }
    Ok(())
}

fn out_of_bounds() -> Error {
    Error::msg("a store-of-globals import reached past the end of the Run's memory")
}
