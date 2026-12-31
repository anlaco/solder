// Shared-clone reentrancy and recursion (DT-180). What each case gives was measured in LabVIEW 2026 Q3 for Linux on
// 2026-12-31 (labview-captures/reports/2026-12-31-recursion.md), unless the test says otherwise.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { loadHierarchy } from "../../core/model/hierarchy.ts";
import { escribir, leer } from "../../core/model/ovi-format.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI, callerCatalog } from "../helpers.mjs";

const pool = createNodePool(4);
after(() => pool.close());

const SHARED = { reentrancy: "shared-clone" };
const PREALLOCATED = { reentrancy: "preallocated" };

/** A connector of an I32 in and an I32 out, for a node that calls an OVI not built yet. */
const stub = buildOVI(CAT, (b) => {
  b.node("n", "control", { type: "i32" });
  b.node("sum", "indicator", { type: "i32" });
  b.wire("n.result", "sum.value");
  b.connector(["n"], ["sum"]);
});

/** sum(n) = n > 0 ? n + callee(n - 1) : 0, with a For Loop of one turn or none; each call waits `ms` when given, and adds a second callee(n - 1) when `twice`. */
const recursive = (callee, execution, ms = null, twice = false) =>
  buildOVI(callerCatalog({ [callee]: stub }), (b) => {
    b.node("n", "control", { type: "i32" });
    b.node("positive", "greater-than-0");
    b.node("turns", "boolean-to-0-1");
    b.loop("f", "for-loop");
    b.shiftRegister("sr", "f");
    b.node("zero", "sub");
    b.node("less", "decrement", null, "f");
    b.node("call", "subvi", { vi: callee }, "f");
    b.node("plus", "add", null, "f");
    b.node("sum", "indicator", { type: "i32" });
    if (ms !== null) {
      b.node("ms", "const", { value: ms, type: "u32" }, "f");
      b.node("wait", "wait-ms", null, "f");
      b.wire("ms.result", "wait.ms");
    }
    b.wire("n.result", "positive.x");
    b.wire("positive.result", "turns.boolean");
    b.wire("turns.result", "f:N.count");
    b.wire("n.result", "zero.a");
    b.wire("n.result", "zero.b");
    b.wire("zero.result", "sr.left.init");
    b.wire("n.result", "less.x");
    b.wire("less.result", "call.control_1");
    b.wire("n.result", "plus.a");
    b.wire("call.indicator_1", "plus.b");
    if (twice) {
      b.node("again", "subvi", { vi: callee }, "f");
      b.node("both", "add", null, "f");
      b.wire("less.result", "again.control_1");
      b.wire("plus.result", "both.a");
      b.wire("again.indicator_1", "both.b");
    }
    b.wire(twice ? "both.result" : "plus.result", "sr.right.value");
    b.wire("sr.right.result", "sum.value");
    b.connector(["n"], ["sum"]);
    if (execution) b.execution(execution);
  });

/** The hierarchy of `files` (name → OVI built) under `root`, read from their text as the editor reads them. */
function load(root, files) {
  const texts = new Map(Object.entries(files).map(([name, { ovi, callee }]) => [name, JSON.stringify(escribir(ovi.g, callee ? callerCatalog({ [callee]: stub }) : CAT))]));
  const hierarchy = loadHierarchy(root, CAT, { resolvePath: (_caller, relative) => relative, loadOVI: (key, cat) => (texts.has(key) ? leer(texts.get(key), cat) : null) });
  return { ...hierarchy, top: hierarchy.ovis.get(root) };
}

async function run({ top }, n, options = {}) {
  const compiled = compilar(top.g, top.cat, { name: top.key });
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  new WebAssembly.Module(compiled.bytes); // throws, with the reason, when it is not valid
  const control = top.g.nodos.find((node) => node.tipo === "control");
  return Object.values(await ejecutar(compiled, { [control.id]: n }, options))[0];
}

const self = (execution, ms) => load("sum.ovi", { "sum.ovi": { ovi: recursive("sum.ovi", execution, ms), callee: "sum.ovi" } });
const pair = (a, b) => load("a.ovi", { "a.ovi": { ovi: recursive("b.ovi", a), callee: "b.ovi" }, "b.ovi": { ovi: recursive("a.ovi", b), callee: "a.ovi" } });

