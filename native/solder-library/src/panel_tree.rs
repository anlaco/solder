//! The Tree in the Run's memory (DT-187): its items, the tags of the closed ones and the active one are slots of the object
//! (panel_state.rs), and the properties that LabVIEW makes of them are computed here. What the methods do is tree_items.rs's.

use alloc::vec::Vec;

use crate::error_out::{has_error, pass_on, pass_warning, source_of, write};
use crate::list_rules::{number_of, FIRST_NUMBER, VALUE_REFUSED};
use crate::memory::{block_bytes, write_block};
use crate::panel_state::{with_panel, LockedPanel, PanelObject};
use crate::property_rows::Row;
use crate::tree_items::{flat_items, flat_texts, items_from, put_number, put_text, Item, Reader, Tree, NO_SUCH_ITEM};

/// The properties by their place in core/model/list-controls.ts's table.
mod property {
    use super::FIRST_NUMBER;
    pub const TOP_LEFT: u32 = FIRST_NUMBER + 10;
    pub const ITEMS: u32 = FIRST_NUMBER + 22;
    pub const CLOSED: u32 = FIRST_NUMBER + 23;
    pub const ACTIVE_TAG: u32 = FIRST_NUMBER + 24;
    pub const ACTIVE_COLUMN: u32 = FIRST_NUMBER + 25;
    pub const ALL_TAGS: u32 = FIRST_NUMBER + 31;
    pub const DISPLAYED: u32 = FIRST_NUMBER + 32;
    pub const ROW_NUMBER: u32 = FIRST_NUMBER + 33;
    pub const OPEN: u32 = FIRST_NUMBER + 34;
    pub const DISABLED: u32 = FIRST_NUMBER + 35;
    pub const CHILD_ONLY: u32 = FIRST_NUMBER + 36;
    pub const INDENT: u32 = FIRST_NUMBER + 37;
    pub const SYMBOL: u32 = FIRST_NUMBER + 38;
    pub const CELL_STRING: u32 = FIRST_NUMBER + 39;
}

/// The Active Item properties when no item is active.
const NO_ACTIVE_ITEM: i32 = 1135;
/// A refnum that names no control, as the Property Node's.
const INVALID_REFNUM: i32 = 1055;

/// Reads the Tree of `object`, or none when it is not one.
fn tree_of(panel: &LockedPanel, object: PanelObject) -> Option<Tree> {
    let bytes = |property| panel.list_slot(object, property).map(|slot| slot.bytes());
    Some(Tree { items: items_from(bytes(property::ITEMS)?), closed: Reader(bytes(property::CLOSED)?).texts(), active: Reader(bytes(property::ACTIVE_TAG)?).text() })
}

fn keep(panel: &LockedPanel, object: PanelObject, tree: &Tree) {
    let write = |property, bytes: &[u8]| {
        if let Some(slot) = panel.list_slot(object, property) {
            panel.write_slot(object, slot, bytes);
        }
    };
    write(property::ITEMS, &flat_items(&tree.items));
    write(property::CLOSED, &flat_texts(tree.closed.iter()));
    write(property::ACTIVE_TAG, &flat_text(&tree.active));
}

fn flat_text(text: &[u8]) -> Vec<u8> {
    let mut bytes = Vec::new();
    put_text(&mut bytes, text);
    bytes
}

/// Reads or writes a property that is made of the items; none when `object` is no Tree or the property goes as its bytes.
pub fn tree_property(panel: &LockedPanel, row: Row, object: PanelObject) -> Option<Result<(), i32>> {
    let number = row.property();
    let made = matches!(number, property::TOP_LEFT | property::ACTIVE_TAG | property::ALL_TAGS..=property::CELL_STRING);
    if !made {
        return None;
    }
    let mut tree = tree_of(panel, object)?;
    let column = panel.list_slot(object, property::ACTIVE_COLUMN).map_or(0, |slot| number_of(slot.bytes()));
    if row.writes() {
        return Some(write_made(&mut tree, column, number, row.string()).map(|top| match top {
            None => keep(panel, object, &tree),
            Some(top) => panel.list_slot(object, property::TOP_LEFT).into_iter().for_each(|slot| panel.write_slot(object, slot, &top)),
        }));
    }
    let top = panel.list_slot(object, property::TOP_LEFT).map_or(&[][..], |slot| slot.bytes());
    Some(read_made(&tree, column, number, top).map(|bytes| row.set_string(&bytes)))
}

