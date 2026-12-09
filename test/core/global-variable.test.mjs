// Global Variables (DT-116): an item of a global is one value for every Run, subOVI and clone of the process, kept by
// the engine's store of globals, loaded from the global's default and never reset when a Run starts. Measured in
// LabVIEW 2026 Q3: labview-captures/reports/2026-11-29-global-variable-behavior.md, -global-variable-errors-races.md.
// Each test uses globals of its own keys: the store lives as long as the process.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { GLOBAL_KIND } from "../../core/model/global-variable.mjs";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { conSubOVIs } from "../../core/model/graph.mjs";
import { CAT, buildOVI, callerCatalog } from "../helpers.mjs";

/** Gives the node built as `name` the label `text`, by which a Global Variable finds its item. */
const withLabel = (vi, name, text) => ({ ...vi, g: { ...vi.g, nodos: vi.g.nodos.map((node) => (node.id === vi.id[name] ? { ...node, label: { text } } : node)) } });

/** A global with a DBL `g` (default 3), a string `s` ("hi"), an I32 array `arr` and a cluster `c` of an I32 and a string. */
function globalG() {
  let global = buildOVI(CAT, (b) => {
    b.node("g", "control", { value: 3 });
    b.node("s", "str-control", { value: "hi" });
    b.node("arr", "arr-control", { type: { array: "i32" }, value: [1, 2] });
    b.node("ind", "indicator");
  });
  for (const [name, label] of [["g", "g"], ["s", "s"], ["arr", "arr"], ["ind", "ind"]]) global = withLabel(global, name, label);
  return { ...global, g: { ...global.g, vi: { kind: GLOBAL_KIND } } };
}

/** An OVI that writes the constant `value` of block `constant` (config `config`) into item `item` of `path`. */
const writer = (cat, path, item, constant, config) =>
  buildOVI(cat, (b) => {
    b.node("k", constant, config);
    b.node("w", "global-variable", { global: path, item, write: true });
    b.wire("k.result", "w.value");
  });

/** An OVI that reads item `item` of `path` into an indicator of block `indicator`. */
const reader = (cat, path, item, indicator = "indicator", config) =>
  buildOVI(cat, (b) => {
    b.node("r", "global-variable", { global: path, item, write: false });
    b.node("out", indicator, config);
    b.wire("r.value", "out.value");
  });

async function run(vi, cat, options = {}) {
  const compiled = compilar(vi.g, cat);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const written = await ejecutar(compiled, {}, options);
  return written[vi.id.out];
}

test("one OVI writes a global's item and another, in a Run of its own, reads it (stage 1 Q3)", async () => {
  const cat = callerCatalog({ "share/G.ovi": globalG() });
  await run(writer(cat, "share/G.ovi", "g", "const", { value: 5 }), cat);
  assert.equal(await run(reader(cat, "share/G.ovi", "g"), cat), 5);
});

test("a global's item starts at its default and is not reset when a Run starts (stage 1 Q4, Q5)", async () => {
  const cat = callerCatalog({ "defaults/G.ovi": globalG() });
  const read = reader(cat, "defaults/G.ovi", "g");
  assert.equal(await run(read, cat), 3);
  await run(writer(cat, "defaults/G.ovi", "g", "const", { value: 11 }), cat);
  assert.equal(await run(read, cat), 11);
  assert.equal(await run(read, cat), 11);
});

test("a string and an array go through a global whole", async () => {
  const cat = callerCatalog({ "byref/G.ovi": globalG() });
  assert.equal(await run(reader(cat, "byref/G.ovi", "s", "str-indicator"), cat), "hi");
  assert.deepEqual(await run(reader(cat, "byref/G.ovi", "arr", "arr-indicator", { type: { array: "i32" } }), cat), [1, 2]);
  await run(writer(cat, "byref/G.ovi", "s", "str-const", { value: "a longer text than before" }), cat);
  assert.equal(await run(reader(cat, "byref/G.ovi", "s", "str-indicator"), cat), "a longer text than before");
});

test("a node with no item, a missing item and a missing global are the Error List's errors (stage 2 Q1)", () => {
  const cat = callerCatalog({ "errors/G.ovi": globalG() });
  const reasons = (vi) => compilar(vi.g, cat).errores?.map((error) => error.motivo);
  assert.deepEqual(reasons(reader(cat, "errors/G.ovi", "gone")), ["Global Variable 'G.ovi': No item with this name"]);
  assert.deepEqual(reasons(reader(cat, "errors/Missing.ovi", "g")), ["Global Variable 'Missing.ovi': Global OVI is missing"]);
  const unwired = buildOVI(cat, (b) => b.node("w", "global-variable", { global: "errors/G.ovi", item: "g", write: true }));
  assert.deepEqual(reasons(unwired), ["Global Variable 'G.ovi': This variable is not connected to anything."]);
});

const POINT = { cluster: [{ name: "a", type: "i32" }, { name: "b", type: "string" }] };

