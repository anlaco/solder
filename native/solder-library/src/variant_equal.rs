//! Equal? of two variants, by LabVIEW's rules as measured (labview-captures/reports/2026-12-23-variant-attributes-survival-and-equal.md §3):
//! the same type, the same data and the same attributes, names and values, whatever the order these were set in. The names of a
//! cluster's elements do not count and an enum's items do. NaN equals NaN and -0 equals 0, though not so for plain numbers.
//! Two paths are equal here when their components are (how LabVIEW compares two that differ in case is not measured).

use alloc::vec::Vec;

use crate::variant_codec;
use crate::variant_type::{parse, Number, Reader, Type};
use crate::variant_value::Variant;

/// Pairs of variants still to compare. A list, not calls inside calls: variants go inside one another without a limit.
type Waiting = Vec<(Variant, Variant)>;

/// Are the two variants equal?
pub fn are_equal(one: &Variant, two: &Variant) -> bool {
    let mut waiting = Vec::from([(one.clone(), two.clone())]);
    while let Some((one, two)) = waiting.pop() {
        if one.is(&two) {
            continue;
        }
        if !is_data_equal(&one, &two, &mut waiting) || !push_attributes(&one, &two, &mut waiting) {
            return false;
        }
    }
    true
}

/// Leaves the values of the attributes to be compared; false when the two have not the same names.
fn push_attributes(one: &Variant, two: &Variant, waiting: &mut Waiting) -> bool {
    let (Some(ours), Some(theirs)) = (one.attributes(), two.attributes()) else {
        // A variant with no body holds nothing and has none.
        return [one, two].iter().all(|variant| variant.attributes().is_none_or(|attributes| attributes.is_empty()));
    };
    if ours.len() != theirs.len() {
        return false;
    }
    if ours.is(theirs) {
        return true;
    }
    ours.walk().zip(theirs.walk()).all(|(our, their)| {
        if !our.value.is(&their.value) {
            waiting.push((our.value.clone(), their.value.clone()));
        }
        our.name == their.name
    })
}

fn is_data_equal(one: &Variant, two: &Variant, waiting: &mut Waiting) -> bool {
    // The same bytes are the same value: a NaN too.
    if one.type_bytes() == two.type_bytes() && one.data() == two.data() {
        return true;
    }
    match (parse(one.type_bytes()), parse(two.type_bytes())) {
        (None, None) => true,
        (Some(ours), Some(theirs)) => {
            is_type_equal(&ours, &theirs) && is_value_equal(&ours, &mut Reader::new(one.data()), &mut Reader::new(two.data()), false, waiting).unwrap_or(false)
        }
        _ => false,
    }
}

pub fn is_type_equal(one: &Type, two: &Type) -> bool {
    match (one, two) {
        (Type::Array(dimensions, element), Type::Array(other_dimensions, other_element)) => dimensions == other_dimensions && is_type_equal(element, other_element),
        (Type::Cluster(fields), Type::Cluster(other_fields)) => fields.len() == other_fields.len() && fields.iter().zip(other_fields).all(|((_, field), (_, other))| is_type_equal(field, other)),
        (Type::Set(element), Type::Set(other)) => is_type_equal(element, other),
        (Type::Map(key, value), Type::Map(other_key, other_value)) => is_type_equal(key, other_key) && is_type_equal(value, other_value),
        (one, two) => one == two,
    }
}

/// Compares the next value of type `of` in each reader, packed as in an array or as wide as on its own; `None` for bytes cut short.
fn is_value_equal(of: &Type, one: &mut Reader, two: &mut Reader, is_packed: bool, waiting: &mut Waiting) -> Option<bool> {
    let width = |number: Number| if is_packed { number.packed_bytes() } else { number.wide_bytes() };
    Some(match of {
        Type::Number(Number::Dbl) => is_float_equal(f64::from_le_bytes(one.take(8)?.try_into().ok()?), f64::from_le_bytes(two.take(8)?.try_into().ok()?)),
        Type::Number(Number::Sgl) => is_float_equal(f32::from_le_bytes(one.take(4)?.try_into().ok()?).into(), f32::from_le_bytes(two.take(4)?.try_into().ok()?).into()),
        Type::Number(number) => one.take(width(*number))? == two.take(width(*number))?,
        Type::Enum(_) => one.take(width(Number::U16))? == two.take(width(Number::U16))?,
        Type::Boolean => {
            let bytes = if is_packed { 1 } else { 4 };
            one.take(bytes)? == two.take(bytes)?
        }
        Type::Text | Type::Path => one.text()? == two.text()?,
        Type::Variant => {
            waiting.push((variant_codec::read(one.text()?).unwrap_or_default(), variant_codec::read(two.text()?).unwrap_or_default()));
            true
        }
        Type::Array(dimensions, element) => {
            let mut count = 1;
            for _ in 0..*dimensions {
                let size = one.count()?;
                if size != two.count()? {
                    return Some(false);
                }
                count *= size;
            }
            return all_equal((0..count).map(|_| &**element), one, two, true, waiting);
        }
        Type::Cluster(fields) => return all_equal(fields.iter().map(|(_, field)| field), one, two, false, waiting),
        // Both are in the order of their keys, so equal ones go side by side.
        Type::Set(_) | Type::Map(..) => {
            let size = one.count()?;
            if size != two.count()? {
                return Some(false);
            }
            let (key, value) = match of {
                Type::Set(element) => (element, None),
                Type::Map(key, value) => (key, Some(value)),
                _ => return None,
            };
            let types = (0..size).flat_map(|_| [Some(key), value]).flatten().map(|of| &**of);
            return all_equal(types, one, two, false, waiting);
        }
        Type::Other(_, layout) => return is_value_equal(layout, one, two, is_packed, waiting),
    })
}

fn all_equal<'a>(mut types: impl Iterator<Item = &'a Type<'a>>, one: &mut Reader, two: &mut Reader, is_packed: bool, waiting: &mut Waiting) -> Option<bool> {
    types.try_fold(true, |_, of| match is_value_equal(of, one, two, is_packed, waiting) {
        Some(true) => Ok(true),
        other => Err(other),
    })
    .map_or_else(|stopped| stopped, Some)
}

fn is_float_equal(one: f64, two: f64) -> bool {
    one == two || (one.is_nan() && two.is_nan())
}

#[cfg(test)]
mod tests {
    use super::*;

    /// `depth` variants, each the only attribute of the next, around the number `value`.
    fn nested(depth: usize, value: i32) -> Variant {
        const I32: &[u8] = &[3];
        (0..depth).fold(Variant::new(I32, &value.to_le_bytes()), |inner, _| {
            let mut outer = Variant::new(I32, &[0; 4]);
            outer.set_attribute(b"inside", inner);
            outer
        })
    }

    #[test]
    fn a_hundred_thousand_inside_one_another_are_compared_once_each() {
        const SMALL_STACK: usize = 64 * 1024;
        let work = || {
            assert!(are_equal(&nested(100_000, 1), &nested(100_000, 1)));
            assert!(!are_equal(&nested(100_000, 1), &nested(100_000, 2)));
        };
        std::thread::Builder::new().stack_size(SMALL_STACK).spawn(work).unwrap().join().unwrap();
    }
}
