// References to OVIs (DT-181): Static OVI Reference, Open OVI Reference, Close Reference and Call By Reference. What each case gives was
// measured in LabVIEW 2026 Q3 for Linux on 2026-12-31 (labview-captures/reports/2026-12-31-ovi-references.md), unless the test says otherwise.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutable, tipos } from "../../core/model/graph.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI, callerCatalog } from "../helpers.mjs";
import { FOLDER, I32, NO_ERROR, REENTRANT, callee, collector, connectorOf, counter, load, numbers, pathOf, program, sequence } from "./ovi-reference-programs.mjs";

const pool = createNodePool(4);
after(() => pool.close());

test("a strict static reference is called, and an input left unwired takes the OVI's default", async () => {
  // Which default an unwired input takes when the type's differs is not measured in LabVIEW.
  const run = program({ "counter.ovi": counter() }, (b) => {
    const s = sequence(b, connectorOf(counter()));
    const reference = s.static("counter.ovi");
    s.call(reference, 5, "first");
    s.call(reference, null, "second");
    s.end();
  });
  assert.deepEqual(await run(), { first: 5, second: 6, error: NO_ERROR });
});

test("references to a non-reentrant OVI share its state; each reference to a reentrant one has a clone of its own, new in each Run", async () => {
  for (const [execution, expected] of [[undefined, [[1, 2, 3], [4, 5, 6]]], [REENTRANT.shared, [[1, 1, 2], [1, 1, 2]]], [REENTRANT.preallocated, [[1, 1, 2], [1, 1, 2]]]]) {
    for (const options of [undefined, ...(execution ? [8] : [])]) {
      const run = program({ "counter.ovi": counter(execution) }, (b) => {
        const s = sequence(b, connectorOf(counter()));
        const [one, other] = [s.open("counter.ovi", { options }), s.open("counter.ovi", { options })];
        s.call(one, 1, "r1");
        s.call(other, 1, "r2");
        s.call(one, 1, "r3");
        s.end();
      });
      for (const counts of expected) {
        const results = await run();
        assert.deepEqual(results.error, NO_ERROR);
        assert.deepEqual(numbers(results, ["r1", "r2", "r3"]), counts);
      }
    }
  }
});

test("a clone that another reference used begins again, its strings too", async () => {
  // Unverified in LabVIEW: what is measured is that the references of the next Run begin again.
  const run = program({ "collector.ovi": collector(REENTRANT.shared) }, (b) => {
    const s = sequence(b, connectorOf(collector()));
    const one = s.open("collector.ovi");
    s.call(one, "a", "r1");
    s.call(one, "b", "r2");
    s.close(one);
    const other = s.open("collector.ovi");
    s.call(other, "c", "r3");
    s.end();
  });
  for (let turn = 0; turn < 3; turn++) assert.deepEqual(await run(), { r1: "a", r2: "ab", r3: "c", error: NO_ERROR });
});

test("a direct call and the references to a non-reentrant OVI are to the same one", async () => {
  // As LabVIEW's, whose non-reentrant VI is one for all its callers.
  const run = program({ "counter.ovi": counter() }, (b) => {
    const s = sequence(b, connectorOf(counter()));
    s.call(s.static("counter.ovi"), 5, "byReference");
    b.node("direct", "subvi", { vi: `${FOLDER}counter.ovi` });
    b.node("shown", "indicator", I32);
    b.wire("call1.terminal-1", "direct.control_1");
    b.wire("direct.indicator_1", "shown.value");
    s.end();
  });
  assert.deepEqual(await run(), { byReference: 5, shown: 10, error: NO_ERROR });
});

/** Adds `a` to the control `memory` (7 as saved), which is not on the connector, and leaves the sum in it by a local. */
const localCounter = (execution) =>
  callee(["a"], ["count"], (b) => {
    b.node("a", "control", I32);
    b.node("memory", "control", { type: "i32", value: 7 });
    b.node("next", "add");
    b.node("count", "indicator", I32);
    b.node("write", "local-variable", { link: b.nodeName("memory"), write: true });
    b.wire("memory.result", "next.a");
    b.wire("a.result", "next.b");
    b.wire("next.result", "count.value");
    b.wire("next.result", "write.value");
  }, execution);

/** The same with a string, "-" as saved. */
const localCollector = (execution) =>
  callee(["text"], ["all"], (b) => {
    b.node("text", "str-control");
    b.node("memory", "str-control", { value: "-" });
    b.node("joined", "concatenate-strings");
    b.node("all", "str-indicator");
    b.node("write", "local-variable", { link: b.nodeName("memory"), write: true });
    b.wire("memory.result", "joined.string-0");
    b.wire("text.result", "joined.string-1");
    b.wire("joined.concatenated-string", "all.value");
    b.wire("joined.concatenated-string", "write.value");
  }, execution);

