//! Reading and writing a Run's shared memory from Rust, and filling a block of the module's own. The bytes reached here
//! are one node's: another thread of the Run may write elsewhere in the memory at the same time, never in them, so they
//! are read and written plainly; what makes them visible to the clump that reads them next is the atomic operation that
//! wakes it (the scheduler's `wake_external`) or the import's return.

use wasmtime::{AsContextMut, Error, SharedMemory, TypedFunc};

/// A string block's first 4 bytes hold its byte count (`core/compiler/linear-memory.mjs`).
pub const BLOCK_HEADER_BYTES: usize = 4;
/// The module's export that makes a cell's block hold a number of bytes and gives its address.
pub const RESIZE_EXPORT: &str = "redimensionar";

/// The module's `redimensionar`: (cell, byte count) → the block's address.
pub type Resize = TypedFunc<(i32, i32), i32>;

/// `N` bytes of `memory` from `address`.
pub fn read<const N: usize>(memory: &SharedMemory, address: usize) -> Result<[u8; N], Error> {
    let cells = memory.data().get(address..address + N).ok_or_else(out_of_bounds)?;
    Ok(std::array::from_fn(|index| unsafe { *cells[index].get() }))
}

/// Writes `bytes` into `memory` from `address`.
pub fn write(memory: &SharedMemory, address: usize, bytes: &[u8]) -> Result<(), Error> {
    let cells = memory.data().get(address..address + bytes.len()).ok_or_else(out_of_bounds)?;
    for (cell, byte) in cells.iter().zip(bytes) {
        unsafe { *cell.get() = *byte };
    }
    Ok(())
}

/// The bytes of the string block whose handle is in `cell` (none for an empty cell).
pub fn block_bytes(memory: &SharedMemory, cell: i32) -> Result<Vec<u8>, Error> {
    let block = u32::from_le_bytes(read::<4>(memory, cell as u32 as usize)?) as usize;
    if block == 0 {
        return Ok(Vec::new());
    }
    let count = u32::from_le_bytes(read::<4>(memory, block)?) as usize;
    let start = block + BLOCK_HEADER_BYTES;
    let cells = memory.data().get(start..start + count).ok_or_else(out_of_bounds)?;
    Ok(cells.iter().map(|byte| unsafe { *byte.get() }).collect())
}

/// Makes the string block of `cell` hold `bytes`: the module resizes it (it may move, or grow the memory), then the
/// count and the bytes are written into it.
pub fn fill_block(store: impl AsContextMut, resize: &Resize, memory: &SharedMemory, cell: i32, bytes: &[u8]) -> Result<(), Error> {
    let block = resize.call(store, (cell, (BLOCK_HEADER_BYTES + bytes.len()) as i32))? as u32 as usize;
    write(memory, block, &(bytes.len() as u32).to_le_bytes())?;
    write(memory, block + BLOCK_HEADER_BYTES, bytes)
}

fn out_of_bounds() -> Error {
    Error::msg("a native import reached past the end of the Run's memory")
}
