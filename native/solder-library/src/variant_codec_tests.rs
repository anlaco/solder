use super::*;
use crate::counted::alive;
use flat_variant::Variant as FlatVariant;

#[path = "variant_flat_model.rs"]
mod flat_variant;

const I32: &[u8] = &[3];

fn number(value: i32) -> Variant {
    Variant::new(I32, &value.to_le_bytes())
}

fn with_attributes(count: i32) -> Variant {
    let mut variant = number(count);
    for place in 0..count {
        variant.set_attribute(format!("{place}").as_bytes(), number(place));
    }
    variant
}

#[test]
fn it_comes_back_as_it_went() {
    for count in [0, 1, 32, 33, 1000, 5000] {
        let mut variant = with_attributes(count);
        variant.set_attribute(b"itself", variant.clone());
        assert!(read(&write(&variant).unwrap()).unwrap() == variant);
    }
    assert_eq!(write(&Variant::default()), Some(Vec::new()));
    assert!(read(&[]).unwrap() == Variant::default());
}

#[test]
fn one_read_at_once_changes_as_one_made_by_steps() {
    for count in [31, 32, 33, 200, 5000] {
        let mut variant = read(&write(&with_attributes(count)).unwrap()).unwrap();
        for place in 0..count {
            assert!(variant.set_attribute(format!("{place}").as_bytes(), number(-place)));
        }
        for place in 0..count {
            assert!(variant.delete_attribute(format!("{place}").as_bytes()));
        }
        assert!(variant == number(count));
    }
}

#[test]
fn the_bytes_are_those_the_panel_reads_today() {
    let variant = with_attributes(100);
    let block = write(&variant).unwrap();
    let flat = FlatVariant::read(&block);
    assert_eq!((flat.type_bytes, flat.data, flat.attributes.len()), (variant.type_bytes(), variant.data(), 100));
    assert_eq!(flat.block(), block);
}

#[test]
fn damaged_bytes_give_nothing_or_a_variant_that_writes_them_again() {
    let mut variant = with_attributes(40);
    variant.set_attribute(b"inside", with_attributes(5));
    let whole = write(&variant).unwrap();
    let mut state = 1u32;
    let mut random = |limit: usize| {
        state = state.wrapping_mul(1664525).wrapping_add(1013904223);
        (state >> 8) as usize % limit
    };
    let before = alive::here();
    for _ in 0..50_000 {
        let mut damaged = whole.clone();
        for _ in 0..1 + random(3) {
            let place = random(damaged.len());
            damaged[place] = random(256) as u8;
        }
        damaged.truncate(if random(4) == 0 { random(whole.len()) } else { whole.len() });
        if let Some(read) = read(&damaged) {
            let again = write(&read).unwrap();
            // The one that holds nothing has a form with an empty type too, which is written as no bytes.
            assert!(again == damaged || again.len() < damaged.len());
        }
    }
    assert_eq!(alive::here(), before);
}

#[test]
fn names_out_of_order_repeated_or_empty_are_refused() {
    let block = |names: &[&[u8]]| {
        let attributes = names.iter().map(|name| (*name, &[][..])).collect();
        FlatVariant { type_bytes: I32, data: &[0; 4], attributes }.block()
    };
    assert!(read(&block(&[b"a", b"b"])).is_some());
    for refused in [&[&b"b"[..], b"a"][..], &[b"a", b"a"], &[b"", b"a"]] {
        assert!(read(&block(refused)).is_none());
    }
}

#[test]
fn one_with_no_end_as_bytes_is_not_written() {
    let mut variant = number(1);
    for _ in 0..60 {
        let mut twice = number(2);
        twice.set_attribute(b"one", variant.clone());
        twice.set_attribute(b"two", variant);
        variant = twice;
    }
    assert_eq!(write_within(&variant, 1 << 20), None);
}