fn read_made(tree: &Tree, column: i32, number: u32, top: &[u8]) -> Result<Vec<u8>, i32> {
    let flat = |number: i32| number.to_le_bytes().to_vec();
    match number {
        property::ALL_TAGS => return Ok(flat_texts(tree.items.iter().map(|item| &item.tag))),
        property::DISPLAYED => return Ok(flat_texts(tree.displayed().into_iter())),
        property::ACTIVE_TAG => return Ok(flat_text(&tree.active)),
        property::TOP_LEFT => return top_left(tree, top),
        _ => {}
    }
    let Some(place) = tree.place_of(&tree.active) else {
        // Of no item, LabVIEW reads no symbol and no text, and refuses the rest.
        return match number {
            property::SYMBOL => Ok(flat(0)),
            property::CELL_STRING => Ok(flat_text(b"")),
            _ => Err(NO_ACTIVE_ITEM),
        };
    };
    let item = &tree.items[place];
    Ok(match number {
        property::ROW_NUMBER => flat(place as i32),
        property::OPEN => flat(tree.is_open(&item.tag).into()),
        property::DISABLED => flat(item.disabled.into()),
        property::CHILD_ONLY => flat(item.child_only.into()),
        property::INDENT => flat(item.indent),
        property::SYMBOL => flat(item.symbol),
        _ => flat_text(cell_of(item, column).ok_or(NO_ACTIVE_ITEM)?),
    })
}

/// The item and the column at the top left: the first item there is while nobody has scrolled.
fn top_left(tree: &Tree, kept: &[u8]) -> Result<Vec<u8>, i32> {
    let mut from = Reader(kept);
    let (tag, column) = (from.text(), from.number());
    let shown = if tree.place_of(&tag).is_some() { &tag } else { &tree.items.first().ok_or(NO_SUCH_ITEM)?.tag };
    let mut bytes = flat_text(shown);
    put_number(&mut bytes, column);
    Ok(bytes)
}

/// The text of the item in `column`, 0 its own: empty past the last one, and in the row header's (-1).
fn cell_of(item: &Item, column: i32) -> Option<&[u8]> {
    match column {
        ..-1 => None,
        -1 => Some(b""),
        0 => Some(&item.text),
        _ => Some(item.cells.get(column as usize - 1).map_or(b"", |cell| cell)),
    }
}

/// Changes the tree as the property written says, or gives the bytes of the top left cell.
fn write_made(tree: &mut Tree, column: i32, number: u32, written: &[u8]) -> Result<Option<Vec<u8>>, i32> {
    if matches!(number, property::TOP_LEFT | property::ACTIVE_TAG) {
        let tag = Reader(written).text();
        tree.place_of(&tag).ok_or(NO_SUCH_ITEM)?;
        if number == property::TOP_LEFT {
            return Ok(Some(written.to_vec()));
        }
        tree.active = tag;
        return Ok(None);
    }
    let value = number_of(written);
    if number == property::ROW_NUMBER {
        tree.active = usize::try_from(value).ok().and_then(|row| tree.items.get(row)).ok_or(VALUE_REFUSED)?.tag.clone();
        return Ok(None);
    }
    let place = tree.place_of(&tree.active).ok_or(NO_ACTIVE_ITEM)?;
    let has_children = tree.end_of_branch(place) > place + 1;
    match number {
        property::OPEN => {
            let tag = tree.active.clone();
            tree.set_open(&tag, value != 0);
        }
        property::DISABLED => tree.items[place].disabled = value != 0,
        property::CHILD_ONLY if value != 0 && has_children => return Err(NO_ACTIVE_ITEM),
        property::CHILD_ONLY => tree.items[place].child_only = value != 0,
        property::INDENT if !(0..=tree.deepest_after(place)).contains(&value) => return Err(VALUE_REFUSED),
        property::INDENT => tree.set_indent(place, value),
        property::SYMBOL => tree.items[place].symbol = value,
        property::CELL_STRING => {
            let text = Reader(written).text();
            let item = &mut tree.items[place];
            match usize::try_from(column).map_err(|_| NO_ACTIVE_ITEM)? {
                0 => item.text = text,
                column => {
                    let count = item.cells.len().max(column);
                    item.cells.resize(count, Vec::new());
                    item.cells[column - 1] = text;
                }
            }
        }
        _ => return Err(VALUE_REFUSED),
    }
    Ok(None)
}

/// Runs a method of the class TreeControl (DT-187) on `object`, or on the one `refnum` names when it is 0. `arguments` is the
/// cell of its inputs, flat and in LabVIEW's order; what it gives goes flat into the cell `answer`, which is left empty when it
/// does not run. The Invoke Node calls it (core/compiler/nodes/tree-methods.ts).
#[unsafe(no_mangle)]
pub extern "C" fn tree_method(method: u32, object: u32, refnum: u32, arguments: u32, answer: u32, error_in: u32, error_out: u32, chain_index: i32) {
    unsafe { write_block(answer, b"") };
    if unsafe { has_error(error_in) } {
        return unsafe { pass_on(error_out, error_in) };
    }
    let linked = if object != 0 { Some(PanelObject(object)) } else { PanelObject::of_refnum(refnum) };
    let run = |object| {
        with_panel(|panel| {
            let mut tree = tree_of(panel, object).ok_or(INVALID_REFNUM)?;
            let given = tree.run(method, unsafe { block_bytes(arguments) })?;
            keep(panel, object, &tree);
            Ok(given)
        })
    };
    match linked.ok_or(INVALID_REFNUM).and_then(run) {
        Ok(given) => unsafe {
            write_block(answer, &given);
            pass_warning(error_out, error_in);
        },
        Err(code) => unsafe { write(error_out, true, code, &source_of(b"Invoke Node", None, chain_index)) },
    }
}
