//! Programming ▸ String ▸ Flatten/Unflatten String as the compiled code calls them (core/compiler/nodes/flatten.ts, DT-157). A value goes in and out in its flat form, with the
//! bytes of its type beside it: both are the cells of strings.

use alloc::vec::Vec;

use crate::error_out::{has_error, pass_on, pass_warning, source_of, write};
use crate::flattened::order::order;
use crate::flattened::{binary, json_read, json_write, type_descriptor, xml_read, xml_write};
use crate::memory::{array_elements, block_bytes, new_array, string_array_cells, windows_rules, write_block};
use crate::paths::Rules;
use crate::variant_convert::{default_of, Lay};
use crate::variant_type::{label_of, parse, push_type, Reader, Type};
use crate::variant_value::Variant;

/// The error clusters of a call and the OVI it is in.
#[derive(Clone, Copy)]
struct Errors {
    incoming: u32,
    outgoing: u32,
    chain: i32,
}

impl Errors {
    /// Runs `work` unless an error came in, and says in error out what became of it: the result, or none when there is nothing to give.
    unsafe fn of<T>(self, function: &[u8], work: impl FnOnce() -> Result<T, i32>) -> Option<T> {
        unsafe {
            if has_error(self.incoming) {
                pass_on(self.outgoing, self.incoming);
                return None;
            }
            match work() {
                Ok(result) => {
                    pass_warning(self.outgoing, self.incoming);
                    Some(result)
                }
                Err(code) => {
                    write(self.outgoing, true, code, &source_of(function, None, self.chain));
                    None
                }
            }
        }
    }
}

fn rules() -> Rules {
    if windows_rules() { Rules::Windows } else { Rules::Posix }
}

/// The type whose bytes the compiler wrote in the string of `cell`.
unsafe fn type_of<'a>(cell: u32) -> Type<'a> {
    parse(unsafe { block_bytes(cell) }).unwrap_or(Type::Boolean)
}

/// Flatten To String.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn flatten_to_string(out: u32, type_cell: u32, flat: u32, with_size: i32, order: i32, incoming: u32, outgoing: u32, chain: i32) {
    let bytes = unsafe {
        Errors { incoming, outgoing, chain }.of(b"Flatten To String", || {
            let mut bytes = Vec::new();
            binary::flatten(&type_of(type_cell), &mut Reader::new(block_bytes(flat)), Lay::Wide, binary::Order::from_item(order), with_size != 0, &mut bytes);
            Ok(bytes)
        })
    };
    unsafe { write_block(out, &bytes.unwrap_or_default()) };
}

/// Unflatten From String: the value's flat form into `out` and what is left of the data into `rest`.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn unflatten_from_string(out: u32, rest: u32, type_cell: u32, data: u32, with_size: i32, order: i32, incoming: u32, outgoing: u32, chain: i32) {
    let (wanted, mut flat, mut left) = (unsafe { type_of(type_cell) }, Vec::new(), &[][..]);
    unsafe {
        let errors = Errors { incoming, outgoing, chain };
        errors.of(b"Unflatten From String", || {
            let mut reader = Reader::new(block_bytes(data));
            binary::unflatten(&wanted, &mut reader, Lay::Wide, binary::Order::from_item(order), with_size != 0, &mut flat)?;
            left = reader.rest();
            Ok(())
        });
        write_block(rest, left);
        write_block(out, if flat.is_empty() { default_of(&wanted) } else { flat }.as_slice());
    }
}

unsafe fn write_descriptor(out: u32, descriptor: &[u16]) {
    unsafe {
        let start = new_array(out, &[descriptor.len()], size_of::<u16>() as u32, false);
        core::ptr::copy_nonoverlapping(descriptor.as_ptr(), start as *mut u16, descriptor.len());
    }
}

/// The type string of the type whose bytes are in `type_cell`, an array of I16.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn type_string(out: u32, type_cell: u32) {
    unsafe { write_descriptor(out, &type_descriptor::describe(&type_of(type_cell), label_of(block_bytes(type_cell)))) };
}

/// Variant To Flattened String.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn variant_to_flattened(type_out: u32, data_out: u32, variant: u32) {
    let variant = unsafe { &*(variant as usize as *const Variant) };
    let (mut descriptor, mut bytes) = (Vec::new(), Vec::new());
    if let Some(of) = parse(variant.type_bytes()) {
        descriptor = type_descriptor::describe(&of, label_of(variant.type_bytes()));
        binary::flatten(&of, &mut Reader::new(variant.data()), Lay::Wide, binary::Order::BigEndian, true, &mut bytes);
    }
    unsafe {
        write_descriptor(type_out, &descriptor);
        write_block(data_out, &bytes);
    }
}

