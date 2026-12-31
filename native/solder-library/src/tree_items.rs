//! The items of a Tree (DT-187): what a program does to them, apart from the panel's memory so that it is tried on any
//! computer. They are kept as the flat bytes of core/model/tree-items.ts `TREE_ITEMS`, in the order in which they show; an
//! item's children are those after it that are further in. Every rule here is measured in LabVIEW 2026 Q3
//! (labview-captures/reports/2026-12-31-tree-methods.md).

use alloc::vec::Vec;

/// The item asked for is not there.
pub const NO_SUCH_ITEM: i32 = 1136;
/// A place an item cannot be in: a parent that is not there, or a level that skips one.
pub const NO_SUCH_PLACE: i32 = 1088;
/// The parent takes no children.
pub const PARENT_TAKES_NONE: i32 = 1146;
/// Open/Close Item on an item that is not there.
const NOTHING_TO_OPEN: i32 = 1;
/// The Child Position and the New Position that are after every sibling.
const LAST_PLACE: i32 = -1;

type Text = Vec<u8>;

#[derive(Clone, Debug, Default, PartialEq)]
pub struct Item {
    pub text: Text,
    pub cells: Vec<Text>,
    pub tag: Text,
    pub indent: i32,
    pub child_only: bool,
    pub disabled: bool,
    pub symbol: i32,
}

/// A Tree's items and the tags of the closed ones.
#[derive(Debug, Default)]
pub struct Tree {
    pub items: Vec<Item>,
    pub closed: Vec<Text>,
    /// The item the Active Item properties are of: the last one added, or the one a program chose.
    pub active: Text,
}

/// Reads flat values one after the other (core/compiler/flat-values.ts); past the end, zeros.
pub struct Reader<'a>(pub &'a [u8]);

impl Reader<'_> {
    pub fn number(&mut self) -> i32 {
        let Some((bytes, rest)) = self.0.split_first_chunk() else { return 0 };
        self.0 = rest;
        i32::from_le_bytes(*bytes)
    }
    pub fn boolean(&mut self) -> bool {
        self.number() != 0
    }
    pub fn text(&mut self) -> Text {
        let length = (self.number().max(0) as usize).min(self.0.len());
        let (text, rest) = self.0.split_at(length);
        self.0 = rest;
        text.to_vec()
    }
    pub fn texts(&mut self) -> Vec<Text> {
        (0..self.count()).map(|_| self.text()).collect()
    }
    /// How many elements an array says it has: never more than the bytes left could hold.
    fn count(&mut self) -> usize {
        (self.number().max(0) as usize).min(self.0.len() / 4)
    }
}

pub fn put_number(bytes: &mut Vec<u8>, number: i32) {
    bytes.extend_from_slice(&number.to_le_bytes());
}
pub fn put_text(bytes: &mut Vec<u8>, text: &[u8]) {
    put_number(bytes, text.len() as i32);
    bytes.extend_from_slice(text);
}
pub fn flat_texts<'a>(texts: impl ExactSizeIterator<Item = &'a Text>) -> Vec<u8> {
    let mut bytes = Vec::new();
    put_number(&mut bytes, texts.len() as i32);
    texts.for_each(|text| put_text(&mut bytes, text));
    bytes
}

pub fn items_from(bytes: &[u8]) -> Vec<Item> {
    let mut from = Reader(bytes);
    (0..from.count())
        .map(|_| Item { text: from.text(), cells: from.texts(), tag: from.text(), indent: from.number(), child_only: from.boolean(), disabled: from.boolean(), symbol: from.number() })
        .collect()
}

pub fn flat_items(items: &[Item]) -> Vec<u8> {
    let mut bytes = Vec::new();
    put_number(&mut bytes, items.len() as i32);
    for item in items {
        put_text(&mut bytes, &item.text);
        bytes.extend_from_slice(&flat_texts(item.cells.iter()));
        put_text(&mut bytes, &item.tag);
        for number in [item.indent, item.child_only.into(), item.disabled.into(), item.symbol] {
            put_number(&mut bytes, number);
        }
    }
    bytes
}

