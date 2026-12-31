//! The collection against a model that is plainly right, Rust's own ordered map copied whole at every change, and LabVIEW's answers as
//! measured (labview-captures/reports/2026-12-31-collections.md).

use std::collections::BTreeMap;

use super::*;
use crate::counted::alive;
use crate::variant_type::Number;

const I32: Type = Type::Number(Number::I32);
const DBL: Type = Type::Number(Number::Dbl);

fn int_key(key: i32) -> Key {
    Key::new(&I32, &key.to_le_bytes()).unwrap()
}
fn float_key(key: f64) -> Key {
    Key::new(&DBL, &key.to_le_bytes()).unwrap()
}
fn text_key(key: &[u8]) -> Key {
    let mut flat = Vec::new();
    push_text(key, &mut flat);
    Key::new(&Type::Text, &flat).unwrap()
}
fn held(value: i32) -> Held {
    Held::Flat(value.to_le_bytes().into())
}
fn held_float(value: f64) -> Held {
    Held::Flat(value.to_le_bytes().into())
}
fn flat_of(collection: &Collection) -> Vec<u8> {
    let mut flat = Vec::new();
    collection.write(&mut flat).unwrap();
    flat
}
fn floats_of(collection: &Collection) -> Vec<u64> {
    flat_of(collection)[4..].chunks(8).map(|bytes| u64::from_le_bytes(bytes.try_into().unwrap())).collect()
}

/// Changes one of several maps that began as copies of one another, and the same in the models.
fn change_at_random(turns: usize, seed: u64) {
    const KEPT: usize = 5;
    let of = Type::Map(I32.into(), I32.into());
    let mut state = seed;
    let mut below = |limit: usize| {
        state = state.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        (state >> 33) as usize % limit
    };
    let mut kept: Vec<(Collection, BTreeMap<i32, i32>)> = (0..KEPT).map(|_| Default::default()).collect();
    for turn in 0..turns {
        let (which, other, key) = (below(KEPT), below(KEPT), below(900) as i32 - 450);
        // Whole stretches of growing and of shrinking, so that nodes are split and joined.
        let is_growing = turn / 3000 % 2 == 0;
        if below(40) == 0 {
            kept[which] = kept[other].clone();
        }
        let (map, model) = &mut kept[which];
        if below(4) == 0 || is_growing {
            let value = below(3) as i32;
            let old = model.insert(key, value);
            assert_eq!(map.insert(int_key(key), held(value), Some(&I32)), Inserted { was_there: old.is_some(), is_unchanged: old == Some(value) });
        } else {
            let mut removed = Vec::new();
            let old = map.remove(int_key(key).order()).map(|held| held.write(&mut removed)).map(|_| i32::from_le_bytes(removed[..].try_into().unwrap()));
            assert_eq!(old, model.remove(&key));
        }
        if turn % 97 == 0 {
            let expected: Vec<u8> = [(model.len() as i32).to_le_bytes()].into_iter().chain(model.iter().flat_map(|(key, value)| [key.to_le_bytes(), value.to_le_bytes()])).flatten().collect();
            assert_eq!(flat_of(map), expected);
            assert_eq!(map.len(), model.len());
            for (is_last, wanted) in [(false, model.keys().next()), (true, model.keys().next_back())] {
                assert_eq!(map.end(is_last).map(|key| key.flat().to_vec()), wanted.map(|key| key.to_le_bytes().to_vec()));
            }
            let again = Collection::read(&of, &mut Reader::new(&expected)).unwrap();
            assert!(again.compare(map, &of).is_eq());
            let (rival, rival_model) = &kept[other];
            assert_eq!(kept[which].0.compare(rival, &of), kept[which].1.cmp(rival_model));
        }
    }
}

#[test]
fn a_map_is_what_an_ordered_map_says_and_none_is_left_over() {
    let before = alive::here();
    (1..=6).for_each(|seed| change_at_random(12_000, seed));
    assert_eq!(alive::here(), before);
}

