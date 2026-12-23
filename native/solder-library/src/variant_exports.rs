//! The variant functions (DT-147) as the compiled node calls them (core/compiler/nodes/variants.ts). A variant, a type and
//! a flat value are each the cell of a string's block.

use alloc::vec::Vec;

use crate::error_out::{has_error, pass_on, pass_warning, source_of, write};
use crate::memory::{block_bytes, write_block};
use crate::variant_block::Variant;
use crate::variant_convert::{data_as, default_of};
use crate::variant_type::{parse, Type};

/// LabVIEW's error codes of the variant functions (measured, labview-captures/reports/2026-12-22-variant-conversions.md).
mod codes {
    /// The data is of a type that does not go into the one asked for.
    pub const OTHER_TYPE: i32 = 91;
    /// A variant that holds nothing, asked for as a variant.
    pub const HOLDS_NOTHING: i32 = 1;
}

const TO_DATA: &[u8] = b"Variant To Data";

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