/// The methods, by the number core/compiler/nodes/tree-methods.ts gives each. Their arguments come flat, in LabVIEW's order.
mod method {
    pub const ADD_ITEM: u32 = 0;
    pub const ADD_ITEM_TO_END: u32 = 1;
    pub const ADD_MULTIPLE_ITEMS_TO_END: u32 = 2;
    pub const DELETE_ITEM: u32 = 3;
    pub const MOVE_ITEM: u32 = 4;
    pub const SET_TAG: u32 = 5;
    pub const OPEN_CLOSE_ITEM: u32 = 6;
    pub const OPEN_CLOSE_ALL: u32 = 7;
    pub const GET_PARENT: u32 = 8;
    pub const GET_CHILD: u32 = 9;
    pub const GET_NEXT: u32 = 10;
    pub const GET_PREVIOUS: u32 = 11;
    pub const GET_PATH: u32 = 12;
}

impl Tree {
    /// Runs a method and gives what it returns, flat: nothing, a tag or an array of them.
    pub fn run(&mut self, number: u32, arguments: &[u8]) -> Result<Vec<u8>, i32> {
        let mut from = Reader(arguments);
        let mut answer = Vec::new();
        match number {
            method::ADD_ITEM => {
                let (parent, position) = (from.text(), from.number());
                put_text(&mut answer, &self.add(&parent, position, new_item(&mut from))?);
            }
            method::ADD_ITEM_TO_END => {
                let mut item = Item { text: from.text(), cells: from.texts(), tag: from.text(), ..Item::default() };
                (item.indent, item.child_only) = (from.number(), from.boolean());
                put_text(&mut answer, &self.add_to_end(item)?);
            }
            method::ADD_MULTIPLE_ITEMS_TO_END => return self.add_all_to_end(&mut from),
            method::DELETE_ITEM => {
                let tag = from.text();
                self.delete(&tag, from.boolean())?;
            }
            method::MOVE_ITEM => {
                let (tag, parent, position) = (from.text(), from.text(), from.number());
                self.move_item(&tag, &parent, position, from.boolean())?;
            }
            method::SET_TAG => {
                let (tag, new) = (from.text(), from.text());
                put_text(&mut answer, &self.set_tag(&tag, &new)?);
            }
            method::OPEN_CLOSE_ITEM => {
                let tag = from.text();
                self.place_of(&tag).ok_or(NOTHING_TO_OPEN)?;
                self.set_open(&tag, from.boolean());
            }
            method::OPEN_CLOSE_ALL => self.closed = if from.boolean() { Vec::new() } else { self.items.iter().map(|item| item.tag.clone()).collect() },
            method::GET_PATH => return self.path(&from.text()),
            method::GET_PARENT..=method::GET_PREVIOUS => put_text(&mut answer, &self.relative(number, &from.text())?),
            _ => return Err(NO_SUCH_ITEM),
        }
        Ok(answer)
    }

    pub fn place_of(&self, tag: &[u8]) -> Option<usize> {
        self.items.iter().position(|item| item.tag == tag)
    }
    /// The place after the last item under the one at `place`.
    pub fn end_of_branch(&self, place: usize) -> usize {
        let level = self.items[place].indent;
        self.items[place + 1..].iter().position(|item| item.indent <= level).map_or(self.items.len(), |under| place + 1 + under)
    }
    pub fn is_open(&self, tag: &[u8]) -> bool {
        !self.closed.iter().any(|closed| closed == tag)
    }
    pub fn set_open(&mut self, tag: &[u8], open: bool) {
        self.closed.retain(|closed| closed != tag);
        if !open {
            self.closed.push(tag.to_vec());
        }
    }
    /// The tags of the items that no closed one hides.
    pub fn displayed(&self) -> Vec<&Text> {
        let (mut shown, mut place) = (Vec::new(), 0);
        while let Some(item) = self.items.get(place) {
            shown.push(&item.tag);
            place = if self.is_open(&item.tag) { place + 1 } else { self.end_of_branch(place) };
        }
        shown
    }
    /// How far in an item after the one at `place - 1` may be, or the error of being further in.
    pub fn deepest_after(&self, place: usize) -> i32 {
        place.checked_sub(1).map_or(0, |before| self.items[before].indent + i32::from(!self.items[before].child_only))
    }