#[test]
fn a_key_that_is_there_keeps_its_zero_and_an_equal_value_changes_nothing() {
    const NEGATIVE_ZERO: u64 = 1 << 63;
    let mut map = Collection::default();
    map.insert(float_key(-0.0), held_float(1.0), Some(&DBL));
    assert_eq!(map.insert(float_key(0.0), held_float(2.0), Some(&DBL)), Inserted { was_there: true, is_unchanged: false });
    assert_eq!(floats_of(&map), [NEGATIVE_ZERO, 2f64.to_bits()]);
    map.insert(float_key(f64::NAN), held_float(-0.0), Some(&DBL));
    let same = map.clone();
    assert_eq!(map.insert(float_key(f64::NAN), held_float(0.0), Some(&DBL)), Inserted { was_there: true, is_unchanged: true });
    assert!(map.is(&same));
    assert_eq!(floats_of(&map), [NEGATIVE_ZERO, 2f64.to_bits(), f64::NAN.to_bits(), NEGATIVE_ZERO]);
}

#[test]
fn what_a_wire_that_branched_kept_is_not_changed() {
    let mut map = Collection::default();
    (0..2000).for_each(|key| drop(map.insert(int_key(key), held(key), Some(&I32))));
    let (kept, flat) = (map.clone(), flat_of(&map));
    (0..2000).step_by(3).for_each(|key| drop(map.insert(int_key(key), held(-1), Some(&I32))));
    (0..2000).step_by(2).for_each(|key| drop(map.remove(int_key(key).order())));
    assert_eq!(flat_of(&kept), flat);
    assert_eq!(map.len(), 1000);
}

#[test]
fn a_set_keeps_its_first_and_ends_empty_as_it_began() {
    let mut set = Collection::default();
    assert_eq!(set.insert(text_key(b"b"), Held::Nothing, None), Inserted { was_there: false, is_unchanged: false });
    assert!(set.insert(text_key(b"b"), Held::Nothing, None).was_there);
    set.insert(text_key(b""), Held::Nothing, None);
    assert!(set.get(text_key(b"").order()).is_some() && set.get(text_key(b"a").order()).is_none());
    assert!(set.remove(text_key(b"a").order()).is_none());
    [&b"b"[..], b""].iter().for_each(|key| assert!(set.remove(text_key(key).order()).is_some()));
    assert!(set.is(&Collection::default()) && set.end(true).is_none());
}

#[test]
fn a_map_of_maps_and_of_variants_crosses_as_bytes_and_none_is_left_over() {
    let before = alive::here();
    {
        let inner = Type::Map(Type::Text.into(), Type::Variant.into());
        let of = Type::Map(I32.into(), inner.clone().into());
        let mut names = Collection::default();
        let mut variant = Variant::new(&[3], &7i32.to_le_bytes());
        variant.set_attribute(b"unit", Variant::new(&[3], &9i32.to_le_bytes()));
        names.insert(text_key(b"first"), Held::Variant(variant), Some(&Type::Variant));
        let mut map = Collection::default();
        (0..100).for_each(|key| drop(map.insert(int_key(key), Held::Collection(names.clone()), Some(&inner))));
        assert!(map.insert(int_key(5), Held::Collection(names.clone()), Some(&inner)).is_unchanged);
        let flat = flat_of(&map);
        let again = Collection::read(&of, &mut Reader::new(&flat)).unwrap();
        assert!(again.compare(&map, &of).is_eq());
        assert_eq!(flat_of(&again), flat);
    }
    assert_eq!(alive::here(), before);
}

#[test]
fn bytes_out_of_order_repeated_or_cut_short_are_not_a_collection() {
    let of = Type::Map(I32.into(), Type::Text.into());
    let mut map = Collection::default();
    for key in 0..3 {
        map.insert(int_key(key), Held::Flat([4, 0, 0, 0, b'a', b'b', b'c', b'd'].into()), Some(&Type::Text));
    }
    let whole = flat_of(&map);
    const FIRST_KEY: usize = 4;
    for damaged_key in [1, 2] {
        let mut damaged = whole.clone();
        damaged[FIRST_KEY] = damaged_key;
        assert!(Collection::read(&of, &mut Reader::new(&damaged)).is_none());
    }
    for end in 0..whole.len() {
        assert!(Collection::read(&of, &mut Reader::new(&whole[..end])).is_none(), "cut at {end}");
    }
}
