//! The three functions of Occurrences (DT-170 §4) as the compiled node calls them (core/compiler/nodes/occurrences.ts). They have no
//! error terminals: a refnum of nothing is no error, its Wait answers timed out at once and its Set does nothing (measured,
//! labview-captures/reports/2026-12-26-synchronization.md).

use crate::synchronization_run::{begin_waiting, with_tables, ModuleWaits};
use crate::wait_record::{store_word, DONE, TIMED_OUT, WAITS};

#[unsafe(no_mangle)]
pub extern "C" fn occurrence_generate(record: u32) -> u32 {
    with_tables(|tables| tables.occurrences.generate(record))
}

#[unsafe(no_mangle)]
pub extern "C" fn occurrence_set(refnum: u32) {
    let _nothing_to_set = with_tables(|tables| tables.occurrences.set(refnum, &mut ModuleWaits));
}

/// The first step of Wait on Occurrence, whose record is the word of its output `timed out`.
#[unsafe(no_mangle)]
pub extern "C" fn occurrence_wait_begin(record: u32, refnum: u32, ignore_previous: i32, timeout: i32) -> i32 {
    let (next, timed_out) = with_tables(|tables| match tables.occurrences.is_news(refnum, record, ignore_previous != 0) {
        Ok(true) => (DONE, false),
        Ok(false) if timeout != 0 => match tables.occurrences.wait(refnum, begin_waiting(record, timeout)) {
            Ok(()) => (WAITS, false),
            Err(_) => unreachable!("the occurrence was found under this same lock"),
        },
        _ => (DONE, true),
    });
    store_word(record, timed_out as u32);
    next
}

/// The last step: the occurrence was set, or the wait timed out.
#[unsafe(no_mangle)]
pub extern "C" fn occurrence_wait_step(record: u32, how: i32) -> i32 {
    if how == TIMED_OUT {
        with_tables(|tables| tables.occurrences.forget(record));
    }
    store_word(record, (how == TIMED_OUT) as u32);
    DONE
}