    /// The tag of a new item: the one asked for, or else its text; a taken one, or none, takes the first "_n" that is free.
    fn free_tag(&self, asked: &[u8], text: &[u8]) -> Text {
        let base = if asked.is_empty() { text } else { asked };
        if !base.is_empty() && self.place_of(base).is_none() {
            return base.to_vec();
        }
        (1..=i32::MAX).map(|number| [base, alloc::format!("_{number}").as_bytes()].concat()).find(|tag| self.place_of(tag).is_none()).unwrap_or_default()
    }

    /// Where a child of `parent` ("", of none) at `position` goes, and how far in.
    fn child_place(&self, parent: &[u8], position: i32) -> Result<(usize, i32), i32> {
        let (first, end, level) = if parent.is_empty() {
            (0, self.items.len(), 0)
        } else {
            let place = self.place_of(parent).ok_or(NO_SUCH_PLACE)?;
            if self.items[place].child_only {
                return Err(PARENT_TAKES_NONE);
            }
            (place + 1, self.end_of_branch(place), self.items[place].indent + 1)
        };
        if position < LAST_PLACE {
            return Err(NO_SUCH_PLACE);
        }
        let wanted = usize::try_from(position).unwrap_or(usize::MAX);
        Ok(((first..end).filter(|&place| self.items[place].indent == level).nth(wanted).unwrap_or(end), level))
    }

    fn add(&mut self, parent: &[u8], position: i32, item: Item) -> Result<Text, i32> {
        let (place, indent) = self.child_place(parent, position)?;
        Ok(self.insert(place, Item { indent, ..item }))
    }
    fn insert(&mut self, place: usize, mut item: Item) -> Text {
        item.tag = self.free_tag(&item.tag, &item.text);
        self.active = item.tag.clone();
        self.items.insert(place, item);
        self.active.clone()
    }
    fn add_to_end(&mut self, item: Item) -> Result<Text, i32> {
        let end = self.items.len();
        let deepest = self.deepest_after(end);
        if item.indent < 0 || item.indent > deepest {
            let is_under_child_only = self.items.last().is_some_and(|last| last.child_only && item.indent == last.indent + 1);
            return Err(if is_under_child_only { PARENT_TAKES_NONE } else { NO_SUCH_PLACE });
        }
        Ok(self.insert(end, item))
    }
    /// Every item, or none of them when one cannot be where it says.
    fn add_all_to_end(&mut self, from: &mut Reader) -> Result<Vec<u8>, i32> {
        let (before, active) = (self.items.len(), self.active.clone());
        for _ in 0..from.count() {
            let mut item = Item { text: from.text(), cells: from.texts(), tag: from.text(), indent: from.number(), child_only: from.boolean(), ..Item::default() };
            item.symbol = from.number();
            if self.add_to_end(item).is_err() {
                self.items.truncate(before);
                self.active = active;
                return Err(NO_SUCH_PLACE);
            }
        }
        Ok(flat_texts(self.items[before..].iter().map(|item| &item.tag)))
    }

