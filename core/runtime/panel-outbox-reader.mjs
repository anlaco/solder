// The panel's outbox read (DT-126 §6): the module gathers what changed on the top-level OVI's panel into one block
// (core/compiler/panel-outbox.mjs), and a client turns its flat values back into the values a panel shows. Each record
// of the block is a panel object's index, how many values follow and the values.

import { decodePath } from "../model/paths.mjs";
import { FlatReader } from "./flat-value-codec.mjs";

const WORD_TYPE = "i32";

/**
 * Calls `onWrite(entry, value, index)` for each value of the outbox block `bytes`, in the order the module wrote them;
 * `entries` are the panel objects by their index in the block (the indicators, then the controls).
 */
export function readOutbox(bytes, entries, onWrite) {
  const reader = new FlatReader(bytes);
  while (!reader.done()) {
    const index = reader.value(WORD_TYPE);
    const entry = entries[index];
    const count = reader.value(WORD_TYPE);
    for (let written = 0; written < count; written++) onWrite(entry, indicatorValue(reader, entry), index);
  }
}

/** The next value of `indicator`: a path, or an array of paths, comes as the bytes of its blocks (DT-067). */
function indicatorValue(reader, indicator) {
  if (indicator.path) return decodePath(reader.value(indicator.tipo, true));
  if (indicator.elemento?.path) return eachLeaf(reader.value(indicator.tipo, true), decodePath);
  return reader.value(indicator.tipo);
}

/** `value`'s nested arrays with `change` applied to each element that is not an array. */
const eachLeaf = (value, change) => (Array.isArray(value) ? value.map((item) => eachLeaf(item, change)) : change(value));