/// Flattened String To Variant.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn flattened_to_variant(out: u32, type_array: u32, data: u32, incoming: u32, outgoing: u32, chain: i32) {
    const NO_TYPE: i32 = 1;
    let variant = unsafe {
        Errors { incoming, outgoing, chain }.of(b"Flattened String To Variant", || {
            let (start, sizes) = array_elements(type_array, 1);
            let descriptor: Vec<u8> = (0..sizes[0]).flat_map(|word| (*((start as *const u16).add(word))).to_be_bytes()).collect();
            if descriptor.is_empty() {
                return Err(NO_TYPE);
            }
            let of = type_descriptor::read(&descriptor).ok_or(binary::BAD_SIZE)?;
            let (mut type_bytes, mut flat) = (Vec::new(), Vec::new());
            push_type(&of, &mut type_bytes);
            binary::unflatten(&of, &mut Reader::new(block_bytes(data)), Lay::Wide, binary::Order::BigEndian, true, &mut flat)?;
            Ok(Variant::new(&type_bytes, &flat))
        })
    };
    // The one the cell held goes last.
    drop(core::mem::replace(unsafe { &mut *(out as usize as *mut Variant) }, variant.unwrap_or_default()));
}

/// Flatten To JSON.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn flatten_to_json(out: u32, type_cell: u32, flat: u32, extensions: i32, incoming: u32, outgoing: u32, chain: i32) {
    let text = unsafe {
        Errors { incoming, outgoing, chain }.of(b"Flatten To JSON", || {
            let mut text = Vec::new();
            json_write::write(&type_of(type_cell), &mut Reader::new(block_bytes(flat)), Lay::Wide, extensions != 0, &mut text)?;
            Ok(text)
        })
    };
    unsafe { write_block(out, &text.unwrap_or_default()) };
}

/// Unflatten From JSON's flags, as the compiler joins its Boolean terminals.
const NULL_IS_DEFAULT: i32 = 1;
const EXTENSIONS: i32 = 2;
const STRICT: i32 = 4;

/// Unflatten From JSON: `defaults` is the flat form of what is wired to type and defaults.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn unflatten_from_json(out: u32, type_cell: u32, defaults: u32, json: u32, path: u32, flags: i32, incoming: u32, outgoing: u32, chain: i32) {
    let defaults = unsafe { block_bytes(defaults) };
    let mut flat = defaults.to_vec();
    unsafe {
        Errors { incoming, outgoing, chain }.of(b"Unflatten From JSON", || {
            let names: Vec<&[u8]> = string_array_cells(path).map(|cell| block_bytes(cell)).collect();
            let options = json_read::Options { null_is_default: flags & NULL_IS_DEFAULT != 0, extensions: flags & EXTENSIONS != 0, strict: flags & STRICT != 0 };
            let (value, read) = json_read::read(block_bytes(json), &type_of(type_cell), defaults, &names, options);
            flat = value;
            read
        });
        write_block(out, &flat);
    }
}

/// Two values compared whole, from their types and flat forms: -1, 0, 1, or 2 when a NaN decides.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn compare_values(type_one: u32, one: u32, type_other: u32, other: u32) -> i32 {
    const DECIDED_BY_NAN: i32 = 2;
    unsafe { order(&type_of(type_one), &mut Reader::new(block_bytes(one)), &type_of(type_other), &mut Reader::new(block_bytes(other)), Lay::Wide) }.map_or(DECIDED_BY_NAN, |order| order as i32)
}

/// Flatten To XML.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn flatten_to_xml(out: u32, type_cell: u32, flat: u32) {
    let mut text = Vec::new();
    unsafe {
        xml_write::write(&type_of(type_cell), label_of(block_bytes(type_cell)), Some(&mut Reader::new(block_bytes(flat))), Lay::Wide, rules(), &mut text);
        write_block(out, &text);
    }
}

/// Unflatten From XML.
#[unsafe(no_mangle)]
pub unsafe extern "C" fn unflatten_from_xml(out: u32, type_cell: u32, xml: u32, incoming: u32, outgoing: u32, chain: i32) {
    unsafe {
        let wanted = type_of(type_cell);
        let flat = Errors { incoming, outgoing, chain }.of(b"Unflatten From XML", || xml_read::read(block_bytes(xml), &wanted, rules()));
        write_block(out, &flat.unwrap_or_else(|| default_of(&wanted)));
    }
}
