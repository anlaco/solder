//! The nine functions of Notifier Operations (DT-170) as the compiled node calls them (core/compiler/nodes/notifiers.ts): each
//! takes its inputs and the places of its outputs, and composes its error out (error_out.rs). The four Waits share their two
//! steps, as a queue's Dequeue has (queue_exports.rs). Error codes and behaviour are LabVIEW's as measured
//! (labview-captures/reports/2026-12-26-synchronization.md).

use alloc::vec::Vec;

use crate::error_out::{has_error, pass_on, pass_warning};
use crate::memory::{block_bytes, write_block};
use crate::notifier_table::{News, WaitKind};
use crate::refnum_table::{InvalidRefnum, ObtainError};
use crate::synchronization_run::{begin_waiting, current_owner, with_tables, ModuleWaits};
use crate::wait_record::{codes, passed_error, put_news, raise, store_word, Kept, WaitRecord, DELIVERED, DONE, SEVERAL, TIMED_OUT, WAITS, WITH_HISTORY};

const OBTAIN: &[u8] = b"Obtain Notifier";
const SEND: &[u8] = b"Send Notification";
const CANCEL: &[u8] = b"Cancel Notification";
const STATUS: &[u8] = b"Get Notifier Status";
const RELEASE: &[u8] = b"Release Notifier";

