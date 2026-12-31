//! Programming ▸ String ▸ Flatten/Unflatten String (DT-157): a value of any type to bytes, JSON or XML and back. All of them work on the flat form of a
//! variant (core/compiler/flat-values.ts), with the bytes of the type beside it, so the compiler has one way of taking a value apart. What LabVIEW does with each
//! was measured (labview-captures/reports/2026-12-25-string-rest.md §B).

pub mod binary;
pub mod json_read;
pub mod json_tape;
pub mod json_write;
pub mod order;
pub mod type_descriptor;
pub mod xml_read;
pub mod xml_write;

use alloc::vec::Vec;

use crate::variant_convert::{push_default, read_number, Lay, Value};
use crate::variant_type::{Number, Reader, Type};

/// The next number of the flat form. It holds what its type says: the compiler wrote it.
fn number(of: Number, value: &mut Reader, lay: Lay) -> Value {
    read_number(of, value, lay).unwrap_or(Value::Integer(0))
}

fn boolean(value: &mut Reader, lay: Lay) -> bool {
    value.take(crate::variant_convert::boolean_bytes(lay)).is_some_and(|bytes| bytes[0] != 0)
}

fn text<'a>(value: &mut Reader<'a>) -> &'a [u8] {
    value.text().unwrap_or(&[])
}

fn sizes(dimensions: usize, value: &mut Reader) -> Vec<usize> {
    (0..dimensions).map(|_| value.count().unwrap_or(0)).collect()
}

/// Whether the flat value holds a NaN anywhere.
pub fn holds_nan(of: &Type, value: &mut Reader, lay: Lay) -> bool {
    match of {
        Type::Number(own) => matches!(number(*own, value, lay), Value::Float(float) if float.is_nan()),
        Type::Enum(_) => value.take(if lay == Lay::Packed { 2 } else { 4 }).is_none(),
        Type::Boolean => value.take(crate::variant_convert::boolean_bytes(lay)).is_none(),
        Type::Text | Type::Path | Type::Variant => value.text().is_none(),
        Type::Array(dimensions, element) => {
            let count: usize = sizes(*dimensions, value).iter().product();
            (0..count).any(|_| holds_nan(element, value, Lay::Packed))
        }
        Type::Cluster(fields) => fields.iter().any(|(_, field)| holds_nan(field, value, Lay::Wide)),
        Type::Set(_) | Type::Map(..) => crate::value_order::take_value(of, value, lay).is_none(),
        Type::Other(_, layout) => holds_nan(layout, value, lay),
    }
}

/// The flat form of a type's default as an element of an array, where a cluster is not packed.
fn default_element(of: &Type) -> Vec<u8> {
    let mut flat = Vec::new();
    push_default(of, Lay::Packed, &mut flat);
    flat
}
