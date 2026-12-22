// The host's side of the panel's inbox (DT-127 §5 and its amendment of 2026-12-09): it carries what the viewers wrote
// to the controls into the module, which checks and applies it (core/compiler/panel-inbox.ts). Between two passes over
// the panel it keeps only the newest value written to each control, so the inbox is bounded by the number of controls
// however fast a viewer writes, and a viewer sees its control as it left it, as LabVIEW's panel skips values.
//
// A value comes as a window holds it and goes into its flat form (flat-value-codec.mjs); one whose shape is not the
// control's type (a text for a number, a number for an array) is refused here, before it becomes bytes. A remote viewer
// will hand the flat bytes themselves, which only the module's checks meet.

import { EMPTY_PATH, encodePath } from "../model/paths.ts";
import { dimensionsOf, esArray } from "../model/types.ts";
import { elementValueIn } from "../model/cluster-values.ts";
import { isIntegerText } from "../model/wide-integers.ts";
import { isByReference } from "../compiler/memory-ops.ts";
import { clusterLayout, wasmTypeOf } from "../compiler/wasm-types.ts";
import { encodeFlatValue } from "./flat-value-codec.mjs";

/** An entry's index and byte count, each an I32. */
const ENTRY_HEADER_BYTES = 8;
const LITTLE_ENDIAN = true;

/**
 * A VISA resource name as it lives in memory, from the text a panel shows (DT-066): with no session yet; the
 * first VISA function that uses it opens one from the name, as LabVIEW does.
 */
export const resourceNameValue = (text) => ({ "resource name": text ?? "", session: 0 });

/** A DAQ task from the name a control shows, with no record yet (DT-087 §7): the empty task when the name is empty. */
export const emptyTaskNamed = (text) => ({ name: text ?? "", number: 0, record: 0 });

/**
 * The value `control` holds in memory for the value a panel shows: a resource name, a task or a path is laid out anew;
 * no path at all is the empty path, as a path control left at its default.
 */
export function memoryValueOf(control, shown) {
  if (control.resourceName) return resourceNameValue(shown);
  if (control.task) return emptyTaskNamed(shown);
  if (control.path) return encodePath(shown ?? EMPTY_PATH);
  if (control.elemento?.path) return eachLeaf(shown ?? [], encodePath);
  return shown;
}

/** `value`'s nested arrays with `change` applied to each element that is not an array. */
const eachLeaf = (value, change) => (Array.isArray(value) ? value.map((item) => eachLeaf(item, change)) : change(value));

/**
 * Whether `value` has the shape of type `type` in memory: no value at all is the type's default; a number, a BigInt
 * or a Boolean for a scalar (an I64's decimal text too, DT-122); a text or a block's bytes for a string; nested lists,
 * one level per dimension, for an array; a list or a record by name for a cluster.
 */
export function fitsType(type, value) {
  if (value === undefined || value === null) return true;
  if (!isByReference(type)) return ["number", "bigint", "boolean"].includes(typeof value) || (wasmTypeOf(type) === "i64" && isIntegerText(value));
  if (type === "string") return typeof value === "string" || value instanceof Uint8Array;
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

/**
 * A control inbox: `write(nodeId, value)` keeps the newest value a viewer wrote to a control; `take(controls)` gives the
 * block of what was written since the last take for the table of controls `controls`, or null when nothing was, and
 * counts as refused each write to an object that is not in the table or whose shape is not its type; `noteRefused(n)`
 * adds what the module refused; `refused` tells how many writes were refused in all.
 */
export function createControlInbox() {
  let pending = new Map();
  let refused = 0;
  return {
    write(nodeId, value) {
      pending.delete(nodeId);
      pending.set(nodeId, value);
    },
    take(controls) {
      if (!pending.size) return null;
      const entries = [];
      for (const [nodeId, value] of pending) {
        const index = controls.findIndex((control) => control.nodo === nodeId);
        const bytes = index < 0 ? null : controlValueBytes(controls[index], value);
        if (bytes) entries.push([index, bytes]);
        else refused++;
      }
      pending = new Map();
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
