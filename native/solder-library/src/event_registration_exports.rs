//! The six functions of Programming ▸ Dialog & User Interface ▸ Events (DT-185) as the compiled node calls them
//! (core/compiler/nodes/dynamic-events.ts): each takes its inputs and the places of its outputs, and composes its error out
//! (error_out.rs). Which of them act with an error in, and their codes, are LabVIEW's as measured
//! (labview-captures/reports/2027-01-01-dynamic-events.md §5 and §8).

use alloc::vec::Vec;

use crate::error_out::{has_error, pass_on, pass_warning};
use crate::event_registrations::{EventObject, Registered, SourceChange};
use crate::event_run::{locked, ModuleWaits};
use crate::synchronization_run::current_owner;
use crate::event_table::{EventData, Flush};
use crate::memory::{block_bytes, write_block};
use crate::panel_state::PanelObject;
use crate::refnum_table::InvalidRefnum;
use crate::wait_record::{passed_error, raise, store_word};

const GENERATE: &[u8] = b"Generate User Event";
const UNREGISTER: &[u8] = b"Unregister For Events";
const FLUSH: &[u8] = b"Flush Event Queue";

mod codes {
    /// A user event that does not exist, or a registration that no longer does.
    pub const GONE: i32 = 1;
    /// What was never a registration, and for Flush one that is gone too.
    pub const INVALID_REFNUM: i32 = 1055;
    /// Flush asked for a structure's own events outside of any.
    pub const NO_STRUCTURE: i32 = 1088;
}

/// What a user event's data node gives in Source and in Type (measured).
const USER_EVENT_SOURCE: u32 = 25;
pub const USER_EVENT_KIND: u32 = 1000;
/// The place of high priority in the enumeration of `priority`.
const HIGH_PRIORITY: i32 = 0;
const NOT_A_REFNUM: u32 = 0;

