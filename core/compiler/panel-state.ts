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
import { appendFlatInto, isFlattenable } from "./flat-values.ts";
import { LIST_SLOT, LIST_SLOT_BYTES, PANEL_OBJECT, PANEL_PROPERTIES, PANEL_STATE, REPORTED_PROPERTIES } from "./panel-layout.ts";
import { listOperationKey } from "../model/list-controls.ts";
import { PANEL_RECORD } from "./panel-memory.ts";
import { callMemory } from "./runtime-functions.ts";
import { isByReference } from "./value-layout.ts";
import { wasmTypeOf } from "./wasm-types.ts";
import type { ListClass } from "../model/list-controls.ts";
import type { NodeId, Value } from "../model/graph-shapes.ts";
import type { DataType } from "../model/types.ts";
import type { Temporal } from "./compiler-shapes.ts";
import type { EventCells } from "./event-raising.ts";
import type { DataSegment, Instruction } from "./wasm-encoder.ts";

export { PANEL_OBJECT, PANEL_OBJECT_BYTES, PANEL_PROPERTIES, PANEL_STATE, PANEL_STATE_BYTES, reportedProperty } from "./panel-layout.ts";

/** A latch Boolean, whose Value cannot be read (error 1193). */
const FLAG_LATCH = 1;
/** Where the flags hold how many pages a Tab Control has, which its Value never passes; 0 for any other object. */
const FLAG_PAGES_SHIFT = 16;

/** How the object's record holds its Value, as panel_state.rs `ValueStorage` numbers it. */
const VALUE_STORAGE = { f64: 0, f32: 1, i32: 2, i64: 3, string: 4, other: 5 };

/** A control or an indicator that a Property Node or a control reference links, as the host starts it and hears of it. */
export interface PanelObjectState {
  nodo: NodeId;
  address: number;
  record: number;
  label: string;
  position: { Left: number; Top: number };
  /** The type of a Value that only the module can move, as flat bytes (flat-panel-values.ts): an array's or a cluster's. */
  flatType?: DataType;
  /** A list or a table: its class, for whoever reads its properties, and where each one is. */
  listClass?: ListClass;
  slots?: ListSlot[];
}

/** A property of a list in the module's memory, with the value the OVI saves for it. */
export interface ListSlot {
  property: string;
  type: DataType;
  address: number;
  cell: number;
  value: Value;
  /** The operator changes it too, so the inbox takes it (panel-inbox.ts). */
  operated?: true;
}

/** What the operator changes of the lists besides their values, in the order the inbox counts it. */
export const operatedSlots = (objects: PanelObjectState[]): OperatedSlot[] => objects.flatMap(({ nodo, slots = [] }) => slots.filter(({ operated }) => operated).map(({ property, type, cell }) => ({ nodo: listOperationKey(nodo, property), tipo: type, cell })));

/** One of them, as a viewer writes it: under its list's node and its name. */
export interface OperatedSlot {
  nodo: string;
  tipo: DataType;
  cell: number;
}

/** Whether a Property Node moves a Value of `type` as flat bytes: what goes by address but a string, which the library reaches itself. */
export const isMovedFlat = (type: DataType | undefined): type is DataType => type !== undefined && type !== "string" && isByReference(type) && isFlattenable(type);

/** How a record holds a Value of `type`. */
function valueStorageOf(type: DataType | undefined): number {
  if (type === "string") return VALUE_STORAGE.string;
  if (type === undefined || isByReference(type)) return VALUE_STORAGE.other;
  return VALUE_STORAGE[wasmTypeOf(type) ?? "other"];
}

/** Little-endian words as the module's static data at `address`. */
function wordsAt(address: number, words: number[]): DataSegment {
  const view = new DataView(new ArrayBuffer(words.length * 4));
  words.forEach((word, index) => view.setInt32(index * 4, word, true));
  return { desde: address, bytes: new Uint8Array(view.buffer) };
}

/** The fields of the object's block at `address` that the compiler writes. */
export const panelObjectData = (address: number, { record, latch, pages, type, valueChange }: { record: number; latch: boolean; pages: number; type: DataType | undefined; valueChange: { handlers: number; cells: EventCells } | null }): DataSegment[] => [
  wordsAt(address, [record, (latch ? FLAG_LATCH : 0) | (pages << FLAG_PAGES_SHIFT), valueStorageOf(type)]),
  ...(valueChange ? [wordsAt(address + PANEL_OBJECT.handlers, [valueChange.handlers, valueChange.cells.old, valueChange.cells.new])] : []),
];

/** The table of the properties of a list: the compiler writes it whole but for what has changed. */
export const listSlotData = (object: number, slots: { number: number; address: number; cell: number }[]): DataSegment[] => [
  wordsAt(object + PANEL_OBJECT.listCount, [slots.length, slots[0].address]),
  ...slots.map(({ number, address, cell }) => wordsAt(address, [number, cell])),
];

