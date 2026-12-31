//! The functions of maps and sets (DT-179) as the compiled code calls them (core/compiler/nodes/collections.ts, memory-ops.ts and flat-values.ts). One
//! lies in a cell of the Run's memory: the address of its tree, counted, as a variant's body is (variant_exports.rs). A function reads the
//! cells that come in without counting, and lets go of what the cell it writes held.
//!
//! A key or a value goes in and out by the address of a place in memory, with the cell of the bytes of its type: a set's
//! functions have no value, and 0 for its type.

use alloc::borrow::Cow;
use alloc::vec::Vec;
use core::cmp::Ordering;

use crate::array::element::Element;
use crate::collection::{Collection, Held, Key};
use crate::memory::{block_bytes, extend_block, memory_full, new_array};
use crate::value_order::{order_of, take_value, NumberOrder};
use crate::variant_convert::{default_of, Lay};
use crate::variant_exports::{keep_variant, variant_in};
use crate::variant_type::{parse, Reader, Type};

/// The collection in `cell`.
///
/// # Safety
/// `cell` is a cell of the Run's memory that holds a collection, and nobody writes it meanwhile.
pub unsafe fn collection_in<'a>(cell: u32) -> &'a Collection {
    unsafe { &*(cell as usize as *const Collection) }
}

/// Keeps `collection` in `cell`, and lets go of the one it held.
///
/// # Safety
/// `cell` is a cell of the Run's memory that holds a collection, and nobody else reads or writes it meanwhile.
pub unsafe fn keep(cell: u32, collection: Collection) {
    // The old one is let go last: it may be all that kept what `collection` was read from.
    drop(core::mem::replace(unsafe { &mut *(cell as usize as *mut Collection) }, collection));
}

/// The collection of `from` to be changed and kept in `out`: itself, with nobody else's count, when both are one cell.
unsafe fn to_change(from: u32, out: u32) -> Collection {
    if from == out { core::mem::take(unsafe { &mut *(out as usize as *mut Collection) }) } else { unsafe { collection_in(from) }.clone() }
}

/// Does `task` with the bytes that place the key at `at` in a tree of keys of type `of` (Key::order); `None` for one that has none.
unsafe fn with_order<R>(of: &Type, at: u32, task: impl FnOnce(&[u8]) -> Option<R>) -> Option<R> {
    if *of == Type::Text {
        return task(unsafe { block_bytes(at) });
    }
    let element = Element::alone(of);
    let flat = unsafe { element.flat(at as usize) };
    match NumberOrder::of(of, &flat) {
        Some(order) => task(order.bytes()),
        None => task(&order_of(of, &flat)?),
    }
}

/// The value at `at` as a map keeps it.
unsafe fn held_at(of: &Type, at: u32) -> Held {
    match of {
        Type::Variant => Held::Variant(unsafe { variant_in(at) }.clone()),
        Type::Set(_) | Type::Map(..) => Held::Collection(unsafe { collection_in(at) }.clone()),
        _ => Held::Flat(unsafe { Element::alone(of).flat(at as usize) }.into()),
    }
}

/// Writes at `at` the value whose flat form is `flat`.
unsafe fn give_flat(element: &Element, flat: &[u8], at: usize) {
    unsafe { element.fill(at, &mut Reader::new(flat), Lay::Wide) };
}

/// Writes `held` at `at`, a place for an `element` of its type.
unsafe fn give(element: &Element, held: &Held, at: usize) {
    match held {
        Held::Nothing => {}
        Held::Flat(flat) => unsafe { give_flat(element, flat, at) },
        Held::Variant(variant) => unsafe { keep_variant(at as u32, variant.clone()) },
        Held::Collection(collection) => unsafe { keep(at as u32, collection.clone()) },
    }
}

/// The type whose bytes are in `cell`; none for 0.
unsafe fn type_in<'a>(cell: u32) -> Option<Type<'a>> {
    parse(unsafe { block_bytes(cell) })
}

