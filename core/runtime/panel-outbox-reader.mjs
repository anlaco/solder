// The panel's outbox read (DT-126 §6): the module gathers what changed on the top-level OVI's panel into one block
// (core/compiler/panel-outbox.ts), and a client turns its flat values back into the values a panel shows. Each record
// of the block is a panel object's index, how many values follow and the values; the last ones, a property a Property
// Node changed (DT-143).

import { PANEL_LOCKS_HELD, PANEL_MAY_CLOSE, reportedProperty } from "../compiler/panel-layout.ts";
import { decodePath } from "../model/paths.ts";
import { FlatReader, decodeFlatValue } from "./flat-value-codec.mjs";
import { shownValue } from "./variant-value.mjs";

const WORD_TYPE = "i32";

/**
 * Calls `onWrite(entry, value, index)` for each value of the outbox block `bytes`, in the order the module wrote them;
 * `entries` are the panel objects by their index in the block (the indicators, then the controls). The indices after
 * them are of `linkedObjects`, whose changed properties go to `onProperty({ nodo, property, value })`.
 * After them comes whether the panel is locked by an event (DT-146 §5), which goes to `onLocked(locked)`, and with it, when the
 * program lets the window close, `onMayClose()`.
 * @param {(change: { nodo: string, property: string, value: any }) => void} [onProperty]
 * @param {(locked: boolean) => void} [onLocked]
 * @param {() => void} [onMayClose]
 */
export function readOutbox(bytes, entries, onWrite, linkedObjects = [], onProperty = undefined, onLocked = undefined, onMayClose = undefined) {
  const reader = new FlatReader(bytes);
  while (!reader.done()) {
    const index = reader.value(WORD_TYPE);
    if (index === entries.length + linkedObjects.length) {
      const word = reader.value(WORD_TYPE);
      onLocked?.((word & PANEL_LOCKS_HELD) !== 0);
      if (word & PANEL_MAY_CLOSE) onMayClose?.();
      continue;
    }
    if (index >= entries.length) {
      const change = readPropertyChange(reader, linkedObjects[index - entries.length]);
      onProperty?.(change);
      continue;
    }
    const entry = entries[index];
    const count = reader.value(WORD_TYPE);
    for (let written = 0; written < count; written++) onWrite(entry, indicatorValue(reader, entry), index);
  }
}

/** The next value of `indicator`: a path, or an array of paths, comes as the bytes of its blocks (DT-067). */
function indicatorValue(reader, indicator) {
  if (indicator.takenApartAs) return shownValue(indicator.takenApartAs, reader.value(indicator.tipo, true));
  if (indicator.path) return decodePath(reader.value(indicator.tipo, true));
  if (indicator.elemento?.path) return eachLeaf(reader.value(indicator.tipo, true), decodePath);
  return reader.value(indicator.tipo);
}

/** `value`'s nested arrays with `change` applied to each element that is not an array. */
const eachLeaf = (value, change) => (Array.isArray(value) ? value.map((item) => eachLeaf(item, change)) : change(value));

/** The next property of `object` in the outbox `reader`: `{ nodo, property, value }`. */
function readPropertyChange(reader, object) {
  const { name, type, asBytes } = reportedProperty(reader.value("i32"), object.listClass);
  // A list's property comes in its flat form inside a string (DT-186).
  const value = asBytes ? decodeFlatValue(type, reader.value("string", true)) : reader.value(type);
  return { nodo: object.nodo, property: name, value: name === "Position" ? { Left: value[0], Top: value[1] } : value };
}
