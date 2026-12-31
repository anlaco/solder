//! The variant functions (DT-147) as the compiled code calls them (core/compiler/nodes/variants.ts, memory-ops.ts and
//! flat-values.ts). A variant is a cell with the address of its body, counted (variant_value.rs): a function reads the cells
//! that come in without counting, and lets go of what the cell it writes held. A type and a flat value are the cells of strings.

use alloc::vec::Vec;

use crate::error_out::{has_error, pass_on, pass_warning, source_of, write};
use crate::memory::{block_bytes, extend_block, memory_full, new_array, write_block, write_string_array};
use crate::variant_codec;
use crate::variant_convert::{data_as, data_as_variant, default_of};
use crate::variant_equal::are_equal;
use crate::variant_type::{parse, push_text, Type};
use crate::variant_value::Variant;

/// LabVIEW's error codes of the variant functions (measured, labview-captures/reports/2026-12-22-variant-conversions.md).
mod codes {
    /// The data is of a type that does not go into the one asked for.
    pub const OTHER_TYPE: i32 = 91;
    /// A variant that holds nothing, asked for as a variant.
    pub const HOLDS_NOTHING: i32 = 1;
    /// An attribute with no name (2026-12-23-variant-attributes.md).
    pub const NO_NAME: i32 = 1;
}

const TO_DATA: &[u8] = b"Variant To Data";
const SET: &[u8] = b"Set Variant Attribute";
const GET: &[u8] = b"Get Variant Attribute";

/// The variant in `cell`.
///
/// # Safety
/// `cell` is a cell of the Run's memory that holds a variant, and nobody writes it meanwhile.
pub unsafe fn variant_in<'a>(cell: u32) -> &'a Variant {
    unsafe { &*(cell as usize as *const Variant) }
}

/// Keeps `variant` in `cell`, and lets go of the one it held.
///
/// # Safety
/// `cell` is a cell of the Run's memory that holds a variant, and nobody else reads or writes it meanwhile.
pub unsafe fn keep_variant(cell: u32, variant: Variant) {
    // The old one is let go last: it may be all that kept what `variant` was read from.
    drop(core::mem::replace(unsafe { &mut *(cell as usize as *mut Variant) }, variant));
}

/// The cell `to` keeps the variant of the cell `from` too.
#[unsafe(no_mangle)]
pub extern "C" fn variant_copy(from: u32, to: u32) {
    unsafe { keep_variant(to, variant_in(from).clone()) };
}

/// The cell keeps no variant any more: an empty one.
pub fn variant_clear(cell: u32) {
    unsafe { keep_variant(cell, Variant::default()) };
}

/// Appends the variant's bytes, after their count, to the flat form in the string of `flat`, which has `written` bytes so far;
/// how many it has then.
#[unsafe(no_mangle)]
pub extern "C" fn variant_flatten(variant: u32, flat: u32, written: u32) -> u32 {
    let mut bytes = Vec::new();
    match variant_codec::write(unsafe { variant_in(variant) }) {
        Some(block) => push_text(&block, &mut bytes),
        // Too many bytes for any memory: the Run ends saying so.
        None => memory_full(),
    }
    unsafe { extend_block(flat, written, &bytes) };
    written + bytes.len() as u32
}

/// Reads into the cell `to` the variant whose bytes, after their count, are at the address `at`; the address past them. Bytes that
/// are not a variant's are one that holds nothing.
#[unsafe(no_mangle)]
pub extern "C" fn variant_unflatten(at: u32, to: u32) -> u32 {
    const COUNT_BYTES: u32 = 4;
    let count = unsafe { *(at as usize as *const u32) };
    let block = unsafe { core::slice::from_raw_parts((at + COUNT_BYTES) as usize as *const u8, count as usize) };
    unsafe { keep_variant(to, variant_codec::read(block).unwrap_or_default()) };
    at + COUNT_BYTES + count
}

