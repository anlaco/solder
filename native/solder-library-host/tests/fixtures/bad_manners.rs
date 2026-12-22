//! A library that does to its host what a bad one does: it faults, it does not return, and it keeps things between calls.

use std::sync::atomic::{AtomicI32, Ordering};
use std::time::Duration;

static KEPT: AtomicI32 = AtomicI32::new(0);

/// Adds one to what the library keeps, and gives it.
#[unsafe(no_mangle)]
pub extern "C" fn count_up() -> i32 {
    KEPT.fetch_add(1, Ordering::SeqCst) + 1
}

/// Writes through a pointer that points nowhere.
#[unsafe(no_mangle)]
pub extern "C" fn write_nowhere() {
    unsafe { std::ptr::write_volatile(std::ptr::without_provenance_mut::<u8>(8), 1) }
}

static WAITING: AtomicI32 = AtomicI32::new(0);

#[unsafe(no_mangle)]
pub extern "C" fn wait_milliseconds(milliseconds: u32) {
    WAITING.fetch_add(1, Ordering::SeqCst);
    std::thread::sleep(Duration::from_millis(milliseconds.into()));
    WAITING.fetch_sub(1, Ordering::SeqCst);
}

/// How many calls of `wait_milliseconds` have not returned.
#[unsafe(no_mangle)]
pub extern "C" fn calls_waiting() -> i32 {
    WAITING.load(Ordering::SeqCst)
}

/// The number of the process it runs in.
#[unsafe(no_mangle)]
pub extern "C" fn process_number() -> u32 {
    std::process::id()
}

/// A number of the thread it runs in, the same at each call from it.
#[unsafe(no_mangle)]
pub extern "C" fn thread_number() -> u64 {
    static LAST: AtomicI32 = AtomicI32::new(0);
    thread_local!(static NUMBER: i32 = LAST.fetch_add(1, Ordering::SeqCst) + 1);
    NUMBER.with(|number| *number as u64)
}

/// Turns each byte of a buffer over.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn invert(bytes: *mut u8, count: u32) {
    unsafe { std::slice::from_raw_parts_mut(bytes, count as usize) }.iter_mut().for_each(|byte| *byte = !*byte);
}
