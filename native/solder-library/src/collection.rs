//! A map or a set (DT-179): one reference to a tree that nobody sees change, as a variant is (variant_value.rs). Its keys lie in
//! the order of LabVIEW's comparison (value_order.rs). A wire that branches counts one more, and a change shares with the old
//! collection all it did not touch.

use alloc::boxed::Box;
use alloc::vec::Vec;
use core::cmp::Ordering;

use crate::counted::Counted;
use crate::ordered_tree::{Entry, Slot, Tree};
use crate::value_order::{order_of, push_order, take_value};
use crate::variant_codec;
use crate::variant_convert::Lay;
use crate::variant_equal::are_equal;
use crate::variant_type::{push_count, push_text, Reader, Type};
use crate::variant_value::Variant;

/// A key of a map or an element of a set: its flat form, and the bytes that place it.
pub struct Key {
    bytes: Box<[u8]>,
    /// Where in `bytes` the flat form ends and where those that place it begin. A text's are inside its flat form, after its length.
    flat_end: u32,
    order_start: u32,
}

impl Key {
    /// The key of type `of` whose flat form is `flat`; `None` for bytes that are not one of it.
    pub fn new(of: &Type, flat: &[u8]) -> Option<Self> {
        const TEXT_START: u32 = 4;
        let flat_end = flat.len() as u32;
        if *of == Type::Text {
            return Some(Key { bytes: flat.into(), flat_end, order_start: TEXT_START });
        }
        // The order of a number takes at most twice its bytes, so most keys are written in one block.
        let mut bytes = Vec::with_capacity(3 * flat.len());
        bytes.extend_from_slice(flat);
        push_order(of, flat, &mut bytes)?;
        Some(Key { bytes: bytes.into_boxed_slice(), flat_end, order_start: flat_end })
    }

    pub fn flat(&self) -> &[u8] {
        &self.bytes[..self.flat_end as usize]
    }

    pub fn order(&self) -> &[u8] {
        &self.bytes[self.order_start as usize..]
    }
}

/// What a map keeps under a key. A variant and a collection are shared, not turned into bytes; a set keeps nothing.
#[derive(Clone)]
pub enum Held {
    Nothing,
    Flat(Box<[u8]>),
    Variant(Variant),
    Collection(Collection),
}

impl Held {
    /// The next value of type `of` in `flat`; `None` for bytes that are not one of it.
    pub fn read(of: &Type, flat: &mut Reader) -> Option<Self> {
        Some(match of {
            Type::Variant => Held::Variant(variant_codec::read(flat.text()?)?),
            Type::Set(_) | Type::Map(..) => Held::Collection(Collection::read(of, flat)?),
            _ => Held::Flat(take_value(of, flat, Lay::Wide)?.into()),
        })
    }

    /// Appends its flat form; `None` when it would be too long.
    pub fn write(&self, into: &mut Vec<u8>) -> Option<()> {
        match self {
            Held::Nothing => {}
            Held::Flat(flat) => into.extend_from_slice(flat),
            Held::Variant(variant) => push_text(&variant_codec::write(variant)?, into),
            Held::Collection(collection) => collection.write(into)?,
        }
        Some(())
    }

    /// Compares two values of type `of`.
    fn compare(&self, other: &Self, of: &Type) -> Ordering {
        match (self, other) {
            (Held::Flat(one), Held::Flat(two)) if one == two => Ordering::Equal,
            (Held::Variant(one), Held::Variant(two)) if are_equal(one, two) => Ordering::Equal,
            (Held::Collection(one), Held::Collection(two)) => one.compare(two, of),
            _ => self.order(of).cmp(&other.order(of)),
        }
    }

    fn order(&self, of: &Type) -> Option<Vec<u8>> {
        let mut flat = Vec::new();
        self.write(&mut flat)?;
        order_of(of, &flat)
    }
}

/// A key and what is under it.
pub struct Item {
    pub key: Counted<Key>,
    pub held: Held,
}

impl Entry for Item {
    fn name(&self) -> &[u8] {
        self.key.order()
    }
    /// How deep collections go inside one another is in their type, so letting go of one needs no list.
    fn into_inner_tree(self) -> Option<Tree<Self>> {
        None
    }
}

/// The types of the keys and of the values of `of`; a set has none of the second.
pub fn types_of<'a, 'b>(of: &'a Type<'b>) -> Option<(&'a Type<'b>, Option<&'a Type<'b>>)> {
    match of {
        Type::Set(element) => Some((element, None)),
        Type::Map(key, held) => Some((key, Some(held))),
        _ => None,
    }
}

