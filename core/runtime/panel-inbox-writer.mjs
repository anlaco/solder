// The host's side of the panel's inbox (DT-127 §5 and its amendment of 2026-12-09): it carries what the viewers wrote
// to the controls into the module, which checks and applies it (core/compiler/panel-inbox.ts). In a module with an Event
// Structure every write goes, in the order the operator made them, since each is an event of its own (DT-146 §1). In any
// other, between two passes over the panel only the newest value written to each control does, as LabVIEW's panel skips
// values, so the inbox is bounded by the number of controls however fast a viewer writes.
//
// A value comes as a window holds it and goes into its flat form (flat-value-codec.mjs); one whose shape is not the
// control's type (a text for a number, a number for an array) is refused here, before it becomes bytes. A remote viewer
// will hand the flat bytes themselves, which only the module's checks meet.

import { EMPTY_PATH, encodePath } from "../model/paths.ts";
import { VARIANT, dimensionsOf, esArray, inMemory, isCollection, itemOfCollection } from "../model/types.ts";
import { elementValueIn } from "../model/cluster-values.ts";
import { isIntegerText } from "../model/wide-integers.ts";
import { clusterLayout, isByReference, wasmTypeOf } from "../compiler/value-layout.ts";
import { OPERATOR_EVENT } from "../model/operator-events.ts";
import { encodeFlatValue } from "./flat-value-codec.mjs";
import { emptyTaskNamed, heldValue, resourceNameValue } from "./variant-value.mjs";

/** An entry's index and byte count, each an I32. */
const ENTRY_HEADER_BYTES = 8;
const LITTLE_ENDIAN = true;

/**
 * The value `control` holds in memory for the value a panel shows: a resource name, a task or a path is laid out anew;
 * no path at all is the empty path, as a path control left at its default.
 */
export function memoryValueOf(control, shown) {
  if (control.resourceName) return resourceNameValue(shown);
  if (control.task) return emptyTaskNamed(shown);
  if (control.takenApartAs) return heldValue(control.takenApartAs, shown);
  if (control.path) return encodePath(shown ?? EMPTY_PATH);
  if (control.elemento?.path) return eachLeaf(shown ?? [], encodePath);
  return shown;
}

/** `value`'s nested arrays with `change` applied to each element that is not an array. */
const eachLeaf = (value, change) => (Array.isArray(value) ? value.map((item) => eachLeaf(item, change)) : change(value));

/**
 * Whether `value` has the shape of type `type` in memory: no value at all is the type's default; a number, a BigInt
 * or a Boolean for a scalar (an I64's decimal text too, DT-122); a text or a block's bytes for a string; its bytes for a variant; nested lists,
 * one level per dimension, for an array; a list or a record by name for a cluster.
 */
export function fitsType(type, value) {
  if (value === undefined || value === null) return true;
  if (!isByReference(type)) return ["number", "bigint", "boolean"].includes(typeof value) || (wasmTypeOf(type) === "i64" && isIntegerText(value));
  if (type === "string") return typeof value === "string" || value instanceof Uint8Array;
  if (type === VARIANT) return value instanceof Uint8Array;
  if (isCollection(type)) return Array.isArray(value) && value.every((item) => fitsType(inMemory(itemOfCollection(type)), item));
  if (esArray(type)) return fitsArray(type, dimensionsOf(type), value);
  if (typeof value !== "object") return false;
  return clusterLayout(type).campos.every((field, index) => fitsType(field.tipo, elementValueIn(value, index, field.nombre)));
}

function fitsArray(type, dimensions, value) {
  if (!Array.isArray(value)) return false;
  return value.every((item) => (dimensions > 1 ? fitsArray(type, dimensions - 1, item) : fitsType(type.array, item)));
}

/** The flat bytes of `value` for `control`, or null when its shape is not the control's type. */
function controlValueBytes(control, shown) {
  const value = memoryValueOf(control, shown);
  if (!fitsType(control.tipo, value)) return null;
  try {
    return encodeFlatValue(control.tipo, value);
  } catch {
    return null;
  }
}

/** The inbox block of `entries`, `[index, bytes]` pairs, as panel-inbox.mjs reads it. */
function inboxBlock(entries) {
  const block = new Uint8Array(entries.reduce((total, [, bytes]) => total + ENTRY_HEADER_BYTES + bytes.length, 0));
  const view = new DataView(block.buffer);
  let offset = 0;
  for (const [index, bytes] of entries) {
    view.setInt32(offset, index, LITTLE_ENDIAN);
    view.setInt32(offset + 4, bytes.length, LITTLE_ENDIAN);
    block.set(bytes, offset + ENTRY_HEADER_BYTES);
    offset += ENTRY_HEADER_BYTES + bytes.length;
  }
  return block;
}

/**
 * The block that gives each object of `entries` its value in `values`, by its place in `table`; one whose value has not
 * its shape is left out, and keeps its type's default.
 */
