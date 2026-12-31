//! What xsf asks of a C library in the module and CORE-MATH does not have (xsf/wasm/support.cpp): the arithmetic of a double's parts, exact
//! by definition, and memory, from the module's heap.

use alloc::alloc::{alloc, dealloc};
use core::alloc::Layout;

/// The size asked for is kept before the block, for C's `free`, which does not say it.
const HEADER_BYTES: usize = 16;

fn layout_of(bytes: usize) -> Layout {
    // A multiple of the heap's alignment always makes a layout.
    unsafe { Layout::from_size_align_unchecked(bytes + HEADER_BYTES, 8) }
}

#[unsafe(no_mangle)]
unsafe extern "C" fn special_allocate(bytes: usize) -> *mut u8 {
    unsafe {
        let block = alloc(layout_of(bytes));
        *(block as *mut usize) = bytes;
        block.add(HEADER_BYTES)
    }
}

#[unsafe(no_mangle)]
unsafe extern "C" fn special_free(address: *mut u8) {
    if address.is_null() {
        return;
    }
    unsafe {
        let block = address.sub(HEADER_BYTES);
        dealloc(block, layout_of(*(block as *const usize)));
    }
}

/// The fraction of a number, between a half and one, and its power of two.
#[unsafe(no_mangle)]
unsafe extern "C" fn frexp(x: f64, exponent: *mut i32) -> f64 {
    let (fraction, power) = libm::frexp(x);
    unsafe { *exponent = power };
    fraction
}

#[unsafe(no_mangle)]
unsafe extern "C" fn modf(x: f64, whole: *mut f64) -> f64 {
    let (fraction, integer) = libm::modf(x);
    unsafe { *whole = integer };
    fraction
}
