//! A B+ tree in the order of the bytes that name its entries: the attributes of a variant (DT-147, amendment of 2026-12-23 §2) and
//! the keys of a map or a set (DT-179). No node is changed while anybody else keeps it: a change copies the nodes from the root
//! to one leaf and shares all the others with the tree it came from.

use alloc::vec::Vec;

use crate::counted::Counted;

/// The most slots of a node, of 12 bytes each on wasm32. A change counts one more on every slot of the nodes it copies, so of 16, 24 and 32
/// these insert the fastest in a compiled diagram, and are looked in as fast (measured on wasmtime, 2026-12-31, DT-179).
pub const MOST_SLOTS: usize = 16;
/// A node left with fewer than these is joined with its neighbour.
const FEWEST_SLOTS: usize = MOST_SLOTS / 4;
/// A tree built at once has its nodes this full, so that the next entries do not split every one.
const SLOTS_WHEN_BUILT: usize = MOST_SLOTS * 3 / 4;

/// What a tree keeps, never changed once made.
pub trait Entry: Sized {
    /// The bytes that place it among the others.
    fn name(&self) -> &[u8];
    /// Lets it go; the tree of its own kind that it was the last to keep, for entries that go inside one another without a limit.
    fn into_inner_tree(self) -> Option<Tree<Self>>;
}

/// In a leaf, an entry; in a branch, the first entry under `child`.
pub struct Slot<E> {
    /// The first 4 bytes of the name, the first the highest: most comparisons end here, with no pointer followed.
    prefix: u32,
    pub entry: Counted<E>,
    child: Option<Counted<Node<E>>>,
}

impl<E> Clone for Slot<E> {
    fn clone(&self) -> Self {
        Slot { prefix: self.prefix, entry: self.entry.clone(), child: self.child.clone() }
    }
}

pub struct Node<E> {
    slots: Vec<Slot<E>>,
}

impl<E> Clone for Node<E> {
    /// With room for one more: a copy is made to be changed.
    fn clone(&self) -> Self {
        let mut slots = Vec::with_capacity(self.slots.len() + 1);
        slots.extend_from_slice(&self.slots);
        Node { slots }
    }
}

fn prefix_of(name: &[u8]) -> u32 {
    let mut bytes = [0; 4];
    let length = name.len().min(4);
    bytes[..length].copy_from_slice(&name[..length]);
    u32::from_be_bytes(bytes)
}

impl<E: Entry> Slot<E> {
    pub fn of(entry: E) -> Self {
        Slot { prefix: prefix_of(entry.name()), entry: Counted::new(entry), child: None }
    }

    fn over(node: Counted<Node<E>>) -> Self {
        let first = &node.slots[0];
        Slot { prefix: first.prefix, entry: first.entry.clone(), child: Some(node) }
    }

    /// The first entry of the child again, so that a value it had and was replaced is not kept alive from here.
    fn follow_child(&mut self) {
        let Some(child) = &self.child else { return };
        let first = &child.slots[0];
        if !self.entry.is(&first.entry) {
            (self.prefix, self.entry) = (first.prefix, first.entry.clone());
        }
    }
}

impl<E: Entry> Node<E> {
    fn is_leaf(&self) -> bool {
        self.slots[0].child.is_none()
    }

    /// Where the entry `name` is, or where it would go.
    fn place_of(&self, prefix: u32, name: &[u8]) -> Result<usize, usize> {
        self.slots.binary_search_by(|slot| slot.prefix.cmp(&prefix).then_with(|| slot.entry.name().cmp(name)))
    }

    /// The place of the child where `name` is or would go.
    fn place_below(&self, prefix: u32, name: &[u8]) -> usize {
        self.place_of(prefix, name).unwrap_or_else(|place| place.saturating_sub(1))
    }

