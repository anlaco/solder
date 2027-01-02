//! The panel's state in the Run's memory (DT-143), laid out by core/compiler/panel-state.ts: the panel's block, reached
//! through the scheduler's header, and one block for each control or indicator a Property Node or a control reference
//! links. Its Value and its Disabled are in the object's record (core/compiler/panel-memory.ts).

use crate::event_run::event_raise;
use crate::memory::{block_bytes, write_block};

#[link(wasm_import_module = "env")]
unsafe extern "C" {
    fn lock(address: u32);
    fn unlock(address: u32);
    fn read_lock(address: u32);
    fn read_unlock(address: u32);
    fn write_lock(address: u32);
    fn write_unlock(address: u32);
    fn load_panel_scalar(record: u32, is_64: u32) -> i64;
    fn store_panel_scalar(record: u32, bits: i64, is_64: u32);
    fn count_panel_write(record: u32);
    /// The Value of an array or a cluster, between its record and the flat bytes of `cell` (core/compiler/flat-panel-values.ts).
    fn move_flat_panel_value(object: u32, cell: u32, writes: u32);
    /// The millisecond timer.
    fn reloj() -> i32;
}

/// `SCHEDULER + HEADER.panelState` (core/compiler/scheduler-layout.ts): the panel's block, 0 when nothing is linked.
const PANEL_STATE_ADDRESS: usize = 144 + 156;

// `PANEL_STATE`.
const LOCK: u32 = 0;
const PANEL_OPEN: u32 = 4;
const KEY_FOCUS: u32 = 8;
const REFERENCE_COUNT: u32 = 12;
const REFERENCES: u32 = 16;
// `PANEL_OBJECT`.
const RECORD: u32 = 0;
const FLAGS: u32 = 4;
const VALUE_STORAGE: u32 = 8;
const CHANGED: u32 = 12;
pub const VISIBLE: u32 = 16;
pub const LABEL: u32 = 20;
pub const LEFT: u32 = 24;
pub const TOP: u32 = 28;
pub const WIDTH: u32 = 32;
pub const HEIGHT: u32 = 36;
const HANDLERS: u32 = 40;
const OLD_VALUE: u32 = 44;
const NEW_VALUE: u32 = 48;
const LIST_COUNT: u32 = 52;
const LIST_SLOTS: u32 = 56;
const FLAG_LATCH: u32 = 1;
const FLAG_PAGES_SHIFT: u32 = 16;
// `LIST_SLOT` and `LIST_CHANGED`.
const SLOT_BYTES: u32 = 12;
const SLOT_CELL: u32 = 4;
const SLOT_CHANGED: u32 = 8;
const LIST_CHANGED: u32 = 10;
// `PANEL_RECORD` (core/compiler/panel-memory.ts).
const RECORD_LOCK: u32 = 0;
const RECORD_DISABLED: u32 = 24;
const RECORD_VALUE: u32 = 32;

fn word(address: u32) -> u32 {
    unsafe { *(address as usize as *const u32) }
}
fn set_word(address: u32, value: u32) {
    unsafe { *(address as usize as *mut u32) = value }
}
fn panel() -> u32 {
    word(PANEL_STATE_ADDRESS as u32)
}

/// How a record holds its Value: `VALUE_STORAGE` of core/compiler/panel-state.ts.
#[derive(Clone, Copy, PartialEq)]
pub enum ValueStorage {
    F64,
    F32,
    I32,
    I64,
    String,
    /// A cluster's or an array's, whose type only the module knows: it goes as flat bytes.
    Flat,
}

/// A linked control or indicator, by the address of its block.
#[derive(Clone, Copy, PartialEq)]
pub struct PanelObject(pub u32);

impl PanelObject {
    /// The object a control reference's refnum names: none for Not A Refnum or an unknown one.
    pub fn of_refnum(refnum: u32) -> Option<PanelObject> {
        let panel = panel();
        if panel == 0 || refnum == 0 || refnum > word(panel + REFERENCE_COUNT) {
            return None;
        }
        Some(PanelObject(word(word(panel + REFERENCES) + 4 * (refnum - 1))))
    }

