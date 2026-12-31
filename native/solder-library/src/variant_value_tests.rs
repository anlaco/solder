//! The variant against a model that is plainly right: Rust's own ordered map, copied whole at every change.

use std::collections::BTreeMap;

use super::*;
use crate::counted::alive;

const I32: &[u8] = &[3];

#[derive(Clone, PartialEq, Debug)]
struct Model {
    data: Vec<u8>,
    attributes: BTreeMap<Vec<u8>, Model>,
}

fn number(value: i32) -> (Variant, Model) {
    (Variant::new(I32, &value.to_le_bytes()), Model { data: value.to_le_bytes().to_vec(), attributes: BTreeMap::new() })
}

fn assert_same(variant: &Variant, model: &Model) {
    assert_eq!(variant.data(), model.data);
    let attributes: Vec<_> = variant.attributes().into_iter().flat_map(Attributes::walk).collect();
    assert_eq!(attributes.len(), model.attributes.len());
    assert_eq!(variant.attributes().map_or(0, Attributes::len), attributes.len());
    for (attribute, (name, value)) in attributes.iter().zip(&model.attributes) {
        assert_eq!(*attribute.name, **name);
        assert_same(&attribute.value, value);
    }
}

/// Numbers that look random and are the same at every run.
struct Random(u64);

impl Random {
    fn below(&mut self, limit: usize) -> usize {
        self.0 = self.0.wrapping_mul(6364136223846793005).wrapping_add(1442695040888963407);
        (self.0 >> 33) as usize % limit
    }
    /// Names that share their first bytes, are the start of one another or hold a zero, short and long.
    fn name(&mut self) -> Vec<u8> {
        let place = self.below(400);
        match place % 4 {
            0 => place.to_string().into_bytes(),
            1 => format!("channel {place}").into_bytes(),
            2 => vec![0; 1 + place % 7],
            _ => vec![b'a'; 1 + place % 60],
        }
    }
}

/// Changes one of several variants that began as copies of one another, and the same in the models.
fn change_at_random(turns: usize, seed: u64) {
    const KEPT: usize = 6;
    let mut random = Random(seed);
    let mut kept: Vec<(Variant, Model)> = (0..KEPT).map(|_| number(7)).collect();
    for turn in 0..turns {
        let (which, other) = (random.below(KEPT), random.below(KEPT));
        let name = random.name();
        match random.below(10) {
            0 => kept[which] = kept[other].clone(),
            1 => {
                // One inside another, itself among them; not for ever, or the model has no end.
                let (value, model) = if kept[other].1.attributes.values().all(|inner| inner.attributes.is_empty()) { kept[other].clone() } else { number(turn as i32) };
                let (variant, holder) = &mut kept[which];
                assert_eq!(variant.set_attribute(&name, value), holder.attributes.insert(name, model).is_some());
            }
            2..=5 => {
                let (value, model) = number(turn as i32);
                let (variant, holder) = &mut kept[which];
                assert_eq!(variant.set_attribute(&name, value), holder.attributes.insert(name, model).is_some());
            }
            6..=8 => {
                let (variant, holder) = &mut kept[which];
                assert_eq!(variant.delete_attribute(&name), holder.attributes.remove(&name).is_some());
            }
            _ => {
                let (variant, holder) = &kept[which];
                assert_eq!(variant.attribute(&name).map(|value| value.data().to_vec()), holder.attributes.get(&name).map(|value| value.data.clone()));
                assert_eq!(*variant == kept[other].0, *holder == kept[other].1);
            }
        }
        if turn % 97 == 0 {
            kept.iter().for_each(|(variant, model)| assert_same(variant, model));
        }
    }
    kept.iter().for_each(|(variant, model)| assert_same(variant, model));
}

#[test]
fn it_answers_what_a_plain_map_answers_and_leaves_nothing_behind() {
    let before = alive::here();
    (1..=3).for_each(|seed| change_at_random(20_000, seed));
    assert_eq!(alive::here(), before);
}