/// What Insert Into Map says of the key.
#[derive(PartialEq, Debug)]
pub struct Inserted {
    pub was_there: bool,
    pub is_unchanged: bool,
}

/// A map or a set; with no tree, an empty one. It lies in a cell of the Run's memory as it is: the address of its tree, or 0.
#[repr(transparent)]
#[derive(Clone, Default)]
pub struct Collection {
    tree: Option<Counted<Tree<Item>>>,
}

impl Collection {
    pub fn len(&self) -> usize {
        self.tree.as_ref().map_or(0, |tree| tree.len())
    }

    pub fn is_empty(&self) -> bool {
        self.tree.is_none()
    }

    /// Are the two the same collection, not only equal ones?
    pub fn is(&self, other: &Self) -> bool {
        match (&self.tree, &other.tree) {
            (Some(one), Some(two)) => one.is(two),
            (one, two) => one.is_none() && two.is_none(),
        }
    }

    /// What is under the key that `order` places.
    pub fn get(&self, order: &[u8]) -> Option<&Held> {
        self.tree.as_ref()?.get(order).map(|item| &item.held)
    }

    /// The key that goes first, or last.
    pub fn end(&self, is_last: bool) -> Option<&Key> {
        self.tree.as_ref()?.end(is_last).map(|item| &*item.key)
    }

    pub fn items(&self) -> impl Iterator<Item = &Counted<Item>> {
        self.tree.iter().flat_map(|tree| tree.walk())
    }

    /// Puts `held`, of type `held_type`, under `key`. A key that is there stays as it was (a -0 is not made a 0), and so does the
    /// whole collection when the value under it is equal (measured).
    pub fn insert(&mut self, key: Key, held: Held, held_type: Option<&Type>) -> Inserted {
        let old = self.tree.as_ref().and_then(|tree| tree.get(key.order()));
        let was_there = old.is_some();
        let is_unchanged = old.is_some_and(|old| held_type.is_none_or(|of| old.held.compare(&held, of).is_eq()));
        if !is_unchanged {
            let key = old.map_or_else(|| Counted::new(key), |old| old.key.clone());
            self.tree.get_or_insert_with(|| Counted::new(Tree::default())).to_change().put(Item { key, held });
        }
        Inserted { was_there, is_unchanged }
    }

    /// Takes away the key that `order` places; what was under it.
    pub fn remove(&mut self, order: &[u8]) -> Option<Held> {
        let held = self.get(order)?.clone();
        if self.len() == 1 {
            self.tree = None;
        } else {
            self.tree.as_mut()?.to_change().delete(order);
        }
        Some(held)
    }

    /// Compares two collections of type `of` as two lists of their keys, each followed by its value.
    pub fn compare(&self, other: &Self, of: &Type) -> Ordering {
        if self.is(other) {
            return Ordering::Equal;
        }
        let held_type = types_of(of).and_then(|(_, held)| held);
        let (mut ours, mut theirs) = (self.items(), other.items());
        loop {
            let (our, their) = match (ours.next(), theirs.next()) {
                (Some(our), Some(their)) => (our, their),
                (our, their) => return our.is_some().cmp(&their.is_some()),
            };
            if our.is(their) {
                continue;
            }
            let order = our.name().cmp(their.name()).then_with(|| held_type.map_or(Ordering::Equal, |of| our.held.compare(&their.held, of)));
            if order.is_ne() {
                return order;
            }
        }
    }

    /// Appends its flat form: how many it has, then each key and its value; `None` when it would be too long.
    pub fn write(&self, into: &mut Vec<u8>) -> Option<()> {
        push_count(self.len(), into);
        for item in self.items() {
            into.extend_from_slice(item.key.flat());
            item.held.write(into)?;
        }
        Some(())
    }

    /// The collection of type `of` whose flat form is next in `flat`; `None` for bytes that `write` does not give, since a tree out of
    /// order would answer wrong.
    pub fn read(of: &Type, flat: &mut Reader) -> Option<Self> {
        let (key_type, held_type) = types_of(of)?;
        let mut slots: Vec<Slot<Item>> = Vec::new();
        for _ in 0..flat.count()? {
            let key = Counted::new(Key::new(key_type, take_value(key_type, flat, Lay::Wide)?)?);
            let held = held_type.map_or(Some(Held::Nothing), |of| Held::read(of, flat))?;
            let item = Item { key, held };
            if slots.last().is_some_and(|last| last.entry.name() >= item.name()) {
                return None;
            }
            slots.push(Slot::of(item));
        }
        let tree = (!slots.is_empty()).then(|| Counted::new(Tree::of_ordered(slots)));
        Some(Collection { tree })
    }
}

#[cfg(test)]
#[path = "collection_tests.rs"]
mod tests;