    /// Takes the item away; its children go with it or up to its place. "" takes every one.
    fn delete(&mut self, tag: &[u8], with_children: bool) -> Result<(), i32> {
        if tag.is_empty() {
            self.items.clear();
        } else {
            let place = self.place_of(tag).ok_or(NO_SUCH_ITEM)?;
            self.take(place, with_children);
        }
        let items = &self.items;
        self.closed.retain(|closed| items.iter().any(|item| &item.tag == closed));
        Ok(())
    }
    fn take(&mut self, place: usize, with_children: bool) -> Vec<Item> {
        let end = self.end_of_branch(place);
        if with_children {
            return self.items.drain(place..end).collect();
        }
        self.items[place + 1..end].iter_mut().for_each(|child| child.indent -= 1);
        alloc::vec![self.items.remove(place)]
    }
    fn move_item(&mut self, tag: &[u8], parent: &[u8], position: i32, with_children: bool) -> Result<(), i32> {
        let place = self.place_of(tag).ok_or(NO_SUCH_ITEM)?;
        let before = self.items.clone();
        let mut taken = self.take(place, with_children);
        // Its own children are no longer there, so to go under one of them is to go nowhere.
        let (place, level) = self.child_place(parent, position).inspect_err(|_| self.items = before)?;
        let further = level - taken[0].indent;
        taken.iter_mut().for_each(|item| item.indent += further);
        self.items.splice(place..place, taken);
        Ok(())
    }
    fn set_tag(&mut self, tag: &[u8], new: &[u8]) -> Result<Text, i32> {
        let place = self.place_of(tag).ok_or(NO_SUCH_ITEM)?;
        let (is_open, is_active) = (self.is_open(tag), self.active == tag);
        self.set_open(tag, true);
        self.items[place].tag.clear();
        let given = self.free_tag(new, b"");
        self.items[place].tag = given.clone();
        self.set_open(&given, is_open);
        if is_active {
            self.active = given.clone();
        }
        Ok(given)
    }

    fn parent_of(&self, place: usize) -> Option<usize> {
        self.items[..place].iter().rposition(|item| item.indent < self.items[place].indent)
    }
    /// The tag of an item's parent, first child, next or previous sibling; "" when it has none. The first child of "" is the first item.
    fn relative(&self, number: u32, tag: &[u8]) -> Result<Text, i32> {
        if tag.is_empty() && number == method::GET_CHILD {
            return Ok(self.items.first().map(|item| item.tag.clone()).unwrap_or_default());
        }
        let place = self.place_of(tag).ok_or(NO_SUCH_ITEM)?;
        let level = self.items[place].indent;
        let at = match number {
            method::GET_PARENT => self.parent_of(place),
            method::GET_CHILD => Some(place + 1).filter(|&child| child < self.end_of_branch(place)),
            method::GET_NEXT => Some(self.end_of_branch(place)).filter(|&next| self.items.get(next).is_some_and(|item| item.indent == level)),
            _ => self.items[..place].iter().rposition(|item| item.indent <= level).filter(|&before| self.items[before].indent == level),
        };
        Ok(at.map(|at| self.items[at].tag.clone()).unwrap_or_default())
    }
    fn path(&self, tag: &[u8]) -> Result<Vec<u8>, i32> {
        let mut path = alloc::vec![self.place_of(tag).ok_or(NO_SUCH_ITEM)?];
        while let Some(parent) = self.parent_of(path[path.len() - 1]) {
            path.push(parent);
        }
        Ok(flat_texts(path.iter().rev().map(|&place| &self.items[place].tag)))
    }
    /// Writes how far in the item at `place` is, and brings nearer what would be left too far in.
    pub fn set_indent(&mut self, place: usize, indent: i32) {
        self.items[place].indent = indent;
        for after in place + 1..self.items.len() {
            self.items[after].indent = self.items[after].indent.min(self.deepest_after(after));
        }
    }
}

/// The end of Add Item's arguments: Left Cell String, Child Text, Child Tag, Child Only?.
fn new_item(from: &mut Reader) -> Item {
    Item { text: from.text(), cells: from.texts(), tag: from.text(), child_only: from.boolean(), ..Item::default() }
}

#[cfg(test)]
#[path = "tree_items_tests.rs"]
mod tests;
