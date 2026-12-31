//! The order LabVIEW gives, as measured (labview-captures/reports/2026-12-31-collections.md).

use super::*;
use crate::variant_type::{push_count, push_text};

const DBL: Type = Type::Number(Number::Dbl);
const I32: Type = Type::Number(Number::I32);

/// The values are of type `of` and already in LabVIEW's order, each before the next.
fn assert_in_order(of: &Type, values: &[Vec<u8>]) {
    let orders: Vec<_> = values.iter().map(|flat| order_of(of, flat).expect("a value of its type")).collect();
    for (place, pair) in orders.windows(2).enumerate() {
        assert!(pair[0] < pair[1], "{of:?}: {place} is not before the next: {pair:?}");
    }
}

fn text(text: &[u8]) -> Vec<u8> {
    let mut flat = Vec::new();
    push_text(text, &mut flat);
    flat
}

fn numbers(sizes: &[usize], elements: &[i32]) -> Vec<u8> {
    let mut flat = Vec::new();
    sizes.iter().for_each(|&size| push_count(size, &mut flat));
    elements.iter().for_each(|element| flat.extend_from_slice(&element.to_le_bytes()));
    flat
}

/// The byte form of a variant with no attributes (variant_codec.rs).
fn variant(type_bytes: &[u8], data: &[u8]) -> Vec<u8> {
    text(&crate::variant_codec::write(&crate::variant_value::Variant::new(type_bytes, data)).unwrap())
}

fn path(kind: u8, components: &[&str]) -> Vec<u8> {
    let mut block = Vec::from([kind]);
    components.iter().for_each(|component| push_text(component.as_bytes(), &mut block));
    text(&block)
}

#[test]
fn numbers_go_by_value_and_nan_last() {
    let floats = [f64::NEG_INFINITY, -1e300, -1.0, -f64::MIN_POSITIVE, 0.0, 5e-324, 1.0, 2.5, f64::INFINITY, f64::NAN];
    assert_in_order(&DBL, &floats.map(|value| value.to_le_bytes().to_vec()));
    assert_in_order(&Type::Number(Number::Sgl), &[-1f32, 0.0, 1.0, f32::INFINITY, f32::NAN].map(|value| value.to_le_bytes().to_vec()));
    assert_in_order(&I32, &[i32::MIN, -1, 0, 1, i32::MAX].map(|value| value.to_le_bytes().to_vec()));
    assert_in_order(&Type::Number(Number::U64), &[0, 1, 1 << 63, u64::MAX].map(|value| value.to_le_bytes().to_vec()));
    // An I8 on its own lies as an I32.
    assert_in_order(&Type::Number(Number::I8), &[-128i32, -1, 0, 127].map(|value| value.to_le_bytes().to_vec()));
}

#[test]
fn the_two_zeros_are_one_and_every_nan_too() {
    let order = |value: f64| order_of(&DBL, &value.to_le_bytes());
    assert_eq!(order(0.0), order(-0.0));
    assert_eq!(order(f64::NAN), order(-f64::NAN));
}

#[test]
fn texts_go_by_their_bytes_alone_or_with_more_behind() {
    let texts: [&[u8]; 8] = [b"", b"\0", b"\0\x01", b"\x01", b"B", b"a", b"a\0", b"ab"];
    assert_in_order(&Type::Text, &texts.map(text));
    let with_number = Type::Cluster(Vec::from([(&b""[..], Type::Text), (&b""[..], I32)]));
    let clusters: Vec<_> = texts.iter().flat_map(|name| [-1i32, 7].map(|number| [text(name), number.to_le_bytes().to_vec()].concat())).collect();
    assert_in_order(&with_number, &clusters);
}

