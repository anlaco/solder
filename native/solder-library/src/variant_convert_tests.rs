//! Variant To Data's rules on the flat forms, apart from the nodes; the whole grid measured in LabVIEW is
//! test/core/variant-conversions.test.mjs.

use super::*;
use alloc::boxed::Box;
use alloc::vec;

const DBL: Type = Type::Number(Number::Dbl);
const I32: Type = Type::Number(Number::I32);
const U8: Type = Type::Number(Number::U8);

/// The data, as `to`, of a variant of `data` of type `from`.
fn converted(from: &Type, data: &[u8], to: &Type) -> Converted<Vec<u8>> {
    let mut type_bytes = Vec::new();
    crate::variant_type::push_type(from, &mut type_bytes);
    assert_eq!(parse(&type_bytes).as_ref(), Some(from), "a type is read back as written");
    data_as(&Variant { type_bytes: &type_bytes, data, attributes: vec![] }, to)
}

fn dbl(value: f64) -> Vec<u8> {
    value.to_le_bytes().to_vec()
}

fn i32s(values: &[i32]) -> Vec<u8> {
    values.iter().flat_map(|value| value.to_le_bytes()).collect()
}

#[test]
fn a_float_rounds_to_even_and_saturates_and_an_integer_wraps() {
    for (value, expected) in [(2.5, 2), (3.5, 4), (-2.5, -2), (1e20, i32::MAX), (f64::NAN, i32::MAX), (f64::NEG_INFINITY, i32::MIN)] {
        assert_eq!(converted(&DBL, &dbl(value), &I32), Ok(i32s(&[expected])), "{value}");
    }
    assert_eq!(converted(&I32, &i32s(&[300]), &U8), Ok(i32s(&[44])));
    assert_eq!(converted(&I32, &i32s(&[-5]), &U8), Ok(i32s(&[251])));
}

#[test]
fn an_array_is_converted_element_by_element_even_when_it_is_empty() {
    let of = |element| Type::Array(1, Box::new(element));
    let data = [i32s(&[2]), dbl(1.5), dbl(300.0)].concat();
    assert_eq!(converted(&of(DBL), &data, &of(U8)), Ok([i32s(&[2]), vec![2, 255]].concat()));
    assert_eq!(converted(&of(DBL), &i32s(&[0]), &of(I32)), Ok(i32s(&[0])));
    assert_eq!(converted(&of(Type::Text), &i32s(&[0]), &of(DBL)), Err(Mismatch));
    assert_eq!(converted(&of(DBL), &data, &Type::Array(2, Box::new(DBL))), Err(Mismatch));
}

#[test]
fn a_cluster_is_matched_by_place_and_becomes_an_array_when_its_elements_are_alike() {
    let mixed = Type::Cluster(vec![(b"a", DBL), (b"b", I32), (b"c", U8)]);
    let data = [dbl(2.5), i32s(&[-1, 200])].concat();
    assert_eq!(converted(&mixed, &data, &Type::Array(1, Box::new(U8))), Ok([i32s(&[3]), vec![2, 255, 200]].concat()));
    let renamed = Type::Cluster(vec![(b"x", I32), (b"y", I32), (b"z", I32)]);
    assert_eq!(converted(&mixed, &data, &renamed), Ok(i32s(&[2, -1, 200])));
    assert_eq!(converted(&mixed, &data, &Type::Cluster(vec![(b"a", DBL)])), Err(Mismatch));
}

#[test]
fn bytes_cut_short_are_a_mismatch_and_not_a_read_past_them() {
    assert_eq!(converted(&DBL, &[1, 2, 3], &DBL), Err(Mismatch));
    assert_eq!(converted(&Type::Text, &i32s(&[1000]), &Type::Text), Err(Mismatch));
    assert_eq!(parse(&[0x22, 255, 255, 255, 255]), None);
}
