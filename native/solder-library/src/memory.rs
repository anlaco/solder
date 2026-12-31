//! The module's memory as the library sees it (core/compiler/linear-memory.ts): a cell holds the address of its block,
//! 0 for an empty one; a string's or a path's block is its byte count (U32) then its bytes; an array's block is its size
//! (U32), 4 bytes of padding and its elements. The library asks the module for memory through the module's own
//! functions, which it imports and the join wires to them (DT-121 §5): the heap is the Run's, one for every thread.

use alloc::vec::Vec;

#[cfg(target_arch = "wasm32")]
mod module {
    #[link(wasm_import_module = "env")]
    unsafe extern "C" {
        /// A block of the heap where `bytes` fit (under the heap's lock).
        pub fn asignar(bytes: u32) -> u32;
        /// Gives a block back to the heap.
        pub fn liberar(address: u32);
        /// Makes the block of `cell` hold `bytes` bytes and gives its address.
        pub fn redimensionar(cell: u32, bytes: u32) -> u32;
        /// Makes the block of `cell` an array of `count` elements of `size` bytes and gives where they start.
        pub fn nuevo_array(cell: u32, count: u32, size: u32, by_reference: u32) -> u32;
        /// Ends the Run saying that it is out of memory (DT-148 §8).
        pub fn memory_full() -> !;
    }
}

/// The heap's blocks are 4-aligned; a larger alignment is made by asking for more and keeping, just before the address
/// given out, the block's own address.
#[cfg(target_arch = "wasm32")]
mod allocator {
    use core::alloc::{GlobalAlloc, Layout};

    const BLOCK_ALIGNMENT: usize = 4;
    const KEPT_ADDRESS_BYTES: usize = 4;

    pub struct ModuleHeap;

    unsafe impl GlobalAlloc for ModuleHeap {
        unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
            if layout.align() <= BLOCK_ALIGNMENT {
                return unsafe { super::module::asignar(layout.size() as u32) } as usize as *mut u8;
            }
            let block = unsafe { super::module::asignar((layout.size() + layout.align() + KEPT_ADDRESS_BYTES) as u32) } as usize;
            let aligned = (block + KEPT_ADDRESS_BYTES + layout.align() - 1) & !(layout.align() - 1);
            unsafe { *((aligned - KEPT_ADDRESS_BYTES) as *mut u32) = block as u32 };
            aligned as *mut u8
        }

        unsafe fn dealloc(&self, address: *mut u8, layout: Layout) {
            let block = if layout.align() <= BLOCK_ALIGNMENT { address as u32 } else { unsafe { *((address as usize - KEPT_ADDRESS_BYTES) as *const u32) } };
            unsafe { super::module::liberar(block) };
        }
    }

    #[global_allocator]
    static HEAP: ModuleHeap = ModuleHeap;
}

/// A string block's or array block's header before its bytes or elements.
const STRING_HEADER_BYTES: usize = 4;
const ARRAY_HEADER_BYTES: usize = 8;
/// A cell, an element of an array of strings: 4 bytes holding its block's address.
const CELL_BYTES: u32 = 4;

/// The bytes of the string or path whose cell is `cell`: empty for an empty cell.
///
/// # Safety
/// `cell` is a cell of the Run's memory, and its block, if any, holds its count and that many bytes.
pub unsafe fn block_bytes<'a>(cell: u32) -> &'a [u8] {
    let block = unsafe { *(cell as usize as *const u32) } as usize;
    if block == 0 {
        return &[];
    }
    let count = unsafe { *(block as *const u32) } as usize;
    unsafe { core::slice::from_raw_parts((block + STRING_HEADER_BYTES) as *const u8, count) }
}

/// The cells of the strings of a 1D array of strings whose cell is `cell`.
///
/// # Safety
/// `cell` is a cell of the Run's memory holding a 1D array of strings.
pub unsafe fn string_array_cells(cell: u32) -> impl Iterator<Item = u32> {
    let block = unsafe { *(cell as usize as *const u32) } as usize;
    let count = if block == 0 { 0 } else { unsafe { *(block as *const u32) } };
    (0..count).map(move |index| (block + ARRAY_HEADER_BYTES) as u32 + index * CELL_BYTES)
}

/// Writes `bytes` as the string or path block of `cell`.
///
/// # Safety
/// `cell` is a cell of the Run's memory.
#[cfg(target_arch = "wasm32")]
pub unsafe fn write_block(cell: u32, bytes: &[u8]) {
    let block = unsafe { module::redimensionar(cell, (STRING_HEADER_BYTES + bytes.len()) as u32) } as usize;
    unsafe {
        *(block as *mut u32) = bytes.len() as u32;
        core::ptr::copy_nonoverlapping(bytes.as_ptr(), (block + STRING_HEADER_BYTES) as *mut u8, bytes.len());
    }
}