/// The cell `to` keeps the collection of the cell `from` too.
#[unsafe(no_mangle)]
pub extern "C" fn collection_copy(from: u32, to: u32) {
    unsafe { keep(to, collection_in(from).clone()) };
}

/// The cell keeps no collection any more: an empty one.
#[unsafe(no_mangle)]
pub extern "C" fn collection_clear(cell: u32) {
    unsafe { keep(cell, Collection::default()) };
}

/// The order of the collections of type `of` in two cells.
pub fn collection_order(one: u32, two: u32, of: &Type) -> Ordering {
    unsafe { collection_in(one).compare(collection_in(two), of) }
}

/// The same for the comparisons: -1, 0 or 1.
#[unsafe(no_mangle)]
pub extern "C" fn collection_compare(one: u32, two: u32, type_cell: u32) -> i32 {
    unsafe { type_in(type_cell) }.map_or(0, |of| collection_order(one, two, &of) as i32)
}

/// Collection Size.
#[unsafe(no_mangle)]
pub extern "C" fn collection_size(cell: u32) -> i32 {
    unsafe { collection_in(cell) }.len() as i32
}

/// Insert Into Map and Insert Into Set: `from` with the key into `out`; 1 when the key was there, and 2 more when so was its value.
#[unsafe(no_mangle)]
pub extern "C" fn collection_insert(from: u32, key_type: u32, key: u32, held_type: u32, held: u32, out: u32) -> i32 {
    let (Some(key_of), held_of) = (unsafe { (type_in(key_type), type_in(held_type)) }) else { return 0 };
    let Some(key) = Key::new(&key_of, &unsafe { Element::alone(&key_of).flat(key as usize) }) else { return 0 };
    let value = held_of.as_ref().map_or(Held::Nothing, |of| unsafe { held_at(of, held) });
    let mut changed = unsafe { to_change(from, out) };
    let said = changed.insert(key, value, held_of.as_ref());
    unsafe { keep(out, changed) };
    i32::from(said.was_there) + 2 * i32::from(said.is_unchanged)
}

/// Remove From Map and Remove From Set: `from` without the key into `out`, and at `held` what was under it, or its type's default;
/// whether it was there.
#[unsafe(no_mangle)]
pub extern "C" fn collection_remove(from: u32, key_type: u32, key: u32, held_type: u32, held: u32, out: u32) -> i32 {
    let (Some(key_of), held_of) = (unsafe { (type_in(key_type), type_in(held_type)) }) else { return 0 };
    let mut changed = unsafe { to_change(from, out) };
    let removed = unsafe { with_order(&key_of, key, |order| changed.remove(order)) };
    if let Some(of) = &held_of {
        let element = Element::alone(of);
        match &removed {
            Some(old) => unsafe { give(&element, old, held as usize) },
            None => unsafe { element.clear(held as usize) },
        }
    }
    unsafe { keep(out, changed) };
    i32::from(removed.is_some())
}

/// Look In Map and Element of Set?: at `held` what is under the key, or what is at `otherwise`; whether the key is there.
#[unsafe(no_mangle)]
pub extern "C" fn collection_look(from: u32, key_type: u32, key: u32, held_type: u32, otherwise: u32, held: u32) -> i32 {
    let (Some(key_of), held_of) = (unsafe { (type_in(key_type), type_in(held_type)) }) else { return 0 };
    let found = unsafe { with_order(&key_of, key, |order| collection_in(from).get(order)) };
    if let Some(of) = &held_of {
        let element = Element::alone(of);
        match found {
            Some(value) => unsafe { give(&element, value, held as usize) },
            None => unsafe { element.copy(otherwise as usize, held as usize) },
        }
    }
    i32::from(found.is_some())
}

