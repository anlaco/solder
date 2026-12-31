//! The properties of a Listbox, a Multicolumn Listbox and a Table (DT-186): each is the flat bytes of its value in a slot
//! of the object (panel_state.rs), so a row copies bytes whatever its type is. Only what LabVIEW refuses is looked at.

use crate::list_rules::{allowed, number_of, VALUE_REFUSED};
use crate::panel_state::{with_panel, PanelObject, ValueStorage};
use crate::property_rows::Row;

pub fn read_list_property(row: Row, object: PanelObject) -> Result<(), i32> {
    with_panel(|panel| {
        let slot = panel.list_slot(object, row.property()).ok_or(VALUE_REFUSED)?;
        row.set_string(slot.bytes());
        Ok(())
    })
}

pub fn write_list_property(row: Row, object: PanelObject) -> Result<(), i32> {
    with_panel(|panel| {
        let slot = panel.list_slot(object, row.property()).ok_or(VALUE_REFUSED)?;
        match allowed(row.property(), number_of(row.string()), object.value_storage() == ValueStorage::I32)? {
            Some(number) => panel.write_slot(object, slot, &number.to_le_bytes()),
            None => panel.write_slot(object, slot, row.string()),
        }
        Ok(())
    })
}