    pub fn is_latch(self) -> bool {
        word(self.0 + FLAGS) & FLAG_LATCH != 0
    }
    /// What the object keeps of `bits`, a Value of 32 bits: a Tab Control, its last page when it is past it (DT-188).
    pub fn kept(self, bits: i64) -> i64 {
        match word(self.0 + FLAGS) >> FLAG_PAGES_SHIFT {
            0 => bits,
            pages => i64::from((bits as u32).min(pages - 1)),
        }
    }
    pub fn value_storage(self) -> ValueStorage {
        match word(self.0 + VALUE_STORAGE) {
            0 => ValueStorage::F64,
            1 => ValueStorage::F32,
            2 => ValueStorage::I32,
            3 => ValueStorage::I64,
            4 => ValueStorage::String,
            _ => ValueStorage::Flat,
        }
    }
    /// Who handles the object's Value Change and the cells its values are made in; none when nobody does.
    pub fn value_change(self) -> Option<ValueChange> {
        let handlers = word(self.0 + HANDLERS);
        (handlers != 0).then(|| ValueChange { handlers, old_cell: word(self.0 + OLD_VALUE), new_cell: word(self.0 + NEW_VALUE) })
    }
    /// The Value's flat bytes (core/compiler/flat-values.ts) into the string of `cell`.
    pub fn flatten_into(self, cell: u32) {
        match self.value_storage() {
            ValueStorage::F64 | ValueStorage::I64 => unsafe { write_block(cell, &self.scalar(true).to_le_bytes()) },
            ValueStorage::F32 | ValueStorage::I32 => unsafe { write_block(cell, &(self.scalar(false) as u32).to_le_bytes()) },
            ValueStorage::String => self.read_string(|place| {
                let text = unsafe { block_bytes(place) };
                let mut flat = (text.len() as u32).to_le_bytes().to_vec();
                flat.extend_from_slice(text);
                unsafe { write_block(cell, &flat) };
            }),
            ValueStorage::Flat => unsafe { move_flat_panel_value(self.0, cell, 0) },
        }
    }
    /// Writes a Value that goes as flat bytes from those of `cell`, and counts the write for the viewers.
    pub fn write_flat(self, cell: u32) {
        unsafe { move_flat_panel_value(self.0, cell, 1) }
    }
    fn record(self) -> u32 {
        word(self.0 + RECORD)
    }

    /// The bits of a scalar Value, in one atomic load.
    pub fn scalar(self, is_64: bool) -> i64 {
        unsafe { load_panel_scalar(self.record(), u32::from(is_64)) }
    }
    /// Writes a scalar Value in one atomic store, and counts the write for the viewers.
    pub fn set_scalar(self, bits: i64, is_64: bool) {
        unsafe {
            store_panel_scalar(self.record(), bits, u32::from(is_64));
            count_panel_write(self.record());
        }
    }
    /// Runs `read` on the cell of a string Value, which no one writes meanwhile.
    pub fn read_string(self, read: impl FnOnce(u32)) {
        let record = self.record();
        unsafe { read_lock(record + RECORD_LOCK) };
        read(record + RECORD_VALUE);
        unsafe { read_unlock(record + RECORD_LOCK) };
    }
    /// Runs `write` on the cell of a string Value, which no one reads meanwhile, and counts the write.
    pub fn write_string(self, write: impl FnOnce(u32)) {
        let record = self.record();
        unsafe { write_lock(record + RECORD_LOCK) };
        write(record + RECORD_VALUE);
        unsafe {
            count_panel_write(record);
            write_unlock(record + RECORD_LOCK);
        }
    }
}

/// The Value Change of an object that some Event Structure handles.
pub struct ValueChange {
    handlers: u32,
    pub old_cell: u32,
    pub new_cell: u32,
}