test("a clone that another reference used has its controls as they were saved, whatever a local left in them", async () => {
  // Unverified in LabVIEW, as the test of the registers above.
  for (const [make, values, expected] of [[localCounter, [1, 1, 1], [8, 9, 8]], [localCollector, ["a", "b", "c"], ["-a", "-ab", "-c"]]]) {
    const run = program({ "local.ovi": make(REENTRANT.shared) }, (b) => {
      const s = sequence(b, connectorOf(make()));
      const one = s.open("local.ovi");
      s.call(one, values[0], "r1");
      s.call(one, values[1], "r2");
      s.close(one);
      s.call(s.open("local.ovi"), values[2], "r3");
      s.end();
    });
    for (let turn = 0; turn < 2; turn++) assert.deepEqual(numbers(await run(), ["r1", "r2", "r3"]), expected);
  }
});

test("a connector whose keys a file has in another order is the same connector", async () => {
  const { refnum, connector: { pattern, terminals } } = connectorOf(counter());
  const reordered = { connector: { terminals: terminals.map(({ type, ...rest }) => ({ type, ...rest })), pattern }, refnum };
  const run = program({ "counter.ovi": counter() }, (b) => {
    const s = sequence(b, reordered);
    s.call(s.static("counter.ovi"), 5, "r");
    s.end();
  });
  assert.deepEqual(await run(), { r: 5, error: NO_ERROR });
});

/** The error of a program whose sequence is `steps(s)`. */
async function errorOf(files, steps) {
  const run = program(files, (b) => {
    const s = sequence(b, connectorOf(counter()));
    steps(s);
    s.end();
  });
  return run();
}

test("Open OVI Reference's errors", async () => {
  const files = { "counter.ovi": counter(), "collector.ovi": collector() };
  const opened = async (...open) => (await errorOf(files, (s) => { s.call(s.static("counter.ovi"), 1, "x"); s.static("collector.ovi"); s.call(s.open(...open), 1, "r"); }));
  const failed = async (...open) => {
    const { error, r } = await opened(...open);
    assert.equal(r, 0);
    return [error.code, error.source];
  };
  const about = (what, name) => `Open OVI Reference in top.ovi<APPEND>\n${what}: <b>${name}</b>`;
  // Error 7 and 1004 say more than LabVIEW's: an OVI that exists may not be part of the program.
  const [missing, missingSource] = await failed("nothing.ovi");
  assert.equal(missing, 7);
  assert.match(missingSource, /^Open OVI Reference in top\.ovi<APPEND>\n[^]*OVI Path: <b>\/program\/nothing\.ovi<\/b>$/);
  assert.deepEqual(await failed("collector.ovi"), [1031, about("OVI Path", "/program/collector.ovi")]);
  assert.deepEqual(await failed("counter.ovi", { options: 8 }), [1096, about("OVI Path", "/program/counter.ovi")]);
  assert.equal((await failed("nothing.ovi", { byName: true }))[0], 1004);
  assert.deepEqual((await opened("counter.ovi", { byName: true })).error, NO_ERROR);
  // LabVIEW takes an option it does not know as if it were not there.
  assert.deepEqual((await opened("counter.ovi", { options: 0x237 })).error, NO_ERROR);
});

test("a reference that is closed names nothing; a static one goes on", async () => {
  const files = { "counter.ovi": counter() };
  const closedTwice = await errorOf(files, (s) => { const reference = s.open("counter.ovi"); s.call(reference, 1, "r"); s.close(reference); s.close(reference); });
  assert.deepEqual(closedTwice, { r: 1, error: { status: true, code: 1026, source: "Close Reference in top.ovi" } });
  const called = await errorOf(files, (s) => { const reference = s.open("counter.ovi"); s.close(reference); s.call(reference, 1, "r"); });
  assert.deepEqual(called, { r: 0, error: { status: true, code: 1026, source: "Call By Reference in top.ovi" } });
  const isStatic = await errorOf(files, (s) => { const reference = s.static("counter.ovi"); s.close(reference); s.call(reference, 1, "r"); });
  assert.deepEqual(isStatic, { r: 1, error: NO_ERROR });
});

test("a call with an error in is not made and passes it on", async () => {
  const { r, error } = await errorOf({ "counter.ovi": counter() }, (s) => { const reference = s.static("counter.ovi"); s.open("nothing.ovi"); s.call(reference, 1, "r"); });
  assert.deepEqual([r, error.code], [0, 7]);
});

/** sum(n) = n > 0 ? n + the sum of n - 1, called by a reference it opens to itself. */
const sumByReference = (execution) => {
  const type = connectorOf(counter());
  return callee(["n"], ["sum"], (b) => {
    b.node("n", "control", I32);
    b.node("positive", "greater-than-0");
    b.node("turns", "boolean-to-0-1");
    b.loop("f", "for-loop");
    b.shiftRegister("sr", "f");
    b.node("zero", "const", { value: 0, ...I32 });
    b.node("less", "decrement", null, "f");
    b.node("path", "path-constant", pathOf("sum.ovi"), "f");
    b.node("type", "refnum-constant", { type }, "f");
    b.node("open", "open-ovi-reference", null, "f");
    b.node("call", "call-by-reference", { type }, "f");
    b.node("close", "close-reference", null, "f");
    b.node("plus", "add", null, "f");
    b.node("sum", "indicator", I32);
    b.wire("n.result", "positive.x");
    b.wire("positive.result", "turns.boolean");
    b.wire("turns.result", "f:N.count");
    b.wire("zero.result", "sr.left.init");
    b.wire("n.result", "less.x");
    b.wire("path.result", "open.ovi-path");
    b.wire("type.result", "open.type-specifier");
    b.wire("open.ovi-reference", "call.reference");
    b.wire("open.error-out", "call.error-in");
    b.wire("less.result", "call.terminal-0");
    b.wire("call.reference-out", "close.reference");
    b.wire("n.result", "plus.a");
    b.wire("call.terminal-1", "plus.b");
    b.wire("plus.result", "sr.right.value");
    b.wire("sr.right.result", "sum.value");
  }, { ...execution, "automatic-errors": false });
};