/// Equal? of two variants: 1 when they are.
#[unsafe(no_mangle)]
pub extern "C" fn variant_equal(one: u32, two: u32) -> i32 {
    i32::from(unsafe { are_equal(variant_in(one), variant_in(two)) })
}

/// To Variant: the variant of the flat value `data`, whose type's bytes are `type_cell`'s.
#[unsafe(no_mangle)]
pub extern "C" fn variant_make(type_cell: u32, data: u32, out: u32) {
    unsafe { keep_variant(out, Variant::new(block_bytes(type_cell), block_bytes(data))) };
}

/// OldVal or NewVal of a case that handles controls of different types: the variant of the flat value in `data`, of the type and
/// label whose bytes are in `type_cell`, those of the control the event came from. A variant control's is the variant itself (how
/// LabVIEW gives it is not measured).
#[unsafe(no_mangle)]
pub extern "C" fn variant_of_event(type_cell: u32, data: u32, out: u32) {
    let (type_bytes, flat) = unsafe { (block_bytes(type_cell), block_bytes(data)) };
    let variant = Variant::new(type_bytes, flat);
    let is_variant = parse(type_bytes) == Some(Type::Variant);
    unsafe { keep_variant(out, if is_variant { data_as_variant(&variant).unwrap_or_default() } else { variant }) };
}

/// Variant To Data: the flat form of what `variant` holds as the type of `type_cell` into `out`, the type's default with
/// an error.
#[unsafe(no_mangle)]
pub extern "C" fn variant_to_data(variant: u32, type_cell: u32, out: u32, error_in: u32, error_out: u32, chain: i32) {
    let Some(wanted) = parse(unsafe { block_bytes(type_cell) }) else { return };
    let is_error = unsafe { has_error(error_in) };
    let flat = if is_error { None } else { data_as(unsafe { variant_in(variant) }, &wanted).ok() };
    unsafe {
        write_block(out, flat.as_deref().unwrap_or(&default_of(&wanted)));
        if is_error {
            pass_on(error_out, error_in);
        } else if flat.is_none() {
            write(error_out, true, codes::OTHER_TYPE, &source_of(TO_DATA, None, chain));
        } else {
            pass_warning(error_out, error_in);
        }
    }
}

/// Variant To Data asked for a variant: what `variant` holds into the cell `out`, one that holds nothing with an error.
#[unsafe(no_mangle)]
pub extern "C" fn variant_to_variant(variant: u32, out: u32, error_in: u32, error_out: u32, chain: i32) {
    let is_error = unsafe { has_error(error_in) };
    let inner = if is_error { None } else { data_as_variant(unsafe { variant_in(variant) }).ok() };
    let holds_nothing = inner.is_none();
    unsafe {
        keep_variant(out, inner.unwrap_or_default());
        if is_error {
            pass_on(error_out, error_in);
        } else if holds_nothing {
            write(error_out, true, codes::HOLDS_NOTHING, &source_of(TO_DATA, None, chain));
        } else {
            pass_warning(error_out, error_in);
        }
    }
}

/// Set Variant Attribute: `variant` with the attribute of the name in `name` given the variant in `value`, into `out`;
/// whether it replaced one. With an error, or no name, `variant` as it came.
#[unsafe(no_mangle)]
pub extern "C" fn variant_set_attribute(variant: u32, name: u32, value: u32, out: u32, error_in: u32, error_out: u32, chain: i32) -> i32 {
    let (mut changed, name, value) = unsafe { (variant_in(variant).clone(), block_bytes(name), variant_in(value)) };
    let is_error = unsafe { has_error(error_in) };
    let is_replaced = !is_error && !name.is_empty() && changed.set_attribute(name, value.clone());
    unsafe {
        keep_variant(out, changed);
        if is_error {
            pass_on(error_out, error_in);
        } else if name.is_empty() {
            write(error_out, true, codes::NO_NAME, &source_of(SET, None, chain));
        } else {
            pass_warning(error_out, error_in);
        }
    }
    i32::from(is_replaced)
}

