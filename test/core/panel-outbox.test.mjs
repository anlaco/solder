// The panel's outbox (DT-126 §6): the module gathers what changed on the panel and the host reads it in one go. What a
// Run reports must be what the walk in JavaScript reported: a value written twice between two passes once, a chart every
// write its history still holds, oldest first, and every type a panel shows, on both engines.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createVirtualHost } from "../../core/runtime/scheduler.mjs";
import { PATH_KIND } from "../../core/model/paths.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const ENGINES = ["v8", "wasmtime"];
const DATA_PATH = { kind: PATH_KIND.ABSOLUTE, components: ["C", "data", "run.txt"] };

/** A For Loop of `count` iterations writing its `i`, as a double, into a waveform chart of `historyLength` points and into a numeric indicator. */
function loopIntoChart(count, historyLength) {
  return buildOVI(CAT, (b) => {
    b.loop("loop", "for-loop");
    b.node("count", "const", { value: count, type: "i32" });
    b.wire("count.result", "loop:N.count");
    b.node("toDouble", "to-double-precision-float", null, "loop");
    b.wire("loop:i.i", "toDouble.number");
    b.node("chart", "waveform-chart", { historyLength }, "loop");
    b.wire("toDouble.result", "chart.value");
    b.node("last", "indicator", { type: "number" }, "loop");
    b.wire("toDouble.result", "last.value");
  });
}

/**
 * Runs `ovi` on `engine` and gives every value reported, by node, in order. On the virtual host a loop yields its turn
 * by the iterations it ran, never by the real clock (DT-124), so a loop of a few iterations runs in one turn whatever
 * the load of the machine (rule 6), and no pass over the panel falls between its writes.
 */
async function reportedValues(ovi, engine, values = {}) {
  const compiled = compilar(ovi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const reported = {};
  const written = await ejecutar(compiled, values, { engine, host: createVirtualHost(), alEscribir: (node, value) => (reported[node] ??= []).push(value) });
  return { reported, written };
}

for (const engine of ENGINES) {
  test(`${engine}: a chart written past its history between two passes reports the points its history still holds, oldest first`, async () => {
    const ovi = loopIntoChart(10, 4);
    const { reported } = await reportedValues(ovi, engine);
    assert.deepEqual(reported[ovi.id.chart], [6, 7, 8, 9]);
  });

  test(`${engine}: an indicator written several times between two passes is reported once, with its last value`, async () => {
    const ovi = loopIntoChart(3, 1024);
    const { reported } = await reportedValues(ovi, engine);
    assert.deepEqual(reported[ovi.id.last], [2]);
    assert.deepEqual(reported[ovi.id.chart], [0, 1, 2], "and a chart with room reports every write");
  });

  // The history the user sees outlives the Run in the window, which adds to it what each Run reports (found trying 0.18 by hand:
  // a second Run drew the first one's points again).
  test(`${engine}: a second Run of an OVI kept in memory reports its own writes, not the last Run's`, async () => {
    const ovi = loopIntoChart(3, 1024);
    const compiled = compilar(ovi.g, CAT);
    const estado = {};
    for (const run of [1, 2, 3]) {
      const reported = {};
      await ejecutar(compiled, {}, { engine, estado, host: createVirtualHost(), alEscribir: (node, value) => (reported[node] ??= []).push(value) });
      assert.deepEqual([reported[ovi.id.chart], reported[ovi.id.last]], [[0, 1, 2], [2]], `Run ${run}`);
    }
  });

  test(`${engine}: an indicator the diagram does not reach in a Run is not reported with the last Run's value`, async () => {
    const ovi = buildOVI(CAT, (b) => {
      b.loop("loop", "for-loop");
      b.node("count", "control", { type: "i32" });
      b.wire("count.result", "loop:N.count");
      b.node("toDouble", "to-double-precision-float", null, "loop");
      b.wire("loop:i.i", "toDouble.number");
      b.node("last", "indicator", { type: "number" }, "loop");
      b.wire("toDouble.result", "last.value");
    });
    const compiled = compilar(ovi.g, CAT);
    assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
    const estado = {};
    const reports = [];
    for (const count of [3, 0]) await ejecutar(compiled, { [ovi.id.count]: count }, { engine, estado, host: createVirtualHost(), alEscribir: (node, value) => reports.push(value) });
    assert.deepEqual(reports, [2]);
  });

  test(`${engine}: strings, 2D arrays, wide integers, Booleans and paths come out of the outbox as the panel shows them`, async () => {
    const ovi = buildOVI(CAT, (b) => {
      b.node("text", "str-control");
      b.node("textOut", "str-indicator");
      b.wire("text.result", "textOut.value");
      b.node("matrix", "arr-control", { type: { array: "i32", dims: 2 } });
      b.node("matrixOut", "arr-indicator", { type: { array: "i32", dims: 2 } });
      b.wire("matrix.result", "matrixOut.value");
      b.node("wide", "control", { type: "u64" });
      b.node("wideOut", "indicator", { type: "u64" });
      b.wire("wide.result", "wideOut.value");
      b.node("flag", "bool-control");
      b.node("flagOut", "bool-indicator");
      b.wire("flag.result", "flagOut.value");
      b.node("path", "path-control");
      b.node("pathOut", "path-indicator");
      b.wire("path.result", "pathOut.value");
    });
    const inputs = { [ovi.id.text]: "añ\u00ff", [ovi.id.matrix]: [[1, 2, 3], [4, 5, 6]], [ovi.id.wide]: 2n ** 64n - 1n, [ovi.id.flag]: true, [ovi.id.path]: DATA_PATH };
    const { written } = await reportedValues(ovi, engine, inputs);
    assert.equal(written[ovi.id.textOut], "añ\u00ff");
    assert.deepEqual(written[ovi.id.matrixOut], [[1, 2, 3], [4, 5, 6]]);
    assert.equal(written[ovi.id.wideOut], 2n ** 64n - 1n);
    assert.equal(written[ovi.id.flagOut], true);
    assert.deepEqual(written[ovi.id.pathOut], DATA_PATH);
  });
}
