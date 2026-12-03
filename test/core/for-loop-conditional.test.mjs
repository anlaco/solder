// The For Loop's conditional terminal (DT-118), as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-03-for-loop-conditional-run.md, local evidence never committed): the loop turns
// min(N, each auto-indexed input's length, the first iteration whose condition stops) times; the condition is read at
// the end of each iteration, so the iteration that stops runs; N ≤ 0 runs nothing.

import assert from "node:assert/strict";
import { test } from "node:test";
import Ajv2020 from "ajv/dist/2020.js";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import * as Gr from "../../core/model/graph.mjs";
import { aTexto, leer } from "../../core/model/qvi-format.mjs";
import { CAT, buildOVI, leer as readJson } from "../helpers.mjs";

/**
 * A For Loop of N `count` (or unwired for null), stopped when i ≥ `threshold` (Stop if True; Continue if True with
 * `continueIfTrue`, the condition then i < threshold), with i auto-indexed out (`turns`), i through a Last Value
 * tunnel (`lastI`) and a shift register counting from 0 (`count`). `indexed` adds an auto-indexed input of that length.
 */
function conditionalLoop({ count, threshold, continueIfTrue = false, indexed = null }) {
  return buildOVI(CAT, (b) => {
    b.loop("loop", "for-loop");
    b.conditional("loop");
    if (count !== null) {
      b.node("n", "const", { value: count, type: "i32" });
      b.wire("n.result", "loop:N.count");
    }
    if (indexed !== null) {
      b.node("input", "arr-const", { type: { array: "i32" }, value: Array(indexed).fill(0) });
      b.node("use", "increment", null, "loop");
      b.wire("input.result", "use.x");
    }
    b.node("threshold", "const", { value: threshold, type: "i32" });
    b.node("compare", continueIfTrue ? "less" : "greater-or-equal", null, "loop");
    b.wire("loop:i.i", "compare.x");
    b.wire("threshold.result", "compare.y");
    b.wire("compare.result", "loop:stop.stop");
    b.node("turns", "arr-indicator", { type: { array: "i32" } });
    b.wire("loop:i.i", "turns.value");
    b.tunnel("last", "loop", "out");
    b.wire("loop:i.i", "last.x");
    b.node("lastI", "indicator", { type: "i32" });
    b.wire("last.y", "lastI.value");
    b.shiftRegister("counter", "loop");
    b.node("zero", "const", { value: 0, type: "i32" });
    b.node("plus", "increment", null, "loop");
    b.wire("zero.result", "counter.left.init");
    b.wire("counter.left.value", "plus.x");
    b.wire("plus.result", "counter.right.value");
    b.node("countOut", "indicator", { type: "i32" });
    b.wire("counter.right.result", "countOut.value");
  });
}