/// The first key, or the last, at `key`; the default of its type when there is none.
#[unsafe(no_mangle)]
pub extern "C" fn collection_end(from: u32, is_last: i32, key_type: u32, key: u32) {
    let Some(of) = (unsafe { type_in(key_type) }) else { return };
    let end = unsafe { collection_in(from) }.end(is_last != 0);
    let flat = end.map_or_else(|| Cow::Owned(default_of(&of)), |end| Cow::Borrowed(end.flat()));
    unsafe { give_flat(&Element::alone(&of), &flat, key as usize) };
}

/// What a loop indexes: the array, in the cell `out`, of the elements of a set, or of the clusters of a key and its value of a map.
#[unsafe(no_mangle)]
pub extern "C" fn collection_to_array(from: u32, key_type: u32, held_type: u32, out: u32) {
    let (Some(key_of), held_of) = (unsafe { (type_in(key_type), type_in(held_type)) }) else { return };
    let collection = unsafe { collection_in(from) };
    let item = held_of.as_ref().map_or_else(|| Element::of(&key_of), |of| Element::cluster([&key_of, of].into_iter()));
    let first = unsafe { new_array(out, &[collection.len()], item.bytes as u32, item.by_reference()) };
    for (index, entry) in collection.items().enumerate() {
        let at = first + index * item.bytes;
        if held_of.is_none() {
            unsafe { give_flat(&item, entry.key.flat(), at) };
            continue;
        }
        for (place, (offset, field)) in item.fields().enumerate() {
            if place == 0 { unsafe { give_flat(field, entry.key.flat(), at + offset) } } else { unsafe { give(field, &entry.held, at + offset) } }
        }
    }
}

/// Appends the collection's flat form to that in the string of `flat`, which has `written` bytes so far; how many it has then.
#[unsafe(no_mangle)]
pub extern "C" fn collection_flatten(cell: u32, flat: u32, written: u32) -> u32 {
    let mut bytes = Vec::new();
    if unsafe { collection_in(cell) }.write(&mut bytes).is_none() {
        // Too many bytes for any memory: the Run ends saying so.
        memory_full();
    }
    unsafe { extend_block(flat, written, &bytes) };
    written + bytes.len() as u32
}

/// Reads into the cell `to` the collection of the type of `type_cell` whose flat form is at the address `at`; the address past it.
/// Its bytes were written by this module or passed `collection_check`.
#[unsafe(no_mangle)]
pub extern "C" fn collection_unflatten(at: u32, to: u32, type_cell: u32) -> u32 {
    let Some(of) = (unsafe { type_in(type_cell) }) else { return at };
    let mut flat = Reader::new(unsafe { rest_of_memory(at) });
    let before = flat.rest().len();
    unsafe { keep(to, Collection::read(&of, &mut flat).unwrap_or_default()) };
    at + (before - flat.rest().len()) as u32
}

/// From `at` to the end of the memory: a flat form says itself where it ends.
unsafe fn rest_of_memory<'a>(at: u32) -> &'a [u8] {
    const PAGE_BYTES: usize = 65536;
    // A slice may not be longer than half of the address space.
    let bytes = (core::arch::wasm32::memory_size(0) * PAGE_BYTES - at as usize).min(isize::MAX as usize);
    unsafe { core::slice::from_raw_parts(at as usize as *const u8, bytes) }
}

/// The address past the collection of the type of `type_cell` at `at`, or 0 when the bytes up to `end` do not hold one: a viewer
/// wrote them, and may have written anything.
#[unsafe(no_mangle)]
pub extern "C" fn collection_check(at: u32, end: u32, type_cell: u32) -> u32 {
    let bytes = unsafe { core::slice::from_raw_parts(at as usize as *const u8, end.saturating_sub(at) as usize) };
    let Some(of) = (unsafe { type_in(type_cell) }) else { return 0 };
    let taken = take_value(&of, &mut Reader::new(bytes), Lay::Wide).filter(|flat| Collection::read(&of, &mut Reader::new(flat)).is_some());
    taken.map_or(0, |flat| at + flat.len() as u32)
}
