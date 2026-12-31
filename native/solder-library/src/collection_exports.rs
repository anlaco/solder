//! A map or a set in a cell of the Run's memory (DT-179): the address of its tree, counted, as a variant's body is
//! (variant_exports.rs). These are for what copies, clears and compares values of any type (array/element.rs).

use core::cmp::Ordering;

use crate::collection::Collection;
use crate::variant_type::Type;

/// The collection in `cell`.
///
/// # Safety
/// `cell` is a cell of the Run's memory that holds a collection, and nobody writes it meanwhile.
unsafe fn collection_in<'a>(cell: u32) -> &'a Collection {
    unsafe { &*(cell as usize as *const Collection) }
}

/// Keeps `collection` in `cell`, and lets go of the one it held.
///
/// # Safety
/// `cell` is a cell of the Run's memory that holds a collection, and nobody else reads or writes it meanwhile.
unsafe fn keep(cell: u32, collection: Collection) {
    // The old one is let go last: it may be all that kept what `collection` was read from.
    drop(core::mem::replace(unsafe { &mut *(cell as usize as *mut Collection) }, collection));
}

/// The cell `to` keeps the collection of the cell `from` too.
#[unsafe(no_mangle)]
pub extern "C" fn collection_copy(from: u32, to: u32) {
    unsafe { keep(to, collection_in(from).clone()) };
}

/// The cell keeps no collection any more: an empty one.
pub fn collection_clear(cell: u32) {
    unsafe { keep(cell, Collection::default()) };
}

/// The order of the collections of type `of` in two cells.
pub fn collection_order(one: u32, two: u32, of: &Type) -> Ordering {
    unsafe { collection_in(one).compare(collection_in(two), of) }
}