/// Puts `bytes` after the first `written` of the string block of `cell`, which grows for them; its count is left to the caller, who
/// may still write more.
///
/// # Safety
/// `cell` is a cell of the Run's memory whose block, if any, holds those first bytes.
#[cfg(target_arch = "wasm32")]
pub unsafe fn extend_block(cell: u32, written: u32, bytes: &[u8]) {
    let start = STRING_HEADER_BYTES + written as usize;
    let block = unsafe { module::redimensionar(cell, (start + bytes.len()) as u32) } as usize;
    unsafe { core::ptr::copy_nonoverlapping(bytes.as_ptr(), (block + start) as *mut u8, bytes.len()) };
}

/// Ends the Run: what it asks for fits in no memory.
#[cfg(target_arch = "wasm32")]
pub fn memory_full() -> ! {
    unsafe { module::memory_full() }
}

/// Writes `strings` as a 1D array of strings into `cell`, each its own block.
///
/// # Safety
/// `cell` is a cell of the Run's memory.
#[cfg(target_arch = "wasm32")]
pub unsafe fn write_string_array<'a>(cell: u32, strings: impl ExactSizeIterator<Item = &'a [u8]>) {
    const BY_REFERENCE: u32 = 1;
    let elements = unsafe { module::nuevo_array(cell, strings.len() as u32, CELL_BYTES, BY_REFERENCE) };
    for (index, string) in strings.enumerate() {
        unsafe { write_block(elements + index as u32 * CELL_BYTES, string) };
    }
}

/// Where the elements of the array whose cell is `cell` start, and its size in each of `dimensions`: none for an empty
/// cell.
///
/// # Safety
/// `cell` is a cell of the Run's memory holding an array of `dimensions` dimensions.
pub unsafe fn array_elements(cell: u32, dimensions: usize) -> (usize, Vec<usize>) {
    let block = unsafe { *(cell as usize as *const u32) } as usize;
    if block == 0 {
        return (0, alloc::vec![0; dimensions]);
    }
    let sizes = (0..dimensions).map(|dimension| unsafe { *((block + 4 * dimension) as *const u32) } as usize).collect();
    (block + ARRAY_HEADER_BYTES, sizes)
}

/// Makes `cell` an array of `sizes` whose elements take `element_bytes` each (cells when `by_reference`) and gives where
/// they start.
///
/// # Safety
/// `cell` is a cell of the Run's memory holding an array of `sizes.len()` dimensions, or empty.
#[cfg(target_arch = "wasm32")]
pub unsafe fn new_array(cell: u32, sizes: &[usize], element_bytes: u32, by_reference: bool) -> usize {
    let count: usize = sizes.iter().product();
    let elements = unsafe { module::nuevo_array(cell, count as u32, element_bytes, u32::from(by_reference)) } as usize;
    for (dimension, &size) in sizes.iter().enumerate() {
        unsafe { *((elements - ARRAY_HEADER_BYTES + 4 * dimension) as *mut u32) = size as u32 };
    }
    elements
}

/// `SCHEDULER + HEADER.pathRules` (core/compiler/linear-memory.ts, scheduler-layout.ts): 1 on Windows' rules, 0 on
/// POSIX's, written by the host as the Run starts (DT-120 §3).
#[cfg(target_arch = "wasm32")]
const PATH_RULES_ADDRESS: usize = 144 + 100;
#[cfg(target_arch = "wasm32")]
const WINDOWS_RULES: u32 = 1;

/// `SCHEDULER + HEADER.decimalSeparator`: the system's decimal separator, a Unicode code point written by the host as
/// the Run starts (DT-120 §3).
#[cfg(target_arch = "wasm32")]
const DECIMAL_SEPARATOR_ADDRESS: usize = 144 + 120;

/// The system's decimal separator.
#[cfg(target_arch = "wasm32")]
pub fn system_separator() -> char {
    char::from_u32(unsafe { *(DECIMAL_SEPARATOR_ADDRESS as *const u32) }).unwrap_or('.')
}

/// Does the Run follow Windows' rules (its paths, its end of line)?
#[cfg(target_arch = "wasm32")]
pub fn windows_rules() -> bool {
    unsafe { *(PATH_RULES_ADDRESS as *const u32) == WINDOWS_RULES }
}
