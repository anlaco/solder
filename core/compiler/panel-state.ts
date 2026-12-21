// The panel's state besides the values (DT-143): what a Property Node reads and writes of a control or an indicator
// —Visible, Disabled, Key Focus, its label, its place and size—, in the Run's memory, where the module itself runs the
// rows (native/solder-library/src/panel_property_node.rs). A host writes the state a Run starts from and hands its
// viewers what the outbox says changed; it answers no row.
//
// One block for the panel (PANEL_STATE), reached through the scheduler's header word `panelState` (0 when the module
// links no panel object), and one for each object a Property Node or a control reference links (PANEL_OBJECT). Every
// field but the record's address, `flags` and `valueStorage`, which the compiler writes, is under the panel's lock.
// Value and Disabled are in the object's record (panel-memory.ts): the diagram and the inbox read them there.

import { ins } from "./instructions.ts";
import { appendFlatInto } from "./flat-values.ts";
import { PANEL_RECORD } from "./panel-memory.ts";
import { callMemory } from "./runtime-functions.ts";
import { esArray, esCluster } from "../model/types.ts";
import { wasmTypeOf } from "./wasm-types.ts";
import type { NodeId } from "../model/graph-shapes.ts";
import type { DataType } from "../model/types.ts";
import type { Temporal } from "./compiler-shapes.ts";
import type { DataSegment, Instruction } from "./wasm-encoder.ts";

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
};
export const PANEL_OBJECT_BYTES = 40;

/** A latch Boolean, whose Value cannot be read (error 1193). */
const FLAG_LATCH = 1;

/** How the object's record holds its Value, as panel_state.rs `ValueStorage` numbers it. */
const VALUE_STORAGE = { f64: 0, f32: 1, i32: 2, i64: 3, string: 4, other: 5 };

/** The properties of a panel object, numbered as panel_property_node.rs `Property` reads them. */
export const PANEL_PROPERTIES: Readonly<Record<string, number>> = Object.freeze({
  "Value": 0,
  "Value (Signaling)": 0, // Value plus an event, once events exist (DT-072 §6)
  "Visible": 1,
  "Disabled": 2,
  "Key Focus": 3,
  "Label:Text": 4,
  "Position": 5,
  "Bounds": 6,
  "Has Caption": 7,
  "Caption:Text": 8,
});

/** A control or an indicator that a Property Node or a control reference links, as the host starts it and hears of it. */
export interface PanelObjectState {
  nodo: NodeId;
  address: number;
  record: number;
  label: string;
  position: { Left: number; Top: number };
}

const POSITION_TYPE: DataType = { cluster: [{ name: "Left", type: "i32" }, { name: "Top", type: "i32" }] };

/** How a record holds a Value of `type`: a cluster's or an array's is not reached by a Property Node yet. */
function valueStorageOf(type: DataType | undefined): number {
  if (type === "string") return VALUE_STORAGE.string;
  if (type === undefined || esCluster(type) || esArray(type)) return VALUE_STORAGE.other;
  return VALUE_STORAGE[wasmTypeOf(type) ?? "other"];
}

/** Little-endian words as the module's static data at `address`. */
function wordsAt(address: number, words: number[]): DataSegment {
  const view = new DataView(new ArrayBuffer(words.length * 4));
  words.forEach((word, index) => view.setInt32(index * 4, word, true));
  return { desde: address, bytes: new Uint8Array(view.buffer) };
}

/** The fields of the object's block at `address` that the compiler writes. */
export const panelObjectData = (address: number, { record, latch, type }: { record: number; latch: boolean; type: DataType | undefined }): DataSegment =>
  wordsAt(address, [record, latch ? FLAG_LATCH : 0, valueStorageOf(type)]);

/** The table of control references of the panel's block at `state`: `references` are the addresses of their objects. */
export function controlReferenceData(state: number, references: number[], reserve: (bytes: number, alignment: number) => number): DataSegment[] {
  if (!references.length) return [];
  const table = reserve(references.length * 4, 4);
  return [wordsAt(state + PANEL_STATE.referenceCount, [references.length, table]), wordsAt(table, references)];
}

/** The properties a viewer is told of, and the code that leaves each one's value for the outbox. */
const REPORTED_PROPERTIES: { name: string; type: DataType; value(object: PanelObjectState, state: number): Instruction[] }[] = [
  { name: "Visible", type: "boolean", value: ({ address }) => [ins("i32.const", address + PANEL_OBJECT.visible), ins("i32.load")] },
  { name: "Disabled", type: "i32", value: ({ record }) => [ins("i32.const", record + PANEL_RECORD.disabled), ins("i32.atomic.load")] },
  { name: "Key Focus", type: "boolean", value: ({ address }, state) => [ins("i32.const", state + PANEL_STATE.keyFocus), ins("i32.load"), ins("i32.const", address), ins("i32.eq")] },
  { name: "Label:Text", type: "string", value: ({ address }) => [ins("i32.const", address + PANEL_OBJECT.label)] },
  { name: "Position", type: POSITION_TYPE, value: ({ address }) => [ins("i32.const", address + PANEL_OBJECT.left)] },
];

/** The property of a record of the outbox by its number: its name and the type of its value. */
export const reportedProperty = (number: number) => REPORTED_PROPERTIES.find(({ name }) => PANEL_PROPERTIES[name] === number);

/**
 * What the outbox says of the panel's state, after the values (panel-outbox.ts): for each property written since the
 * last walk, the object's index counted from `firstIndex`, the property's number and its value now. Two writes between
 * two walks go once: a viewer shows the newest state (DT-127 §2).
 */
export function panelStateToOutbox(objects: PanelObjectState[], state: number, firstIndex: number, cell: number, temporal: Temporal): Instruction[] {
  const appendWord = (word: number) => appendFlatInto("i32", [ins("i32.const", word)], cell, temporal);
  const lock = (name: string) => [ins("i32.const", state + PANEL_STATE.lock), callMemory(name)];
  const changed = temporal("i32");
  return objects.flatMap((object, index) => {
    const changedAt = ins("i32.const", object.address + PANEL_OBJECT.changed);
    const reported = REPORTED_PROPERTIES.flatMap(({ name, type, value }) => [
      ins("local.get", changed), ins("i32.const", 1 << PANEL_PROPERTIES[name]), ins("i32.and"),
      ins("if"), ...appendWord(firstIndex + index), ...appendWord(PANEL_PROPERTIES[name]), ...appendFlatInto(type, value(object, state), cell, temporal), ins("end"),
    ]);
    return [
      changedAt, ins("i32.atomic.load"),
      ins("if"), ...lock("lock"),
      changedAt, ins("i32.load"), ins("local.set", changed), changedAt, ins("i32.const", 0), ins("i32.store"),
      ...reported, ...lock("unlock"), ins("end"),
    ];
  });
}
