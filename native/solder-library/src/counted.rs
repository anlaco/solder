//! A value shared by count (DT-147, amendment of 2026-12-23 §3): whoever keeps it adds one, whoever lets it go takes one, and
//! the last one frees it. The counts are the module's own functions (core/compiler/counts.ts), written with WebAssembly's atomic
//! instructions. Not Rust's `Arc`: this library is built without those instructions, where `Arc` would count without them, in
//! silence, in a memory that several threads share.

use alloc::boxed::Box;
use core::ops::Deref;
use core::ptr::NonNull;

/// The block of a counted value: the count is its first word, where the module's functions and the compiled code look for it.
#[repr(C)]
struct Shared<T> {
    count: u32,
    value: T,
}

#[cfg(target_arch = "wasm32")]
mod counts {
    #[link(wasm_import_module = "env")]
    unsafe extern "C" {
        /// One more keeps the value whose count is at `address`.
        pub fn retain(address: u32);
        /// One less keeps it; 1 when it was the last.
        pub fn release(address: u32) -> u32;
        /// How many keep it now.
        pub fn count_of(address: u32) -> u32;
    }
}

/// The same on the computer that runs the unit tests.
#[cfg(not(target_arch = "wasm32"))]
mod counts {
    use core::sync::atomic::{AtomicU32, Ordering};

    fn count(address: *mut u32) -> &'static AtomicU32 {
        unsafe { AtomicU32::from_ptr(address) }
    }
    pub unsafe fn retain(address: *mut u32) {
        count(address).fetch_add(1, Ordering::SeqCst);
    }
    pub unsafe fn release(address: *mut u32) -> u32 {
        u32::from(count(address).fetch_sub(1, Ordering::SeqCst) == 1)
    }
    pub unsafe fn count_of(address: *mut u32) -> u32 {
        count(address).load(Ordering::SeqCst)
    }
}

/// A counted value: cloning it counts one more and copies nothing. It is the address of its block and nothing else.
#[repr(transparent)]
pub struct Counted<T> {
    shared: NonNull<Shared<T>>,
}

// Its count is atomic and its value is changed only by whoever is alone with it.
unsafe impl<T: Send + Sync> Send for Counted<T> {}
unsafe impl<T: Send + Sync> Sync for Counted<T> {}

impl<T> Counted<T> {
    pub fn new(value: T) -> Self {
        #[cfg(test)]
        alive::add(1);
        Counted { shared: NonNull::from(Box::leak(Box::new(Shared { count: 1, value }))) }
    }

    /// Where its count is, as the module's functions take it.
    #[cfg(target_arch = "wasm32")]
    fn count_address(&self) -> u32 {
        self.shared.as_ptr() as usize as u32
    }
    #[cfg(not(target_arch = "wasm32"))]
    fn count_address(&self) -> *mut u32 {
        self.shared.as_ptr().cast()
    }

    /// Are the two the same value, not only equal ones?
    pub fn is(&self, other: &Self) -> bool {
        self.shared == other.shared
    }

    /// Lets it go; its value when nobody else keeps it. Of several threads that let it go at once, exactly one gets it.
    pub fn into_last(self) -> Option<T> {
        let counted = core::mem::ManuallyDrop::new(self);
        let is_last = unsafe { counts::release(counted.count_address()) } != 0;
        is_last.then(|| {
            #[cfg(test)]
            alive::add(-1);
            unsafe { Box::from_raw(counted.shared.as_ptr()) }.value
        })
    }

    /// The value, to be changed: this one when nobody else keeps it, else a copy that takes its place here.
    pub fn to_change(&mut self) -> &mut T
    where
        T: Clone,
    {
        if unsafe { counts::count_of(self.count_address()) } != 1 {
            let copy = Counted::new((**self).clone());
            *self = copy;
        }
        unsafe { &mut self.shared.as_mut().value }
    }
}

impl<T> Deref for Counted<T> {
    type Target = T;
    fn deref(&self) -> &T {
        unsafe { &self.shared.as_ref().value }
    }
}

impl<T> Clone for Counted<T> {
    fn clone(&self) -> Self {
        unsafe { counts::retain(self.count_address()) };
        Counted { shared: self.shared }
    }
}

impl<T> Drop for Counted<T> {
    fn drop(&mut self) {
        drop(unsafe { core::ptr::read(self) }.into_last());
    }
}

/// How many counted values this thread has made and not yet freed: what the tests look at for one forgotten.
#[cfg(test)]
pub mod alive {
    use std::cell::Cell;

    thread_local!(static ALIVE: Cell<i64> = const { Cell::new(0) });

    pub fn add(change: i64) {
        ALIVE.with(|alive| alive.set(alive.get() + change));
    }
    pub fn here() -> i64 {
        ALIVE.with(Cell::get)
    }
}