/// The outputs of a function that acts with an error in too, which it then passes on.
fn finish(error_in: u32, error_out: u32, failure: Option<i32>, function: &[u8], chain: i32) {
    match failure {
        _ if unsafe { has_error(error_in) } => unsafe { pass_on(error_out, error_in) },
        Some(code) => raise(error_out, function, code, chain),
        None => unsafe { pass_warning(error_out, error_in) },
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn user_event_create(error_in: u32, refnum_place: u32, error_out: u32) {
    store_word(refnum_place, NOT_A_REFNUM);
    if passed_error(error_in, error_out) {
        return;
    }
    store_word(refnum_place, locked(|events| events.registrations.create_user_event(current_owner())));
    unsafe { pass_warning(error_out, error_in) };
}

/// Generate User Event: the flat bytes of its data are in `data_cell`.
#[unsafe(no_mangle)]
pub extern "C" fn user_event_generate(refnum: u32, data_cell: u32, priority: i32, now: u32, error_in: u32, error_out: u32, chain: i32) {
    if passed_error(error_in, error_out) {
        return;
    }
    let data = EventData { kind: USER_EVENT_KIND, source: USER_EVENT_SOURCE, time: now, old: Vec::new(), new: unsafe { block_bytes(data_cell) }.to_vec(), value_type: 0, filter: false };
    let exists = locked(|events| {
        let exists = events.registrations.is_user_event(refnum);
        if exists {
            events.raise_dynamic(EventObject::UserEvent(refnum), &data, priority == HIGH_PRIORITY, &mut ModuleWaits);
        }
        exists
    });
    if exists {
        unsafe { pass_warning(error_out, error_in) };
    } else {
        raise(error_out, GENERATE, codes::GONE, chain);
    }
}

#[unsafe(no_mangle)]
pub extern "C" fn user_event_destroy(refnum: u32, error_in: u32, error_out: u32) {
    locked(|events| events.registrations.destroy_user_event(refnum));
    finish(error_in, error_out, None, b"", 0);
}

/// How a source is in the flat bytes of its row (core/compiler/nodes/dynamic-events.ts SOURCE_SHAPE): one refnum or an array of them,
/// of user events or of controls.
const IS_ARRAY: u8 = 1;
const IS_CONTROL: u8 = 2;

/// The count of the refnums of a source with nothing wired.
const UNWIRED: u32 = u32::MAX;

/// One row of Register For Events added to the block in `list_cell`, which the first empties: for each source of the row, a byte of
/// `shapes_cell`, the count of its refnums, and they.
#[unsafe(no_mangle)]
pub extern "C" fn event_source_add(list_cell: u32, is_first: i32, row_cell: u32, shapes_cell: u32) {
    let (shapes, row) = unsafe { (block_bytes(shapes_cell).to_vec(), if row_cell == 0 { Vec::new() } else { block_bytes(row_cell).to_vec() }) };
    let mut list = if is_first != 0 { Vec::new() } else { unsafe { block_bytes(list_cell) }.to_vec() };
    let mut words = row.chunks_exact(4).map(|word| u32::from_le_bytes([word[0], word[1], word[2], word[3]]));
    for shape in shapes {
        list.push(shape);
        if row_cell == 0 {
            list.extend_from_slice(&UNWIRED.to_le_bytes());
            continue;
        }
        let count = if shape & IS_ARRAY != 0 { words.next().unwrap_or(0) } else { 1 };
        let refnums: Vec<u32> = words.by_ref().take(count as usize).collect();
        list.extend_from_slice(&(refnums.len() as u32).to_le_bytes());
        refnums.iter().for_each(|refnum| list.extend_from_slice(&refnum.to_le_bytes()));
    }
    unsafe { write_block(list_cell, &list) };
}

/// The sources that `event_source_add` left in the block.
fn source_changes(list: &[u8]) -> Vec<SourceChange> {
    let mut changes = Vec::new();
    let mut rest = list;
    let take_word = |rest: &mut &[u8]| {
        let (word, after) = rest.split_first_chunk::<4>()?;
        *rest = after;
        Some(u32::from_le_bytes(*word))
    };
    while let Some((&shape, after)) = rest.split_first() {
        rest = after;
        let count = take_word(&mut rest).unwrap_or(0);
        changes.push(if count == UNWIRED {
            SourceChange::Keep
        } else {
            SourceChange::Listen((0..count).filter_map(|_| registered(shape, take_word(&mut rest)?)).collect())
        });
    }
    changes
}

/// What a refnum of a source listens to; none when it names no control.
fn registered(shape: u8, refnum: u32) -> Option<Registered> {
    let object = if shape & IS_CONTROL != 0 { EventObject::ValueChange(PanelObject::of_refnum(refnum)?.0) } else { EventObject::UserEvent(refnum) };
    Some(Registered { object, refnum })
}

/// Register For Events, with its sources in `list_cell`: the registration `refnum` listens to them, or a new one.
#[unsafe(no_mangle)]
pub extern "C" fn event_register(refnum: u32, list_cell: u32, error_in: u32, refnum_place: u32, error_out: u32) {
    store_word(refnum_place, refnum);
    if passed_error(error_in, error_out) {
        return;
    }
    let changes = source_changes(unsafe { block_bytes(list_cell) });
    store_word(refnum_place, locked(|events| events.registrations.register(refnum, changes, current_owner())));
    unsafe { pass_warning(error_out, error_in) };
}

#[unsafe(no_mangle)]
pub extern "C" fn event_unregister(refnum: u32, error_in: u32, error_out: u32, chain: i32) {
    let failure = match locked(|events| events.registrations.unregister(refnum)) {
        Ok(()) => None,
        Err(InvalidRefnum) if refnum == NOT_A_REFNUM => Some(codes::INVALID_REFNUM),
        Err(InvalidRefnum) => Some(codes::GONE),
    };
    finish(error_in, error_out, failure, UNREGISTER, chain);
}

/// What `include static events?` says: what is wired to it, or nothing.
const NOTHING_WIRED: i32 = -1;
/// No user event wired to Flush. Not A Refnum wired is another thing, which names none.
const ANY_EVENT: u32 = u32::MAX;

/// Flush Event Queue, in a case of the structure whose record is `structure`, 0 outside of any. `kind` and `user_event` say which events,
/// -1 and ANY_EVENT for any; only those before `before` unless it is 0; the newest `keep` of them stay.
#[unsafe(no_mangle)]
pub extern "C" fn event_flush(refnum: u32, structure: u32, include_static: i32, kind: i32, user_event: u32, before: u32, keep: i32, error_in: u32, count_place: u32, error_out: u32, chain: i32) {
    store_word(count_place, 0);
    let flush = Flush {
        structure: (structure != 0 && include_static != 0).then_some(structure),
        kind: u32::try_from(kind).ok(),
        user_event: (user_event != ANY_EVENT).then_some(user_event),
        before: (before != 0).then_some(before),
        keep: usize::try_from(keep).unwrap_or(0),
    };
    let asks_for_none = structure == 0 && include_static != 0 && include_static != NOTHING_WIRED;
    let flushed = if asks_for_none { Err(codes::NO_STRUCTURE) } else { locked(|events| events.flush(refnum, flush)).map_err(|InvalidRefnum| codes::INVALID_REFNUM) };
    if let Ok(count) = flushed {
        store_word(count_place, count);
    }
    finish(error_in, error_out, flushed.err(), FLUSH, chain);
}