test("a cluster with a string inside goes through a global whole", async () => {
  let global = buildOVI(CAT, (b) => b.node("c", "cluster-control", { type: POINT, value: [4, "x"] }));
  global = withLabel(global, "c", "c");
  const cat = callerCatalog({ "cluster/G.ovi": { ...global, g: { ...global.g, vi: { kind: GLOBAL_KIND } } } });
  assert.deepEqual(await run(reader(cat, "cluster/G.ovi", "c", "cluster-indicator", { type: POINT }), cat), [4, "x"]);
  const bundled = buildOVI(cat, (b) => {
    b.node("a", "const", { value: 9, type: "i32" });
    b.node("s", "str-const", { value: "nine" });
    b.node("bundle", "bundle", { type: POINT });
    b.node("w", "global-variable", { global: "cluster/G.ovi", item: "c", write: true });
    b.wire("a.result", "bundle.campo-0");
    b.wire("s.result", "bundle.campo-1");
    b.wire("bundle.result", "w.value");
  });
  await run(bundled, cat);
  assert.deepEqual(await run(reader(cat, "cluster/G.ovi", "c", "cluster-indicator", { type: POINT }), cat), [9, "nine"]);
});

/** One catalog for every OVI of `library` (path → OVI), so that a subOVI finds the globals as its caller does. */
function hierarchyCatalog(library) {
  const entries = new Map();
  const cat = conSubOVIs(CAT, (path) => entries.get(path) ?? null);
  for (const [path, vi] of Object.entries(library)) entries.set(path, { key: path, g: vi.g, cat });
  return cat;
}

test("what a subOVI writes into a global is what its caller's next Run reads (stage 1 Q3)", async () => {
  const library = { "sub/G.ovi": globalG() };
  library["sub/Write7.ovi"] = writer(callerCatalog(library), "sub/G.ovi", "g", "const", { value: 7 });
  const cat = hierarchyCatalog(library);
  await run(buildOVI(cat, (b) => b.node("call", "subvi", { vi: "sub/Write7.ovi" })), cat);
  assert.equal(await run(reader(cat, "sub/G.ovi", "g"), cat), 7);
});

test("a Run on V8 and a Run on wasmtime in one process share the store", async () => {
  const cat = callerCatalog({ "engines/G.ovi": globalG() });
  await run(writer(cat, "engines/G.ovi", "g", "const", { value: 21 }), cat, { engine: "v8" });
  assert.equal(await run(reader(cat, "engines/G.ovi", "g"), cat, { engine: "wasmtime" }), 21);
  await run(writer(cat, "engines/G.ovi", "g", "const", { value: 22 }), cat, { engine: "wasmtime" });
  assert.equal(await run(reader(cat, "engines/G.ovi", "g"), cat, { engine: "v8" }), 22);
});

/** A store of globals whose every answer comes later, as a page's does through the I/O process (DT-116 §4). */
function laterStore() {
  const values = [];
  const slots = new Map();
  const later = (value) => new Promise((resolve) => setTimeout(() => resolve(value), 1));
  return {
    globalSlot: (globalKey, signature) => later(slots.get(signature) ?? (slots.set(signature, slots.size), slots.size - 1)),
    globalRead: (slot) => later(values[slot] ?? null),
    globalWrite: (slot, bytes) => later((values[slot] = bytes.slice())),
    globalInit: (slot, bytes) => later(values[slot] === undefined ? !!(values[slot] = bytes.slice()) : false),
  };
}

test("on V8 a store that answers later parks the clump and wakes it with the value", async () => {
  const cat = callerCatalog({ "later/G.ovi": globalG() });
  const globals = laterStore();
  assert.equal(await run(reader(cat, "later/G.ovi", "s", "str-indicator"), cat, { engine: "v8", globals }), "hi");
  await run(writer(cat, "later/G.ovi", "s", "str-const", { value: "from later" }), cat, { engine: "v8", globals });
  assert.equal(await run(reader(cat, "later/G.ovi", "s", "str-indicator"), cat, { engine: "v8", globals }), "from later");
});

const pool = createNodePool(2);
after(() => pool.close());

/** Two parallel For Loops of `count` turns that each read item `g`, add one and write it back. */
const twoIncrementingLoops = (cat, path, count) =>
  buildOVI(cat, (b) => {
    b.node("n", "const", { value: count, type: "i32" });
    for (const loop of ["first", "second"]) {
      b.loop(loop, "for-loop");
      b.wire("n.result", `${loop}:N.count`);
      b.node(`${loop}-read`, "global-variable", { global: path, item: "g", write: false }, loop);
      b.node(`${loop}-plus`, "increment", undefined, loop);
      b.node(`${loop}-write`, "global-variable", { global: path, item: "g", write: true }, loop);
      b.wire(`${loop}-read.value`, `${loop}-plus.x`);
      b.wire(`${loop}-plus.result`, `${loop}-write.value`);
    }
  });

test("two loops on the pool that increment one global may lose updates, as LabVIEW's do (stage 2 Q3)", async () => {
  const cat = callerCatalog({ "race/G.ovi": globalG() });
  const turns = 300;
  await run(twoIncrementingLoops(cat, "race/G.ovi", turns), cat, { poolPorts: pool.connect() });
  const final = await run(reader(cat, "race/G.ovi", "g"), cat);
  const start = 3;
  // Interleaved reads and writes can lose all but two increments (a loop reads, the other runs to its end, the first
  // writes back and so on), so only that bound and both loops' sum hold whatever the load (rule 6).
  const fewestKept = 2;
  assert.ok(final >= start + fewestKept && final <= start + 2 * turns, `${final} is between the fewest increments a race keeps and both loops'`);
});