impl ValueChange {
    /// Value Change's number in the data node's Type (core/model/event-structure.ts EVENT_TYPE_ITEMS).
    const KIND: u32 = 67;

    /// Raises the event with the values in its two cells; the events' lock is held.
    pub fn raise(&self) {
        event_raise(self.handlers, Self::KIND, unsafe { reloj() } as u32, self.old_cell, self.new_cell);
    }
}

/// The panel's state while its lock is held.
pub struct LockedPanel(u32);

/// Runs `operation` on the panel's state, under its lock.
pub fn with_panel<T>(operation: impl FnOnce(&LockedPanel) -> T) -> T {
    let panel = panel();
    unsafe { lock(panel + LOCK) };
    let result = operation(&LockedPanel(panel));
    unsafe { unlock(panel + LOCK) };
    result
}

impl LockedPanel {
    pub fn get(&self, object: PanelObject, field: u32) -> u32 {
        word(object.0 + field)
    }
    /// Writes a field; a write of what it already holds is no change, so a loop rewriting it tells the viewers nothing.
    pub fn set(&self, object: PanelObject, field: u32, value: u32, property: u32) {
        if self.get(object, field) != value {
            set_word(object.0 + field, value);
            self.note_change(object, property);
        }
    }
    pub fn disabled(&self, object: PanelObject) -> u32 {
        word(object.record() + RECORD_DISABLED)
    }
    pub fn set_disabled(&self, object: PanelObject, value: u32, property: u32) {
        if self.disabled(object) != value {
            set_word(object.record() + RECORD_DISABLED, value);
            self.note_change(object, property);
        }
    }
    /// Key Focus reads TRUE only while a window shows the panel (measured, 2026-10-30-panel-property-node-behavior.md).
    pub fn has_key_focus(&self, object: PanelObject) -> bool {
        word(self.0 + PANEL_OPEN) != 0 && word(self.0 + KEY_FOCUS) == object.0
    }
    /// Writing FALSE to the object that has the focus takes it away; to any other one, nothing (unverified).
    pub fn set_key_focus(&self, object: PanelObject, focus: bool, property: u32) {
        let has = word(self.0 + KEY_FOCUS) == object.0;
        if has != focus {
            set_word(self.0 + KEY_FOCUS, if focus { object.0 } else { 0 });
            self.note_change(object, property);
        }
    }
    /// The cell of the flat bytes of a list's `property` (DT-186), or none when the object has no such property.
    pub fn list_slot(&self, object: PanelObject, property: u32) -> Option<ListSlot> {
        let first = word(object.0 + LIST_SLOTS);
        (0..word(object.0 + LIST_COUNT)).map(|place| ListSlot(first + place * SLOT_BYTES)).find(|slot| word(slot.0) == property)
    }
    /// Writes the flat bytes of a list's property; as `set`, a write of what it already holds is no change.
    pub fn write_slot(&self, object: PanelObject, slot: ListSlot, bytes: &[u8]) {
        if slot.bytes() == bytes {
            return;
        }
        unsafe { write_block(slot.cell(), bytes) };
        set_word(slot.0 + SLOT_CHANGED, 1);
        self.note_change(object, LIST_CHANGED);
    }
    /// The outbox reports `property` of `object` at its next walk (core/compiler/panel-state.ts).
    pub fn note_change(&self, object: PanelObject, property: u32) {
        set_word(object.0 + CHANGED, word(object.0 + CHANGED) | 1 << property);
    }
}

/// A property of a list or a table, by the address of its slot.
#[derive(Clone, Copy)]
pub struct ListSlot(u32);

impl ListSlot {
    fn cell(self) -> u32 {
        word(self.0 + SLOT_CELL)
    }
    /// Its flat bytes, while the panel's lock is held.
    pub fn bytes<'a>(self) -> &'a [u8] {
        unsafe { block_bytes(self.cell()) }
    }
}