/// Delete Variant Attribute: `variant` without the attribute of the name in `name`, or without any for an empty name, into
/// `out`; whether there was one. Asked for all, any variant that holds something says there was (measured).
#[unsafe(no_mangle)]
pub extern "C" fn variant_delete_attribute(variant: u32, name: u32, out: u32, error_in: u32, error_out: u32) -> i32 {
    let (mut changed, name) = unsafe { (variant_in(variant).clone(), block_bytes(name)) };
    let is_error = unsafe { has_error(error_in) };
    let is_found = !is_error && if name.is_empty() { changed.delete_attributes() } else { changed.delete_attribute(name) };
    unsafe {
        keep_variant(out, changed);
        if is_error { pass_on(error_out, error_in) } else { pass_warning(error_out, error_in) }
    }
    i32::from(is_found)
}

/// Get Variant Attribute of one name: into `out` the flat form of the attribute as the type of `type_cell`, or `fallback`,
/// the default's flat form, when there is none or it does not go into that type (error 91); whether it was found.
#[unsafe(no_mangle)]
pub extern "C" fn variant_get_attribute(variant: u32, name: u32, type_cell: u32, fallback: u32, out: u32, error_in: u32, error_out: u32, chain: i32) -> i32 {
    let is_error = unsafe { has_error(error_in) };
    let attribute = if is_error { None } else { unsafe { variant_in(variant).attribute(block_bytes(name)) } };
    let converted = attribute.map(|value| parse(unsafe { block_bytes(type_cell) }).and_then(|wanted| data_as(value, &wanted).ok()));
    unsafe {
        match &converted {
            Some(Some(flat)) => write_block(out, flat),
            _ => write_block(out, block_bytes(fallback)),
        }
        if is_error {
            pass_on(error_out, error_in);
        } else if converted == Some(None) {
            write(error_out, true, codes::OTHER_TYPE, &source_of(GET, None, chain));
        } else {
            pass_warning(error_out, error_in);
        }
    }
    i32::from(matches!(converted, Some(Some(_))))
}

/// Get Variant Attribute of one name asked for as a variant: the attribute itself into the cell `out`, or the variant of the cell
/// `fallback` when there is none; whether it was found.
#[unsafe(no_mangle)]
pub extern "C" fn variant_get_variant_attribute(variant: u32, name: u32, fallback: u32, out: u32, error_in: u32, error_out: u32) -> i32 {
    let is_error = unsafe { has_error(error_in) };
    let attribute = if is_error { None } else { unsafe { variant_in(variant).attribute(block_bytes(name)) } };
    unsafe {
        keep_variant(out, attribute.unwrap_or(variant_in(fallback)).clone());
        if is_error { pass_on(error_out, error_in) } else { pass_warning(error_out, error_in) }
    }
    i32::from(attribute.is_some())
}

/// Get Variant Attribute with no name: the names of every attribute into the array of `names`, their variants into that of `values`.
#[unsafe(no_mangle)]
pub extern "C" fn variant_attributes(variant: u32, names: u32, values: u32, error_in: u32, error_out: u32) {
    const CELL_BYTES: u32 = 4;
    const BY_REFERENCE: bool = true;
    let is_error = unsafe { has_error(error_in) };
    // Kept meanwhile: the arrays let go of what they held, which on a later turn of a loop may be all that kept `variant`.
    let held = if is_error { Variant::default() } else { unsafe { variant_in(variant) }.clone() };
    let attributes: Vec<_> = held.attributes().into_iter().flat_map(|attributes| attributes.walk()).collect();
    unsafe {
        write_string_array(names, attributes.iter().map(|attribute| &*attribute.name));
        let first = new_array(values, &[attributes.len()], CELL_BYTES, BY_REFERENCE) as u32;
        for (cell, attribute) in (first..).step_by(CELL_BYTES as usize).zip(&attributes) {
            keep_variant(cell, attribute.value.clone());
        }
        if is_error { pass_on(error_out, error_in) } else { pass_warning(error_out, error_in) }
    }
}
