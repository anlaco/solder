// A global leaves memory when nothing in memory refers to it (DT-116 §5; editor/electron/global-memory.mjs).

import assert from "node:assert/strict";
import { test } from "node:test";

import { createGlobalMemory, keysInMemory } from "../../editor/electron/global-memory.mjs";

test("a global called by an open OVI is forgotten when that OVI closes, and not before", () => {
  const forgotten = [];
  const memory = createGlobalMemory((keys) => forgotten.push(...keys));
  memory.update(keysInMemory(["/p/R.ovi"], [["/p/R.ovi", "/p/G.ovi"]]));
  memory.update(keysInMemory(["/p/R.ovi", "/p/W.ovi"], [["/p/R.ovi", "/p/G.ovi"], ["/p/W.ovi", "/p/G.ovi"]]));
  memory.update(keysInMemory(["/p/W.ovi"], [["/p/W.ovi", "/p/G.ovi"]]));
  assert.deepEqual(forgotten, ["/p/R.ovi"], "G is still called by W");
  memory.update(keysInMemory([], []));
  assert.deepEqual(forgotten, ["/p/R.ovi", "/p/W.ovi", "/p/G.ovi"]);
});

test("a global whose own panel is open, or that was closed with Defer Decision, stays in memory", () => {
  const forgotten = [];
  const memory = createGlobalMemory((keys) => forgotten.push(...keys));
  memory.update(keysInMemory(["/p/R.ovi", "/p/G.ovi"], [["/p/R.ovi", "/p/G.ovi"]]));
  memory.update(keysInMemory(["/p/G.ovi"], []));
  assert.deepEqual(forgotten, ["/p/R.ovi"]);
});