/** The table of control references of the panel's block at `state`: `references` are the addresses of their objects. */
export function controlReferenceData(state: number, references: number[], reserve: (bytes: number, alignment: number) => number): DataSegment[] {
  if (!references.length) return [];
  const table = reserve(references.length * 4, 4);
  return [wordsAt(state + PANEL_STATE.referenceCount, [references.length, table]), wordsAt(table, references)];
}

/** The code that leaves for the outbox the value of each property a viewer is told of (REPORTED_PROPERTIES). */
const REPORTED_VALUES: Readonly<Record<string, (object: PanelObjectState, state: number) => Instruction[]>> = {
  "Visible": ({ address }) => [ins("i32.const", address + PANEL_OBJECT.visible), ins("i32.load")],
  "Disabled": ({ record }) => [ins("i32.const", record + PANEL_RECORD.disabled), ins("i32.atomic.load")],
  "Key Focus": ({ address }, state) => [ins("i32.const", state + PANEL_STATE.keyFocus), ins("i32.load"), ins("i32.const", address), ins("i32.eq")],
  "Label:Text": ({ address }) => [ins("i32.const", address + PANEL_OBJECT.label)],
  "Position": ({ address }) => [ins("i32.const", address + PANEL_OBJECT.left)],
};

/**
 * What the outbox says of the panel's state, after the values (panel-outbox.ts): for each property written since the
 * last walk, the object's index counted from `firstIndex`, the property's number and its value now. Two writes between
 * two walks go once: a viewer shows the newest state (DT-127 §2). When `whole` leaves other than 0, every property goes.
 */
export function panelStateToOutbox(objects: PanelObjectState[], state: number, { firstIndex, whole }: { firstIndex: number; whole: Instruction }, cell: number, temporal: Temporal): Instruction[] {
  const appendWord = (word: number) => appendFlatInto("i32", [ins("i32.const", word)], cell, temporal);
  const lock = (name: string) => [ins("i32.const", state + PANEL_STATE.lock), callMemory(name)];
  const changed = temporal("i32");
  const everyProperty = REPORTED_PROPERTIES.reduce((bits, { name }) => bits | (1 << PANEL_PROPERTIES[name]), 0);
  return objects.flatMap((object, index) => {
    const changedAt = ins("i32.const", object.address + PANEL_OBJECT.changed);
    const reported = REPORTED_PROPERTIES.flatMap(({ name, type }) => [
      ins("local.get", changed), ins("i32.const", 1 << PANEL_PROPERTIES[name]), ins("i32.and"),
      ins("if"), ...appendWord(firstIndex + index), ...appendWord(PANEL_PROPERTIES[name]), ...appendFlatInto(type, REPORTED_VALUES[name](object, state), cell, temporal), ins("end"),
    ]);
    return [
      changedAt, ins("i32.atomic.load"), whole, ins("i32.or"),
      ins("if"), ...lock("lock"),
      changedAt, ins("i32.load"), ins("i32.const", everyProperty), ins("i32.const", 0), whole, ins("select"), ins("i32.or"), ins("local.set", changed), changedAt, ins("i32.const", 0), ins("i32.store"),
      ...reported, ...(object.slots ? listToOutbox(object.slots, firstIndex + index, whole, cell, temporal) : []), ...lock("unlock"), ins("end"),
    ];
  });
}

/** The properties of a list that were written since the last walk, or all of them: each its object's index, its number and its flat bytes. */
function listToOutbox(slots: ListSlot[], index: number, whole: Instruction, cell: number, temporal: Temporal): Instruction[] {
  const [slot, last] = [temporal("i32"), slots[slots.length - 1].address];
  const field = (offset: number) => [ins("local.get", slot), ins("i32.load", offset)];
  return [
    ins("i32.const", slots[0].address), ins("local.set", slot),
    ins("loop"),
    ...field(LIST_SLOT.changed), whole, ins("i32.or"),
    ins("if"),
    ins("local.get", slot), ins("i32.const", 0), ins("i32.store", LIST_SLOT.changed),
    ...appendFlatInto("i32", [ins("i32.const", index)], cell, temporal),
    ...appendFlatInto("i32", field(LIST_SLOT.number), cell, temporal),
    ...appendFlatInto("string", field(LIST_SLOT.cell), cell, temporal),
    ins("end"),
    ins("local.get", slot), ins("i32.const", LIST_SLOT_BYTES), ins("i32.add"), ins("local.tee", slot),
    ins("i32.const", last), ins("i32.le_u"), ins("br_if", 0),
    ins("end"),
  ];
}