#[test]
fn an_array_goes_element_by_element_and_a_2d_one_by_rows() {
    let list = Type::Array(1, I32.into());
    assert_in_order(&list, &[numbers(&[0], &[]), numbers(&[1], &[1]), numbers(&[2], &[1, 5]), numbers(&[3], &[1, 5, 5]), numbers(&[1], &[2]), numbers(&[2], &[2, 1])]);
    // The ten pairs measured of these five.
    let table = Type::Array(2, I32.into());
    assert_in_order(&table, &[numbers(&[3, 1], &[1, 2, 3]), numbers(&[2, 1], &[1, 9]), numbers(&[2, 2], &[1, 2, 3, 4]), numbers(&[1, 3], &[1, 2, 0]), numbers(&[2, 2], &[1, 9, 2, 0])]);
    assert_ne!(order_of(&table, &numbers(&[2, 0], &[])), order_of(&table, &numbers(&[3, 0], &[])));
}

#[test]
fn paths_go_empty_absolute_and_relative_by_component() {
    let paths = [text(b""), path(0, &["A"]), path(0, &["B"]), path(0, &["a"]), path(0, &["a", "z"]), path(0, &["abc"]), path(0, &["b"]), path(1, &["b"])];
    assert_in_order(&Type::Path, &paths);
}

#[test]
fn sets_and_maps_go_as_the_lists_of_what_they_hold() {
    let set = Type::Set(I32.into());
    assert_in_order(&set, &[numbers(&[3], &[0, 5, 6]), numbers(&[1], &[1]), numbers(&[2], &[1, 2])]);
    let map = Type::Map(I32.into(), I32.into());
    assert_in_order(&map, &[numbers(&[1], &[1, 1]), numbers(&[1], &[1, 2])]);
}

#[test]
fn variants_go_by_the_code_of_their_type_and_then_by_value() {
    const ARRAY_OF: [u8; 5] = [0x21, 1, 0, 0, 0];
    let array_of = |element: u8| [&ARRAY_OF[..], &[element]].concat();
    let cluster = [&[0x22, 2, 0, 0, 0][..], &text(b"")[..], &[3], &text(b"")[..], &[3]].concat();
    let wide = |value: i32| value.to_le_bytes().to_vec();
    let variants = [
        variant(&[1], &wide(1)), variant(&[1], &wide(7)), variant(&[2], &wide(0)), variant(&[3], &wide(1)), variant(&[3], &wide(2)), variant(&[5], &wide(1)), variant(&[5], &wide(3)),
        variant(&[10], &1.5f64.to_le_bytes()), variant(&[0x10], &wide(1)), variant(&[0x11], &text(b"")), variant(&[0x11], &text(b"a")),
        variant(&array_of(3), &numbers(&[2], &[1, 1])), variant(&array_of(3), &numbers(&[1], &[2])), variant(&array_of(10), &[&wide(1)[..], &1f64.to_le_bytes()].concat()),
        variant(&array_of(0x11), &[wide(1), text(b"a")].concat()), variant(&cluster, &numbers(&[], &[1, 2])),
    ];
    assert_in_order(&Type::Variant, &variants);
}

#[test]
fn variants_inside_one_another_end_the_stack_before_it_ends() {
    let deep = |value: i32| (0..100_000).fold(Variant::new(&[3], &value.to_le_bytes()), |inner, _| {
        let mut outer = Variant::new(&[3], &[0; 4]);
        outer.set_attribute(b"in", inner);
        outer
    });
    use crate::variant_value::Variant;
    let orders = [1, 1, 2].map(|value| order_of(&Type::Variant, &text(&crate::variant_codec::write(&deep(value)).unwrap())).unwrap());
    assert_eq!(orders[0], orders[1]);
    assert_ne!(orders[0], orders[2]);
}

#[test]
fn bytes_cut_short_have_no_order() {
    let of = Type::Cluster(Vec::from([(&b""[..], Type::Text), (&b""[..], Type::Array(2, DBL.into())), (&b""[..], Type::Set(I32.into()))]));
    let whole = [text(b"abc"), numbers(&[1, 2], &[0, 0, 0, 0]), numbers(&[1], &[7])].concat();
    assert!(order_of(&of, &whole).is_some());
    for end in 0..whole.len() {
        assert!(order_of(&of, &whole[..end]).is_none(), "cut at {end}");
    }
}