test("a reentrant OVI calls itself by references that it opens and closes", async () => {
  for (const execution of Object.values(REENTRANT)) {
    const run = program({ "sum.ovi": sumByReference(execution) }, (b) => {
      const s = sequence(b, connectorOf(counter()));
      s.call(s.static("sum.ovi"), 100, "sum");
      s.end();
    });
    assert.deepEqual(await run(), { sum: 5050, error: NO_ERROR });
    assert.deepEqual(await run({ poolPorts: pool.connect() }), { sum: 5050, error: NO_ERROR });
  }
});

test("the OVI that runs calls itself by reference when it is reentrant", async () => {
  // Unverified in LabVIEW: it follows from each reference to a reentrant OVI having its own clone (measured).
  for (const [execution, expected] of [[REENTRANT.shared, 10], [REENTRANT.preallocated, 10], [undefined, 4]]) {
    const top = `${FOLDER}sum.ovi`;
    const { g, cat } = load(top, { [top]: sumByReference(execution) });
    const compiled = compilar(g, cat, { name: "sum.ovi", key: top });
    const control = g.nodos.find((node) => node.tipo === "control");
    assert.deepEqual(Object.values(await ejecutar(compiled, { [control.id]: 4 })), [expected]); // 4 alone: the inner call is error 1000
  }
});

test("a call that would wait for itself for ever is error 1000 instead", async () => {
  // Unverified in LabVIEW: only that it ends was seen.
  const run = program({ "sum.ovi": sumByReference() }, (b) => {
    const s = sequence(b, connectorOf(counter()));
    s.call(s.static("sum.ovi"), 3, "sum");
    s.end();
  });
  // The inner call fails and gives 0, so the outer one gives n alone.
  assert.deepEqual(await run(), { sum: 3, error: NO_ERROR });
});

test("two calls at once by one reference take turns, and by two references to a reentrant OVI they do not mix", async () => {
  // Unverified in LabVIEW that one reference takes turns: it follows from its one clone.
  const TURNS = 20;
  const run = program({ "counter.ovi": counter(REENTRANT.shared, 0) }, (b) => {
    const type = connectorOf(counter());
    b.node("reference", "static-ovi-reference", { vi: `${FOLDER}counter.ovi`, strict: true });
    for (let branch = 0; branch < 4; branch++) {
      b.node(`turns${branch}`, "const", { value: TURNS, ...I32 });
      b.loop(`f${branch}`, "for-loop");
      b.node(`call${branch}`, "call-by-reference", { type }, `f${branch}`);
      b.node(`last${branch}`, "indicator", I32);
      b.wire(`turns${branch}.result`, `f${branch}:N.count`);
      b.wire("reference.reference", `call${branch}.reference`);
      b.shiftRegister(`sr${branch}`, `f${branch}`);
      b.wire(`turns${branch}.result`, `sr${branch}.left.init`);
      b.wire(`call${branch}.terminal-1`, `sr${branch}.right.value`);
      b.wire(`sr${branch}.right.result`, `last${branch}.value`);
    }
  });
  for (let turn = 0; turn < 5; turn++) {
    const last = Object.values(await run({ poolPorts: pool.connect() }));
    assert.equal(Math.max(...last), 4 * TURNS); // one counter saw every call, each alone
  }
});

test("Call By Reference needs a strict reference, and a static one an OVI", () => {
  const type = connectorOf(counter());
  const files = { "/program/counter.ovi": counter() };
  const cat = callerCatalog(files);
  const wired = (config) => buildOVI(cat, (b) => {
    b.node("reference", "static-ovi-reference", config);
    b.node("call", "call-by-reference", { type });
    b.wire("reference.reference", "call.reference");
  }).g;
  const whole = (g) => ejecutable(g, cat, tipos(g, cat));
  assert.ok(whole(wired({ vi: "/program/counter.ovi", strict: true })));
  const loose = wired({ vi: "/program/counter.ovi", strict: false });
  assert.equal(whole(loose), false);
  assert.match([...tipos(loose, cat).cables.values()][0].roto, /must be a strict OVI reference/);
  assert.match(compilar(buildOVI(cat, (b) => b.node("reference", "static-ovi-reference")).g, cat).errores[0].motivo, /not currently linked/);
});
