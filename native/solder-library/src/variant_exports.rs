//! The variant functions (DT-147) as the compiled node calls them (core/compiler/nodes/variants.ts). A variant, a type and
//! a flat value are each the cell of a string's block.

use alloc::vec::Vec;

use crate::error_out::{has_error, pass_on, pass_warning, source_of, write};
use crate::memory::{block_bytes, write_block, write_string_array};
use crate::variant_block::Variant;
use crate::variant_convert::{data_as, default_of};
use crate::variant_type::{parse, push_text, Type};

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

/// To Variant: the variant of the flat value `data`, whose type's bytes are `type_cell`'s.
#[unsafe(no_mangle)]
pub extern "C" fn variant_make(type_cell: u32, data: u32, out: u32) {
    let block = unsafe { Variant { type_bytes: block_bytes(type_cell), data: block_bytes(data), attributes: Vec::new() } }.block();
    unsafe { write_block(out, &block) };
}

/// Variant To Data: the flat form of what `variant` holds as the type of `type_cell` into `out`, the type's default with
/// an error.
#[unsafe(no_mangle)]
pub extern "C" fn variant_to_data(variant: u32, type_cell: u32, out: u32, error_in: u32, error_out: u32, chain: i32) {
    let wanted = parse(unsafe { block_bytes(type_cell) }).unwrap_or(Type::Variant);
    if unsafe { has_error(error_in) } {
        unsafe {
            write_block(out, &default_of(&wanted));
            return pass_on(error_out, error_in);
        }
    }
    let variant = Variant::read(unsafe { block_bytes(variant) });
    match data_as(&variant, &wanted) {
        Ok(flat) => unsafe {
            write_block(out, &flat);
            pass_warning(error_out, error_in);
        },
        Err(_) => unsafe {
            write_block(out, &default_of(&wanted));
            let code = if wanted == Type::Variant { codes::HOLDS_NOTHING } else { codes::OTHER_TYPE };
            write(error_out, true, code, &source_of(TO_DATA, None, chain));
        },
    }
}

/// Set Variant Attribute: `variant` with the attribute of the name in `name` given the variant in `value`, into `out`;
/// whether it replaced one. With an error, or no name, `variant` as it came.
#[unsafe(no_mangle)]
pub extern "C" fn variant_set_attribute(variant: u32, name: u32, value: u32, out: u32, error_in: u32, error_out: u32, chain: i32) -> i32 {
    let (held, name, value) = unsafe { (block_bytes(variant), block_bytes(name), block_bytes(value)) };
    let mut changed = Variant::read(held);
    let is_error = unsafe { has_error(error_in) };
    let replaced = !is_error && !name.is_empty() && changed.set_attribute(name, value);
    unsafe {
        write_block(out, &changed.block());
        if is_error {
            pass_on(error_out, error_in);
        } else if name.is_empty() {
            write(error_out, true, codes::NO_NAME, &source_of(SET, None, chain));
        } else {
            pass_warning(error_out, error_in);
        }
    }
    i32::from(replaced)
}

/// Delete Variant Attribute: `variant` without the attribute of the name in `name`, or without any for an empty name, into
/// `out`; whether there was one. Asked for all, any variant that holds something says there was (measured).
#[unsafe(no_mangle)]
pub extern "C" fn variant_delete_attribute(variant: u32, name: u32, out: u32, error_in: u32, error_out: u32) -> i32 {
    let (held, name) = unsafe { (block_bytes(variant), block_bytes(name)) };
    let mut changed = Variant::read(held);
    let is_error = unsafe { has_error(error_in) };
    let found = !is_error && if name.is_empty() { changed.delete_attributes() } else { changed.delete_attribute(name) };
    unsafe {
        write_block(out, &changed.block());
        if is_error { pass_on(error_out, error_in) } else { pass_warning(error_out, error_in) }
    }
    i32::from(found)
}

/// Get Variant Attribute of one name: into `out` the flat form of the attribute as the type of `type_cell`, or `fallback`,
/// the default's flat form, when there is none or it does not go into that type (error 91); whether it was found.
#[unsafe(no_mangle)]
pub extern "C" fn variant_get_attribute(variant: u32, name: u32, type_cell: u32, fallback: u32, out: u32, error_in: u32, error_out: u32, chain: i32) -> i32 {
    let held = Variant::read(unsafe { block_bytes(variant) });
    let is_error = unsafe { has_error(error_in) };
    let attribute = if is_error { None } else { held.attribute(unsafe { block_bytes(name) }) };
    let converted = attribute.map(|value| attribute_as(value, unsafe { block_bytes(type_cell) }));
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

/// The flat form of the attribute `value`, a variant's block, as the type that `type_bytes` say; as a variant, itself.
fn attribute_as(value: &[u8], type_bytes: &[u8]) -> Option<Vec<u8>> {
    let wanted = parse(type_bytes)?;
    if wanted == Type::Variant {
        let mut flat = Vec::new();
        push_text(value, &mut flat);
        return Some(flat);
    }
    data_as(&Variant::read(value), &wanted).ok()
}

/// Get Variant Attribute with no name: the names of every attribute into the array of `names`, their variants into that of `values`.
#[unsafe(no_mangle)]
pub extern "C" fn variant_attributes(variant: u32, names: u32, values: u32, error_in: u32, error_out: u32) {
    // A copy: writing the arrays frees what they held, which `variant` may come from on a later turn of a loop.
    let held = unsafe { block_bytes(variant) }.to_vec();
    let is_error = unsafe { has_error(error_in) };
    let attributes = if is_error { Vec::new() } else { Variant::read(&held).attributes };
    unsafe {
        write_string_array(names, attributes.iter().map(|(name, _)| *name));
        write_string_array(values, attributes.iter().map(|(_, value)| *value));
        if is_error { pass_on(error_out, error_in) } else { pass_warning(error_out, error_in) }
    }
}