    /// Its right half, taken off, when it has a slot too many.
    fn split_if_too_full(&mut self) -> Option<Counted<Node<E>>> {
        (self.slots.len() > MOST_SLOTS).then(|| {
            let right = self.slots.split_off(self.slots.len() / 2);
            self.slots.shrink_to_fit();
            Counted::new(Node { slots: right })
        })
    }

    /// Puts `new` under this node; whether it replaced one, and the right half when the node was split.
    fn put(&mut self, new: Slot<E>) -> (bool, Option<Counted<Node<E>>>) {
        let name = &new.entry.name();
        if self.is_leaf() {
            return match self.place_of(new.prefix, name) {
                Ok(place) => {
                    self.slots[place] = new;
                    (true, None)
                }
                Err(place) => {
                    self.slots.insert(place, new);
                    (false, self.split_if_too_full())
                }
            };
        }
        let place = self.place_below(new.prefix, name);
        let Some(child) = &mut self.slots[place].child else { return (false, None) };
        let (is_replaced, right) = child.to_change().put(new);
        self.slots[place].follow_child();
        if let Some(right) = right {
            self.slots.insert(place + 1, Slot::over(right));
        }
        (is_replaced, self.split_if_too_full())
    }

    /// Takes the entry `name`, which is there, from under this node.
    fn take(&mut self, prefix: u32, name: &[u8]) {
        if self.is_leaf() {
            if let Ok(place) = self.place_of(prefix, name) {
                self.slots.remove(place);
            }
            return;
        }
        let place = self.place_below(prefix, name);
        let Some(child) = &mut self.slots[place].child else { return };
        let child = child.to_change();
        child.take(prefix, name);
        match child.slots.len() {
            0 => drop(self.slots.remove(place)),
            left if left < FEWEST_SLOTS && self.slots.len() > 1 => self.join_with_neighbour(place),
            _ => self.slots[place].follow_child(),
        }
    }

    /// Joins the child at `place` with the one before it, or the first with the second; split again when they are too many.
    fn join_with_neighbour(&mut self, place: usize) {
        let left = place.saturating_sub(1);
        let right = self.slots.remove(left + 1);
        let (Some(into), Some(from)) = (&mut self.slots[left].child, &right.child) else { return };
        let into = into.to_change();
        into.slots.extend_from_slice(&from.slots);
        let split = into.split_if_too_full();
        self.slots[left].follow_child();
        if let Some(split) = split {
            self.slots.insert(left + 1, Slot::over(split));
        }
    }
}

/// The entries, none or more.
pub struct Tree<E: Entry> {
    count: u32,
    root: Option<Counted<Node<E>>>,
}

impl<E: Entry> Clone for Tree<E> {
    fn clone(&self) -> Self {
        Tree { count: self.count, root: self.root.clone() }
    }
}

impl<E: Entry> Default for Tree<E> {
    fn default() -> Self {
        Tree { count: 0, root: None }
    }
}

impl<E: Entry> Tree<E> {
    /// The tree of `slots`, which come in the order of their names.
    pub fn of_ordered(mut slots: Vec<Slot<E>>) -> Self {
        let count = slots.len() as u32;
        while slots.len() > MOST_SLOTS {
            let nodes = slots.len().div_ceil(SLOTS_WHEN_BUILT);
            let mut left = slots.len();
            let mut feed = slots.into_iter();
            slots = (0..nodes)
                .map(|made| {
                    let size = left.div_ceil(nodes - made);
                    left -= size;
                    Slot::over(Counted::new(Node { slots: feed.by_ref().take(size).collect() }))
                })
                .collect();
        }
        Tree { count, root: (count > 0).then(|| Counted::new(Node { slots })) }
    }

    pub fn len(&self) -> usize {
        self.count as usize
    }

    pub fn is_empty(&self) -> bool {
        self.count == 0
    }

    pub fn get(&self, name: &[u8]) -> Option<&E> {
        let prefix = prefix_of(name);
        let mut node: &Node<E> = self.root.as_ref()?;
        while !node.is_leaf() {
            node = node.slots[node.place_below(prefix, name)].child.as_ref()?;
        }
        node.place_of(prefix, name).ok().map(|place| &*node.slots[place].entry)
    }

