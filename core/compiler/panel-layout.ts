// Where the panel's state is in the module's memory and which properties of it a viewer is told of (DT-143), apart from the
// code that moves them (panel-state.ts): a host and the screen of a built application read by this.

import { listProperties } from "../model/list-controls.ts";
import type { ListClass } from "../model/list-controls.ts";
import type { DataType } from "../model/types.ts";

/** The panel's block: native/solder-library/src/panel_state.rs reads the same offsets. */
export const PANEL_STATE = {
  lock: 0,
  panelOpen: 4, // whether a window shows the panel, which Key Focus asks
  keyFocus: 8, // the address of the object that has the key focus, 0 for none
  referenceCount: 12,
  references: 16, // address of the table of the objects the control references name: a refnum is its index + 1
};
export const PANEL_STATE_BYTES = 20;

/** An object's block. */
export const PANEL_OBJECT = {
  record: 0, // the address of its record (panel-memory.ts)
  flags: 4,
  valueStorage: 8,
  changed: 12, // the properties written since the last walk, one bit each (PANEL_PROPERTIES)
  visible: 16,
  label: 20, // a string's cell
  left: 24, top: 28,
  width: 32, height: 36,
  handlers: 40, // who handles its Value Change (event-layout.ts), 0 for nobody, and the cells of OldVal and NewVal
  oldValue: 44, newValue: 48,
  listCount: 52, listSlots: 56, // a list's properties (LIST_SLOT), none for any other object
};
export const PANEL_OBJECT_BYTES = 60;

/**
 * One property of a list or a table (DT-186): its number (core/model/list-controls.ts), the cell of its flat bytes and
 * whether it was written since the last walk. The library neither knows nor needs its type.
 */
export const LIST_SLOT = { number: 0, cell: 4, changed: 8 };
export const LIST_SLOT_BYTES = 12;
/** The bit of `changed` that says that some of the object's list slots were written. */
export const LIST_CHANGED = 10;

/** The properties of a panel object, numbered as panel_property_node.rs `Property` reads them. */
export const PANEL_PROPERTIES: Readonly<Record<string, number>> = Object.freeze({
  "Value": 0,
  "Visible": 1,
  "Disabled": 2,
  "Key Focus": 3,
  "Label:Text": 4,
  "Position": 5,
  "Bounds": 6,
  "Has Caption": 7,
  "Caption:Text": 8,
  "Value (Signaling)": 9, // Value and its Value Change (DT-146)
});

const POSITION_TYPE: DataType = { cluster: [{ name: "Left", type: "i32" }, { name: "Top", type: "i32" }] };

/** The properties a viewer is told of, with the type of each one's value in the outbox. */
export const REPORTED_PROPERTIES: readonly { name: string; type: DataType }[] = [
  { name: "Visible", type: "boolean" },
  { name: "Disabled", type: "i32" },
  { name: "Key Focus", type: "boolean" },
  { name: "Label:Text", type: "string" },
  { name: "Position", type: POSITION_TYPE },
];

/** What the outbox says of an object: a property's name and the type of its value; a list's comes as the bytes of its flat form. */
export interface ReportedProperty {
  name: string;
  type: DataType;
  asBytes?: boolean;
}

/** The property of a record of the outbox by its number, of an object that is a list of `listClass` or none. */
export function reportedProperty(number: number, listClass?: ListClass): ReportedProperty | undefined {
  const ofList = listClass && listProperties(listClass).find((property) => property.number === number);
  return ofList ? { name: ofList.name, type: ofList.type, asBytes: true } : REPORTED_PROPERTIES.find(({ name }) => PANEL_PROPERTIES[name] === number);
}

// The word of the panel's lock (HEADER.panelLocks of scheduler-layout.ts, DT-146), which the viewers read too.
/** The bits of `panelLocks` that say how many events hold the panel locked. */
export const PANEL_LOCKS_HELD = 0x7fff;
/** The one that says that the program let the window close, the last time its operator asked to. */
export const PANEL_MAY_CLOSE = 0x8000;