test("a shared-clone OVI calls itself", async () => {
  const sum = self(SHARED);
  assert.deepEqual(sum.errors, []);
  assert.equal(await run(sum, 0), 0);
  assert.equal(await run(sum, 5), 15);
  assert.equal(await run(sum, 100), 5050);
});

test("a recursion goes thousands of calls deep, on one thread and on a pool", async () => {
  assert.equal(await run(self(SHARED), 10000), 50005000);
  assert.equal(await run(self(SHARED), 10000, { poolPorts: pool.connect() }), 50005000);
});

test("each call of a recursion that waits keeps its own data", async () => {
  assert.equal(await run(self(SHARED, 1), 20), 210);
  assert.equal(await run(self(SHARED, 1), 20, { poolPorts: pool.connect() }), 210);
});

test("a cycle of calls needs a shared clone, and none of its OVIs may be non-reentrant", async () => {
  for (const other of [SHARED, PREALLOCATED]) {
    for (const cycle of [pair(SHARED, other), pair(other, SHARED)]) {
      assert.deepEqual(cycle.errors, []);
      assert.equal(await run(cycle, 9), 45);
    }
  }
  assert.match(self().errors[0].motivo, /not reentrant/);
  assert.match(self(PREALLOCATED).errors[0].motivo, /shared-clone/);
  assert.match(pair(SHARED, undefined).errors[0].motivo, /"b.ovi" calls itself.*not reentrant/);
  assert.match(pair(PREALLOCATED, PREALLOCATED).errors[0].motivo, /shared-clone/);
});

/** Counts its calls in an uninitialized shift register and adds the count to `n`; its error out says where a bad format was. */
const counter = (execution) =>
  buildOVI(CAT, (b) => {
    b.node("n", "control", { type: "i32" });
    b.loop("w", "while-loop");
    b.shiftRegister("sr", "w");
    b.node("next", "increment", null, "w");
    b.node("true", "bool-const", { value: true }, "w");
    b.node("plus", "add");
    b.node("count", "indicator", { type: "i32" });
    b.wire("sr.left.value", "next.x");
    b.wire("next.result", "sr.right.value");
    b.wire("true.result", "w:stop.stop");
    b.wire("sr.right.result", "plus.a");
    b.wire("n.result", "plus.b");
    b.wire("plus.result", "count.value");
    b.connector(["n"], ["count"]);
    b.execution(execution);
  });

test("a call takes the clone released last, with the state it was left in, also in the next Run", async () => {
  const cat = callerCatalog({ "counter.ovi": counter(SHARED) });
  const caller = buildOVI(cat, (b) => {
    b.node("first", "subvi", { vi: "counter.ovi" });
    b.node("second", "subvi", { vi: "counter.ovi" });
    b.node("sum", "indicator", { type: "i32" });
    b.wire("first.indicator_1", "second.control_1");
    b.wire("second.indicator_1", "sum.value");
  });
  const compiled = compilar(caller.g, cat);
  const estado = {};
  const sums = [];
  for (let turn = 0; turn < 3; turn++) sums.push(Object.values(await ejecutar(compiled, {}, { estado }))[0]);
  // LabVIEW's counts: 1 and 2, then 3 and 4, then 5 and 6.
  assert.deepEqual(sums, [3, 7, 11]);
});

test("a recursion that branches has more calls waiting at once than the module has clumps", async () => {
  const LEVELS = 9;
  let expected = 0;
  for (let n = 1; n <= LEVELS; n++) expected = 2 * expected + n;
  const tree = load("tree.ovi", { "tree.ovi": { ovi: recursive("tree.ovi", SHARED, 1, true), callee: "tree.ovi" } });
  assert.equal(await run(tree, LEVELS), expected);
  for (let turn = 0; turn < 5; turn++) assert.equal(await run(tree, LEVELS, { poolPorts: pool.connect() }), expected);
});