/// The name of the Wait function of a variant.
fn wait_function(variant: u32) -> &'static [u8] {
    match (variant & SEVERAL != 0, variant & WITH_HISTORY != 0) {
        (false, false) => b"Wait on Notification",
        (false, true) => b"Wait on Notification with Notifier History",
        (true, false) => b"Wait on Notification from Multiple",
        (true, true) => b"Wait on Notification from Multiple with Notifier History",
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn notifier_obtain(name_cell: u32, data_type: u32, create: i32, error_in: u32, refnum_place: u32, created_place: u32, error_out: u32, chain: i32) {
    store_word(refnum_place, 0);
    store_word(created_place, 0);
    if passed_error(error_in, error_out) {
        return;
    }
    let name = unsafe { block_bytes(name_cell) };
    match with_tables(|tables| tables.notifiers.obtain(name, data_type, create != 0, current_owner())) {
        Ok((refnum, created)) => {
            store_word(refnum_place, refnum);
            store_word(created_place, created as u32);
            unsafe { pass_warning(error_out, error_in) };
        }
        Err(ObtainError::NotFound) => raise(error_out, OBTAIN, codes::NOT_FOUND, chain),
        Err(ObtainError::OtherType) => raise(error_out, OBTAIN, codes::OTHER_TYPE, chain),
    }
}

/// Send Notification: its flat bytes are in `notification_cell`.
#[unsafe(no_mangle)]
pub extern "C" fn notifier_send(refnum: u32, notification_cell: u32, error_in: u32, error_out: u32, chain: i32) {
    if passed_error(error_in, error_out) {
        return;
    }
    let notification = unsafe { block_bytes(notification_cell) }.to_vec();
    match with_tables(|tables| tables.notifiers.send(refnum, notification, &mut ModuleWaits)) {
        Ok(()) => unsafe { pass_warning(error_out, error_in) },
        Err(InvalidRefnum) => raise(error_out, SEND, codes::INVALID_REFNUM, chain),
    }
}

/// The refnums in the record of a wait on several, the flat form of their array: its size, then each.
fn refnums_in(node: WaitRecord) -> Vec<u32> {
    let bytes = unsafe { block_bytes(node.refnums_cell()) };
    bytes.chunks_exact(4).skip(1).map(|refnum| u32::from_le_bytes([refnum[0], refnum[1], refnum[2], refnum[3]])).collect()
}

/// What the first step of a Wait finds: its answer, or none yet and the clump registered.
enum Outcome {
    News(Vec<News>),
    TimedOut,
    Waits,
}

/// The first step of the four Waits; `refnum` is the notifier of a wait on one, and the refnums of a wait on several are in
/// the record. The record is given the default first, which is what an error in, an error or a timeout leaves.
#[unsafe(no_mangle)]
pub extern "C" fn notifier_wait_begin(record: u32, refnum: u32, ignore_previous: i32, timeout: i32, error_in: u32, timed_out: u32, error_out: u32, variant: u32, default_value: u32, chain: i32) -> i32 {
    let node = WaitRecord(record);
    let kind = WaitKind { several: variant & SEVERAL != 0, history: variant & WITH_HISTORY != 0 };
    node.keep(Kept { error_in, error_out, timed_out, chain, variant, default_value });
    let refnums = if kind.several { refnums_in(node) } else { [refnum].to_vec() };
    put_nothing(node);
    if passed_error(error_in, error_out) {
        node.set_timed_out(false);
        return DONE;
    }
    let outcome = with_tables(|tables| {
        let news = tables.notifiers.news(&refnums, record, kind, ignore_previous != 0)?;
        if !news.is_empty() {
            return Ok(Outcome::News(news));
        }
        if timeout == 0 {
            return Ok(Outcome::TimedOut);
        }
        tables.notifiers.wait(&refnums, begin_waiting(record, timeout), kind)?;
        Ok(Outcome::Waits)
    });
    match outcome {
        Ok(Outcome::Waits) => return WAITS,
        Ok(Outcome::News(news)) => {
            put_news(node, &news);
            node.finish(false);
        }
        Ok(Outcome::TimedOut) => node.finish(true),
        Err(InvalidRefnum) => node.fail(wait_function(variant), codes::INVALID_REFNUM),
    }
    DONE
}

/// The default notification, or empty lists.
fn put_nothing(node: WaitRecord) {
    node.put_default();
    put_news(node, &[]);
}

/// The last step of the four Waits: the notification is in the record, or the wait timed out or its notifier was released.
#[unsafe(no_mangle)]
pub extern "C" fn notifier_wait_step(record: u32, how: i32) -> i32 {
    let node = WaitRecord(record);
    match how {
        DELIVERED => node.finish(false),
        TIMED_OUT => {
            with_tables(|tables| tables.notifiers.forget(record));
            node.finish(true);
        }
        _ => node.fail(wait_function(node.variant()), codes::RELEASED_WHILE_WAITING),
    }
    DONE
}

/// Writes the notification, or the default when there is none.
fn put_notification(cell: u32, notification: Option<Vec<u8>>, default_value: u32) {
    match notification {
        Some(bytes) => unsafe { write_block(cell, &bytes) },
        None => unsafe { write_block(cell, block_bytes(default_value)) },
    }
}

/// Cancel Notification: the notification taken out, the default when there was none.
#[unsafe(no_mangle)]
pub extern "C" fn notifier_cancel(refnum: u32, error_in: u32, notification_cell: u32, error_out: u32, default_value: u32, chain: i32) {
    put_notification(notification_cell, None, default_value);
    if passed_error(error_in, error_out) {
        return;
    }
    match with_tables(|tables| tables.notifiers.cancel(refnum)) {
        Ok(cancelled) => {
            put_notification(notification_cell, cancelled, default_value);
            unsafe { pass_warning(error_out, error_in) };
        }
        Err(InvalidRefnum) => raise(error_out, CANCEL, codes::INVALID_REFNUM, chain),
    }
}

/// Get Notifier Status: its name, its notification and how many nodes wait on it.
#[unsafe(no_mangle)]
pub extern "C" fn notifier_status(refnum: u32, error_in: u32, name_cell: u32, notification_cell: u32, waiting_place: u32, error_out: u32, default_value: u32, chain: i32) {
    unsafe { write_block(name_cell, &[]) };
    put_notification(notification_cell, None, default_value);
    store_word(waiting_place, 0);
    if passed_error(error_in, error_out) {
        return;
    }
    match with_tables(|tables| tables.notifiers.status(refnum)) {
        Ok(status) => {
            unsafe { write_block(name_cell, &status.name) };
            put_notification(notification_cell, status.notification, default_value);
            store_word(waiting_place, status.waiting as u32);
            unsafe { pass_warning(error_out, error_in) };
        }
        Err(InvalidRefnum) => raise(error_out, STATUS, codes::INVALID_REFNUM, chain),
    }
}

/// Release Notifier: its name and last notification. It releases even with an error in, which passes on unchanged (measured).
#[unsafe(no_mangle)]
pub extern "C" fn notifier_release(refnum: u32, force: i32, error_in: u32, name_cell: u32, notification_cell: u32, error_out: u32, default_value: u32, chain: i32) {
    unsafe { write_block(name_cell, &[]) };
    put_notification(notification_cell, None, default_value);
    let incoming_error = unsafe { has_error(error_in) };
    match with_tables(|tables| tables.notifiers.release(refnum, force != 0, &mut ModuleWaits)) {
        Ok((name, notification)) => {
            unsafe { write_block(name_cell, &name) };
            put_notification(notification_cell, notification, default_value);
            unsafe { pass_warning(error_out, error_in) };
        }
        Err(InvalidRefnum) if !incoming_error => raise(error_out, RELEASE, codes::INVALID_REFNUM, chain),
        Err(InvalidRefnum) => {}
    }
    if incoming_error {
        unsafe { pass_on(error_out, error_in) };
    }
}