#[test]
fn a_change_is_not_seen_from_the_other_branch() {
    let mut first = number(1).0;
    for place in 0..1000 {
        first.set_attribute(place.to_string().as_bytes(), number(place).0);
    }
    let untouched = first.clone();
    let mut second = first.clone();
    assert!(second.set_attribute(b"500", number(-1).0));
    assert!(first.delete_attribute(b"501"));
    assert_eq!(untouched.attribute(b"500").unwrap().data(), 500i32.to_le_bytes());
    assert_eq!(second.attribute(b"500").unwrap().data(), (-1i32).to_le_bytes());
    assert!(second.attribute(b"501").is_some() && untouched.attribute(b"501").is_some() && first.attribute(b"501").is_none());
    assert!(untouched != second && untouched != first);
}

#[test]
fn a_change_makes_few_nodes_however_many_attributes_there_are() {
    let mut variant = number(1).0;
    for place in 0..16_000 {
        variant.set_attribute(place.to_string().as_bytes(), number(place).0);
    }
    let kept = variant.clone();
    let before = alive::here();
    variant.set_attribute(b"8000", number(-1).0);
    // Its body, a node of each level (16 slots to a node, half of them full at the least when they only grow: five at most), the attribute and its value.
    assert!(alive::here() - before <= 8, "{} made", alive::here() - before);
    drop((kept, variant));
    assert_eq!(alive::here(), 0);
}

#[test]
fn a_value_that_was_replaced_is_let_go() {
    const COUNT: i32 = 1000;
    let mut variant = number(1).0;
    for place in 0..COUNT {
        variant.set_attribute(place.to_string().as_bytes(), number(place).0);
    }
    let before = alive::here();
    for place in 0..COUNT {
        variant.set_attribute(place.to_string().as_bytes(), number(-place).0);
        assert_eq!(alive::here(), before, "after replacing {place}");
    }
}

#[test]
fn all_taken_away_it_is_the_one_that_holds_nothing() {
    let mut empty = Variant::default();
    assert!(!empty.delete_attributes());
    assert!(!empty.set_attribute(b"a", number(1).0));
    assert!(empty != Variant::default());
    assert!(empty.delete_attribute(b"a"));
    assert!(empty == Variant::default());
}

/// `depth` variants, each the only attribute of the next.
fn nested(depth: usize) -> Variant {
    (0..depth).fold(number(1).0, |inner, _| {
        let mut outer = number(2).0;
        outer.set_attribute(b"inside", inner);
        outer
    })
}

#[test]
fn a_hundred_thousand_inside_one_another_need_no_more_stack() {
    const SMALL_STACK: usize = 64 * 1024;
    let work = || {
        let (one, two) = (nested(100_000), nested(100_000));
        assert!(one == two);
        let block = crate::variant_codec::write(&one).unwrap();
        assert!(crate::variant_codec::read(&block).unwrap() == one);
        drop((one, two));
        assert_eq!(alive::here(), 0);
    };
    std::thread::Builder::new().stack_size(SMALL_STACK).spawn(work).unwrap().join().unwrap();
}

#[test]
fn threads_change_and_let_go_of_one_they_share() {
    const THREADS: i32 = 8;
    let mut shared = number(1).0;
    for place in 0..300 {
        shared.set_attribute(place.to_string().as_bytes(), number(place).0);
    }
    let work = |thread: i32, mut mine: Variant| {
        for turn in 0..3000 {
            let name = (turn % 300).to_string();
            let mut branch = mine.clone();
            branch.set_attribute(name.as_bytes(), number(thread).0);
            assert_eq!(branch.attribute(name.as_bytes()).unwrap().data(), thread.to_le_bytes());
            assert_eq!(mine.attribute(name.as_bytes()).unwrap().data(), (turn % 300i32).to_le_bytes());
            if turn % 300 == 299 {
                mine = mine.clone();
            }
        }
        drop(mine);
        alive::here()
    };
    let threads: Vec<_> = (0..THREADS).map(|thread| { let mine = shared.clone(); std::thread::spawn(move || work(thread, mine)) }).collect();
    // Dropped while they work: the last to let it go may be any of them.
    drop(shared);
    let left: i64 = threads.into_iter().map(|thread| thread.join().unwrap()).sum();
    assert_eq!(alive::here() + left, 0);
}
