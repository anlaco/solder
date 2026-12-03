// The open front panel of a global as a client of the store of globals (DT-116 §6): it shows each item's value live,
// as LabVIEW's does while a loop writes it (reports/2026-11-29-global-variable-behavior.md Q6), and what the user
// types or operates there is written into the store, so the Runs read it. An item the store holds no value for is
// given the panel's value, as a global enters memory with its defaults when its panel opens (§5).
//
// The store answers through the I/O process (core/runtime/io-protocol.mjs); a look asks only each item's count of
// changes and copies its bytes when the count moved. The bytes are the module's flat values, read and written with
// core/runtime/flat-value-codec.mjs.

import { decodeFlatValue, encodeFlatValue } from "../../../core/runtime/flat-value-codec.mjs";
import { globalItemSignature } from "../../../core/compiler/global-variables.mjs";
import { sameValue } from "./run-values.mjs";

/**
 * How often the panel looks at the store. LabVIEW's own pace is unmeasured; it showed every quarter second's value when
 * sampled at 0.25 s (Q6), and 50 ms looks live without loading the I/O process.
 */
export const LOOK_PERIOD_MS = 50;

/**
 * `store`: the store's operations (globalSlot, globalRead, globalInit, globalWrite, globalChanges), each a promise.
 * `globalKey()`: the global's key now, as its callers' compilers name it; a Save that names it changes the key, and the
 * items under the new one start from the values the panel shows. `itemsOf()`: the panel's items now, each
 * `{ id, label, type, value }`. `show(id, value)`: puts a value from the store on the panel, not as an edit.
 */
export function createGlobalPanelStore({ store, globalKey, itemsOf, show }) {
  /** By signature: `{ slot, changes, value, edits }`; `value` is the last one this panel read or wrote. */
  const known = new Map();
  let looking = false;

  async function entryOf(item) {
    const key = globalKey();
    const signature = globalItemSignature(key, item.label, item.type);
    if (!known.has(signature)) known.set(signature, { slot: await store.globalSlot(key, signature), changes: null, value: undefined, edits: 0 });
    return known.get(signature);
  }

  /** The item's bytes in the store, after giving it the panel's value when it has none yet. */
  async function bytesOf(item, entry) {
    const bytes = await store.globalRead(entry.slot);
    if (bytes != null) return bytes;
    await store.globalInit(entry.slot, encodeFlatValue(item.type, item.value));
    return store.globalRead(entry.slot);
  }

  async function lookAt(item) {
    const entry = await entryOf(item);
    const changes = await store.globalChanges(entry.slot);
    if (changes !== null && changes === entry.changes) return;
    const editsBefore = entry.edits;
    const bytes = await bytesOf(item, entry);
    // A value typed while the store answered is newer than what it gave, and its write is on its way.
    if (entry.edits !== editsBefore || bytes == null) return;
    entry.changes = changes;
    entry.value = decodeFlatValue(item.type, bytes);
    if (!sameValue(entry.value, item.value)) show(item.id, entry.value);
  }

  return {
    /** Looks at every item once; a look still running makes this one wait for the next period. */
    async look() {
      if (looking) return;
      looking = true;
      try {
        for (const item of itemsOf()) await lookAt(item);
      } finally {
        looking = false;
      }
    },
    /** The panel changed: each item whose value differs from the store's last one is written into it. */
    async panelChanged() {
      for (const item of itemsOf()) {
        const entry = await entryOf(item);
        if (entry.changes === null || sameValue(item.value, entry.value)) continue;
        entry.value = item.value;
        entry.edits++;
        await store.globalWrite(entry.slot, encodeFlatValue(item.type, item.value));
      }
    },
  };
}