    /// The first entry, or the last.
    pub fn end(&self, is_last: bool) -> Option<&E> {
        let mut node: &Node<E> = self.root.as_ref()?;
        loop {
            let slot = if is_last { node.slots.last() } else { node.slots.first() }?;
            match &slot.child {
                Some(child) => node = child,
                None => return Some(&slot.entry),
            }
        }
    }

    /// Puts `entry` in its place; whether it replaced one of the same name.
    pub fn put(&mut self, entry: E) -> bool {
        let new = Slot::of(entry);
        let Some(root) = &mut self.root else {
            *self = Tree::of_ordered(Vec::from([new]));
            return false;
        };
        let (is_replaced, right) = root.to_change().put(new);
        if let Some(right) = right {
            let left = root.clone();
            *root = Counted::new(Node { slots: Vec::from([Slot::over(left), Slot::over(right)]) });
        }
        self.count += u32::from(!is_replaced);
        is_replaced
    }

    /// Takes the entry `name` away; whether there was one.
    pub fn delete(&mut self, name: &[u8]) -> bool {
        // Looked for first: nothing is copied for one that is not there.
        if self.get(name).is_none() {
            return false;
        }
        if self.count == 1 {
            *self = Tree::default();
            return true;
        }
        self.count -= 1;
        let Some(root) = &mut self.root else { return false };
        root.to_change().take(prefix_of(name), name);
        while let [Slot { child: Some(only), .. }] = &root.slots[..] {
            let only = only.clone();
            *root = only;
        }
        true
    }

    pub fn walk(&self) -> Walk<'_, E> {
        Walk { open: self.root.iter().map(|node| (&**node, 0)).collect() }
    }

    /// Are the two the same tree, not only equal ones?
    pub fn is(&self, other: &Self) -> bool {
        match (&self.root, &other.root) {
            (Some(one), Some(two)) => one.is(two),
            (one, two) => one.is_none() && two.is_none(),
        }
    }
}

/// The entries in the order of their names. It keeps its own list of open nodes and does not call itself.
pub struct Walk<'a, E> {
    open: Vec<(&'a Node<E>, usize)>,
}

impl<'a, E> Iterator for Walk<'a, E> {
    type Item = &'a Counted<E>;

    fn next(&mut self) -> Option<Self::Item> {
        loop {
            let (node, place) = self.open.last_mut()?;
            let Some(slot) = node.slots.get(*place) else {
                self.open.pop();
                continue;
            };
            *place += 1;
            match &slot.child {
                Some(child) => self.open.push((child, 0)),
                None => return Some(&slot.entry),
            }
        }
    }
}

impl<E> Walk<'_, E> {
    /// Steps over the nodes that both walks share and neither has begun.
    pub fn skip_shared(&mut self, other: &mut Self) {
        while let (Some(&(one, 0)), Some(&(two, 0))) = (self.open.last(), other.open.last()) {
            if !core::ptr::eq(one, two) {
                return;
            }
            self.open.pop();
            other.open.pop();
        }
    }
}

impl<E: Entry> Drop for Tree<E> {
    /// Lets the tree go without calling itself for the trees inside its entries, however deep they go: each node and each
    /// entry that this was the last to keep gives what it kept to a list.
    fn drop(&mut self) {
        let Some(root) = self.root.take().and_then(Counted::into_last) else { return };
        let mut waiting = Vec::from([root]);
        while let Some(node) = waiting.pop() {
            for slot in node.slots {
                waiting.extend(slot.child.and_then(Counted::into_last));
                let Some(entry) = slot.entry.into_last() else { continue };
                waiting.extend(entry.into_inner_tree().and_then(|mut inner| inner.root.take()).and_then(Counted::into_last));
            }
        }
    }
}
