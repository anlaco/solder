// The open front panel of a global as a client of the store of globals (DT-116 §5, §6;
// editor/src/window/global-panel-store.mjs), against a store kept in memory as the engine's is.

import assert from "node:assert/strict";
import { test } from "node:test";

import { createGlobalPanelStore } from "../../editor/src/window/global-panel-store.mjs";
import { encodeFlatValue } from "../../core/runtime/flat-value-codec.mjs";
import { globalItemSignature } from "../../core/compiler/global-variables.mjs";

const KEY = "/globals/G.ovi";

/** A store like the engine's: a slot per signature, its bytes, and how many times it changed. `reads` counts copies. */
function memoryStore() {
  const slots = new Map();
  const values = [];
  const changes = [];
  const store = {
    reads: 0,
    globalSlot: async (_key, signature) => {
      if (!slots.has(signature)) {
        slots.set(signature, values.length);
        values.push(null);
        changes.push(0);
      }
      return slots.get(signature);
    },
    globalRead: async (slot) => {
      store.reads++;
      return values[slot];
    },
    globalWrite: async (slot, bytes) => {
      values[slot] = bytes;
      changes[slot]++;
    },
    globalInit: async (slot, bytes) => {
      if (values[slot] !== null) return false;
      values[slot] = bytes;
      changes[slot]++;
      return true;
    },
    globalChanges: async (slot) => changes[slot] ?? null,
    /** What a Run's write of `value` into item `label` (a DBL) leaves in the store. */
    runWrites: async (label, value) => store.globalWrite(await store.globalSlot(KEY, globalItemSignature(KEY, label, "number")), encodeFlatValue("number", value)),
    valueOf: (label) => values[slots.get(globalItemSignature(KEY, label, "number"))],
  };
  return store;
}

/** A panel of one DBL item `g`, holding `value`, whose shown values are recorded. */
function panelOf(store, value) {
  const panel = { value, shown: [] };
  panel.client = createGlobalPanelStore({
    store,
    globalKey: () => KEY,
    itemsOf: () => [{ id: "n1", label: "g", type: "number", value: panel.value }],
    show: (id, shown) => {
      panel.shown.push([id, shown]);
      panel.value = shown;
    },
  });
  return panel;
}

test("a panel opened on a global no Run has loaded gives the store its value and shows nothing new (§5)", async () => {
  const store = memoryStore();
  const panel = panelOf(store, 3);
  await panel.client.look();
  assert.deepEqual(panel.shown, []);
  assert.deepEqual([...store.valueOf("g")], [...encodeFlatValue("number", 3)]);
});

test("the panel shows what a Run writes, and copies the bytes only when they changed (§6)", async () => {
  const store = memoryStore();
  const panel = panelOf(store, 3);
  await store.runWrites("g", 11);
  await panel.client.look();
  assert.deepEqual(panel.shown, [["n1", 11]]);
  const readsAfterChange = store.reads;
  await panel.client.look();
  await panel.client.look();
  assert.equal(store.reads, readsAfterChange, "an unchanged item is not read again");
  await store.runWrites("g", 12);
  await panel.client.look();
  assert.deepEqual(panel.shown.at(-1), ["n1", 12]);
});

test("a value typed on the panel is written into the store and is not undone by the next look", async () => {
  const store = memoryStore();
  const panel = panelOf(store, 3);
  await panel.client.look();
  panel.value = 42;
  await panel.client.panelChanged();
  assert.deepEqual([...store.valueOf("g")], [...encodeFlatValue("number", 42)]);
  await panel.client.look();
  assert.deepEqual(panel.shown, []);
});

test("nothing is written before the panel has read the store once, so it never overwrites a Run's value", async () => {
  const store = memoryStore();
  await store.runWrites("g", 11);
  const panel = panelOf(store, 3);
  await panel.client.panelChanged();
  await panel.client.look();
  assert.deepEqual(panel.shown, [["n1", 11]]);
});

test("a value typed while a look waits for the store is kept: the look's older value is not shown", async () => {
  const store = memoryStore();
  const panel = panelOf(store, 3);
  await panel.client.look();
  await store.runWrites("g", 11);
  const read = store.globalRead;
  let typeDuringRead = true;
  // The store answers with the bytes it held when asked, 11, after the user typed 42.
  store.globalRead = async (slot) => {
    const answer = await read(slot);
    if (typeDuringRead) {
      typeDuringRead = false;
      panel.value = 42;
      await panel.client.panelChanged();
    }
    return answer;
  };
  await panel.client.look();
  assert.deepEqual(panel.shown, []);
  assert.equal(panel.value, 42);
});