/** Gives its input a millisecond later: one for all its callers. */
const slow = buildOVI(CAT, (b) => {
  b.node("n", "control", { type: "i32" });
  b.node("one", "const", { value: 1, type: "u32" });
  b.node("wait", "wait-ms");
  b.node("out", "indicator", { type: "i32" });
  b.wire("one.result", "wait.ms");
  b.wire("n.result", "out.value");
  b.connector(["n"], ["out"]);
});

/** Calls the OVI `callee` and adds to what it gives its own input, which was there before the wait. */
const through = (callee) =>
  buildOVI(callerCatalog({ [callee]: slow }), (b) => {
    b.node("n", "control", { type: "i32" });
    b.node("call", "subvi", { vi: callee });
    b.node("plus", "add");
    b.node("out", "indicator", { type: "i32" });
    b.wire("n.result", "call.control_1");
    b.wire("call.indicator_1", "plus.a");
    b.wire("n.result", "plus.b");
    b.wire("plus.result", "out.value");
    b.connector(["n"], ["out"]);
    b.execution(SHARED);
  });

/** An OVI that calls each of `callees` in turn, the first with 1 and each with what the one before gave. */
const chain = (callees, library) =>
  buildOVI(callerCatalog(library), (b) => {
    b.node("n", "const", { value: 1, type: "i32" });
    callees.forEach((callee, index) => {
      b.node(`call${index}`, "subvi", { vi: callee });
      b.wire(index ? `call${index - 1}.indicator_1` : "n.result", `call${index}.control_1`);
    });
    b.node("last", "indicator", { type: "i32" });
    b.wire(`call${callees.length - 1}.indicator_1`, "last.value");
  });

test("a non-reentrant OVI that a clone calls runs on the module's own data, not on that clone's", async () => {
  const library = { "slow.ovi": slow, "through.ovi": through("slow.ovi") };
  const files = Object.fromEntries(Object.entries(library).map(([name, ovi]) => [name, { ovi, callee: name === "through.ovi" ? "slow.ovi" : undefined }]));
  const compiledChain = (callees) => {
    const top = chain(callees, library);
    const texts = new Map([...Object.entries(files).map(([name, { ovi }]) => [name, JSON.stringify(escribir(ovi.g, callerCatalog(library)))]), ["top.ovi", JSON.stringify(escribir(top.g, callerCatalog(library)))]]);
    const { ovis } = loadHierarchy("top.ovi", CAT, { resolvePath: (_caller, relative) => relative, loadOVI: (key, cat) => (texts.has(key) ? leer(texts.get(key), cat) : null) });
    return compilar(ovis.get("top.ovi").g, ovis.get("top.ovi").cat);
  };
  // The frames that are the module's: the caller's, which waits twice, and slow.ovi's, whoever its first caller is. With slow.ovi's in the clone, a call from
  // outside it wrote over the first words of the memory, the scheduler's.
  const directly = compiledChain(["slow.ovi", "slow.ovi"]);
  const both = compiledChain(["through.ovi", "slow.ovi"]);
  assert.equal(both.frames.length, directly.frames.length);
  for (const options of [{}, { poolPorts: pool.connect() }]) assert.deepEqual(Object.values(await ejecutar(both, {}, options)), [2]);
});

test("a Run aborted while clones wait leaves them free for the next one", async () => {
  const WAIT_MS = 200; // each level waits it at the same time as the next, so all of them are waiting when the Run is aborted
  const sum = self(SHARED, WAIT_MS);
  const compiled = compilar(sum.top.g, sum.top.cat);
  const control = sum.top.g.nodos.find((node) => node.tipo === "control");
  for (const onPool of [false, true]) {
    const estado = {};
    const options = () => ({ estado, ...(onPool && { poolPorts: pool.connect() }) });
    await assert.rejects(ejecutar(compiled, { [control.id]: 50 }, { ...options(), senal: AbortSignal.timeout(WAIT_MS / 2) }), (error) => error.abortado);
    for (let turn = 0; turn < 2; turn++) assert.deepEqual(Object.values(await ejecutar(compiled, { [control.id]: 6 }, options())), [21]);
  }
});
