//! The properties of a Listbox, a Multicolumn Listbox and a Table (DT-186): each is the flat bytes of its value in a slot
//! of the object (panel_state.rs), so a row copies bytes whatever its type is. Only what LabVIEW refuses is looked at.

use crate::list_rules::{allowed, disabled_of, number_of, symbols_of, DISABLED_ITEMS, ITEM_NAMES, ITEM_SYMBOLS, VALUE_REFUSED};
use crate::panel_state::{with_panel, PanelObject, ValueStorage};
use crate::panel_tree::tree_property;
use crate::property_rows::Row;

pub fn read_list_property(row: Row, object: PanelObject) -> Result<(), i32> {
    with_panel(|panel| {
        if let Some(result) = tree_property(panel, row, object) {
            return result;
        }
        let slot = panel.list_slot(object, row.property()).ok_or(VALUE_REFUSED)?;
        row.set_string(slot.bytes());
        Ok(())
    })
}

pub fn write_list_property(row: Row, object: PanelObject) -> Result<(), i32> {
    with_panel(|panel| {
        if let Some(result) = tree_property(panel, row, object) {
            return result;
        }
        let slot = panel.list_slot(object, row.property()).ok_or(VALUE_REFUSED)?;
        let items = panel.list_slot(object, ITEM_NAMES).map_or(0, |names| number_of(names.bytes()) as usize);
        match row.property() {
            ITEM_SYMBOLS => return Ok(panel.write_slot(object, slot, &symbols_of(row.string(), items))),
            DISABLED_ITEMS => return Ok(panel.write_slot(object, slot, &disabled_of(row.string(), items)?)),
            _ => {}
        }
        match allowed(row.property(), number_of(row.string()), object.value_storage() != ValueStorage::Other)? {
            Some(number) => panel.write_slot(object, slot, &number.to_le_bytes()),
            None => panel.write_slot(object, slot, row.string()),
        }
        Ok(())
    })
}