export function valuesBlock(entries, values, table = entries) {
  const taken = entries.map((entry) => [table.indexOf(entry), controlValueBytes(entry, values[entry.nodo])]);
  return inboxBlock(taken.filter(([, bytes]) => bytes));
}

const isOfSameOrigin = (entry, { event, scope, nodo }) => entry.event === event && entry.scope === scope && entry.nodo === nodo;

/** The inbox entry of an event of the operator's mouse or keyboard, `[index, bytes]`: after the controls, by its place in `events`; or null. */
function operatorEventEntry(operatorEvent, controls, events) {
  const place = events.findIndex((entry) => isOfSameOrigin(entry, operatorEvent));
  const bytes = place < 0 ? null : controlValueBytes({ tipo: OPERATOR_EVENT }, operatorEvent.fields);
  return bytes && [controls.length + place, bytes];
}

/**
 * The inbox entry of `value` for the control `nodeId`, `[index, bytes]`, or null when there is no such control or it is not
 * its type. A list's row at the top or double-clicked (`operatedSlots`, DT-186) is written as a control is, under
 * core/model/list-controls.ts `listOperationKey`, and counted after the events.
 */
function controlEntry([nodeId, value], controls, events, operatedSlots) {
  const isWritten = ({ nodo }) => nodo === nodeId;
  const control = controls.findIndex(isWritten);
  const slot = control < 0 ? operatedSlots.findIndex(isWritten) : -1;
  if (control < 0 && slot < 0) return null;
  const bytes = controlValueBytes(control < 0 ? operatedSlots[slot] : controls[control], value);
  return bytes && [control < 0 ? controls.length + events.length + slot : control, bytes];
}

/**
 * The block of what the operator did, in order: `operations` are a control's new value, `{ nodo, value }`, or an event of
 * the mouse or the keyboard, `{ event, scope, nodo, fields }`; the tables are the module's. What fits neither is left out.
 */
export function operationsBlock(operations, controls, events, operatedSlots = []) {
  return inboxBlock(operations.map((operation) => (operation.event ? operatorEventEntry(operation, controls, events) : controlEntry([operation.nodo, operation.value], controls, events, operatedSlots))).filter(Boolean));
}

/**
 * The most writes that wait to be taken: far more than an operator makes while a case runs, and what a viewer that
 * floods can hold of this process's memory. The ones past it are refused.
 */
const MOST_WAITING_WRITES = 10_000;
/** What an event of the operator's waits under, where a write has its control. */
const OPERATOR_KEY = Symbol("operator event");

/** `writes` with only the last one of each control, in the order of those. */
function newestOfEach(writes) {
  const newest = new Map();
  for (const [nodeId, value] of writes) {
    newest.delete(nodeId);
    newest.set(nodeId, value);
  }
  return [...newest];
}

/**
 * A control inbox: `write(nodeId, value)` keeps what a viewer wrote to a control, and `raise(operatorEvent)` an event of
 * the mouse or the keyboard (`{ event, scope, nodo, fields }`); each tells `onWrite`, which the Run that takes from it
 * sets. `take(controls, events, operatedSlots)` gives the block of both since the last take, for the module's tables of controls and
 * of the operator's events, or null when there is nothing: everything in order (`everyWrite`), or the newest write of
 * each control. It counts as refused what is not in the tables or has not its type's shape; `noteRefused(n)` adds what
 * the module refused; `refused` tells how many were refused in all.
 */
export function createControlInbox() {
  let pending = [];
  let refused = 0;
  /** An event waits as a pair too, under no control's name. */
  const keep = (inbox, pair) => {
    if (pending.length >= MOST_WAITING_WRITES) return void refused++;
    pending.push(pair);
    inbox.onWrite?.();
  };
  return {
    /** @type {null | (() => void)} */
    onWrite: null,
    /** Whether each write counts, not only the newest of each control: the Run says it for a module with an Event Structure. */
    everyWrite: false,
    write(nodeId, value) {
      if (pending.length >= MOST_WAITING_WRITES && !this.everyWrite) pending = newestOfEach(pending);
      keep(this, [nodeId, value]);
    },
    raise(operatorEvent) {
      // Only a module with an Event Structure hears it.
      if (this.everyWrite) keep(this, [OPERATOR_KEY, operatorEvent]);
    },
    take(controls, events = [], operatedSlots = []) {
      if (!pending.length) return null;
      const entries = [];
      for (const pair of this.everyWrite ? pending : newestOfEach(pending)) {
        const entry = pair[0] === OPERATOR_KEY ? operatorEventEntry(pair[1], controls, events) : controlEntry(pair, controls, events, operatedSlots);
        if (entry) entries.push(entry);
        else refused++;
      }
      pending = [];
      return entries.length ? inboxBlock(entries) : null;
    },
    noteRefused(count) {
      refused += count;
    },
    get refused() {
      return refused;
    },
  };
}