async function run(ovi) {
  const compiled = compilar(ovi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const written = await ejecutar(compiled, {});
  return { turns: written[ovi.id.turns], lastI: written[ovi.id.lastI], count: written[ovi.id.countOut] };
}

test("N = 10 stopped when i ≥ 3 turns four times: the iteration that stops runs (Q1)", async () => {
  assert.deepEqual(await run(conditionalLoop({ count: 10, threshold: 3 })), { turns: [0, 1, 2, 3], lastI: 3, count: 4 });
});

test("the loop ends at N when the condition does not stop it first (Q1)", async () => {
  assert.deepEqual(await run(conditionalLoop({ count: 3, threshold: 3 })), { turns: [0, 1, 2], lastI: 2, count: 3 });
  assert.deepEqual(await run(conditionalLoop({ count: 2, threshold: 100 })), { turns: [0, 1], lastI: 1, count: 2 });
});

test("a condition true at once turns once, and N ≤ 0 turns none: Last Value gives the default (Q2, Q3, Q8)", async () => {
  assert.deepEqual(await run(conditionalLoop({ count: 10, threshold: 0 })), { turns: [0], lastI: 0, count: 1 });
  assert.deepEqual(await run(conditionalLoop({ count: 0, threshold: 0 })), { turns: [], lastI: 0, count: 0 });
  assert.deepEqual(await run(conditionalLoop({ count: -5, threshold: 0 })), { turns: [], lastI: 0, count: 0 });
});

test("an auto-indexed input bounds the loop with N and the condition, whichever ends first (Q6)", async () => {
  assert.deepEqual((await run(conditionalLoop({ count: null, threshold: 2, indexed: 5 }))).turns, [0, 1, 2]);
  assert.deepEqual((await run(conditionalLoop({ count: null, threshold: 100, indexed: 5 }))).turns, [0, 1, 2, 3, 4]);
  assert.deepEqual((await run(conditionalLoop({ count: 2, threshold: 100, indexed: 5 }))).turns, [0, 1]);
  assert.deepEqual((await run(conditionalLoop({ count: null, threshold: 100, indexed: 0 }))).turns, []);
});

test("Continue if True keeps turning while the condition is TRUE (Q4)", async () => {
  const continuing = (count, threshold) => {
    const ovi = conditionalLoop({ count, threshold, continueIfTrue: true });
    const terminal = ovi.id["loop:stop"];
    return { ...ovi, g: Gr.fijarConfig(ovi.g, terminal, { mode: "continue-if-true" }) };
  };
  assert.deepEqual((await run(continuing(10, 3))).turns, [0, 1, 2, 3], "i < 3 continues through i = 3");
  assert.deepEqual((await run(continuing(2, 3))).turns, [0, 1]);
});

/** The compiler's errors for `ovi`, by their text. */
const errorsOf = (ovi) => (compilar(ovi.g, CAT).errores ?? []).map((error) => error.motivo);

test("an unwired conditional terminal and an unwired N with no indexing input break the loop with LabVIEW's words (Q5, Q7)", () => {
  const unwiredCondition = buildOVI(CAT, (b) => {
    b.loop("loop", "for-loop");
    b.conditional("loop");
    b.node("n", "const", { value: 3, type: "i32" });
    b.wire("n.result", "loop:N.count");
  });
  assert.deepEqual(errorsOf(unwiredCondition), ["For Loop: Conditional terminal is not wired"]);
  const unwiredCount = buildOVI(CAT, (b) => {
    b.loop("loop", "for-loop");
    b.conditional("loop");
    b.node("stop", "bool-const", { value: false });
    b.wire("stop.result", "loop:stop.stop");
  });
  assert.deepEqual(errorsOf(unwiredCount), ["For Loop: N is not wired, and there are no indexing inputs."]);
});

test("removing the conditional terminal takes its wire with it, and the loop runs to N again", async () => {
  const ovi = conditionalLoop({ count: 4, threshold: 0 });
  const without = { ...ovi, g: Gr.setConditionalTerminal(ovi.g, CAT, ovi.id.loop, false) };
  assert.equal(Gr.conditionalTerminalOf(without.g, ovi.id.loop), undefined);
  assert.ok(!without.g.cables.some((wire) => wire.a.nodo === ovi.id["loop:stop"]));
  assert.deepEqual((await run(without)).turns, [0, 1, 2, 3]);
});

test("an .ovi keeps a For Loop's conditional terminal, its mode and its wire, valid against the schema", async () => {
  const ovi = conditionalLoop({ count: 10, threshold: 3 });
  const terminal = ovi.id["loop:stop"];
  const text = aTexto(Gr.fijarConfig(ovi.g, terminal, { mode: "continue-if-true" }), CAT);
  const validate = new Ajv2020({ allErrors: true, strict: false }).compile(readJson("docs/schema/qvi.schema.json"));
  assert.ok(validate(JSON.parse(text)), JSON.stringify(validate.errors));
  const loop = JSON.parse(text)["block-diagram"].structures[0];
  assert.deepEqual([loop.conditional, loop["condition-mode"]], [true, "continue-if-true"]);
  const reread = leer(text, CAT);
  assert.ok(Gr.conditionalTerminalOf(reread, reread.nodos.find((node) => node.tipo === "for-loop").id));
  assert.equal(aTexto(reread, CAT), text);
});
