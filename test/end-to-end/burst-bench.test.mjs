// Burst Bench (examples/burst-bench) is a producer/consumer with events: an Event Structure turns what the operator does into
// commands, and a queue hands them to the loop that does the test. The operator here acts when the log or the chart says so, as
// a person would, and the log and the chart are those of the same VI in LabVIEW 2026 Q3 (examples/README.md §4).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { startValue } from "../../core/model/control-values.ts";
import { leer } from "../../core/model/ovi-format.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { createControlInbox } from "../../core/runtime/panel-inbox-writer.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, RAIZ } from "../helpers.mjs";

const EXAMPLE = path.join(RAIZ, "examples/burst-bench/Burst Bench.ovi");
/** A run that has not ended by then never will. */
const RUN_LIMIT_MS = 30_000;
const PANEL_CLOSE = { event: "panel-close?", scope: "this-ovi" };

const pool = createNodePool(4);
after(() => pool.close());
const MODES = [
  { name: "on one thread", options: () => ({}) },
  { name: "on a pool of threads", options: () => ({ poolPorts: pool.connect() }) },
];

/**
 * Runs the example while an operator does `steps` in order, each `{ when(panel), act(operator) }` as soon as the panel (the
 * last `log` and the `chart`'s points) is as its `when` wants. Returns the panel, each value of the LED, and whether the window was let close.
 */
async function operate(steps, mode) {
  const g = leer(readFileSync(EXAMPLE, "utf8"), CAT);
  const compiled = compilar(g, CAT, { name: path.basename(EXAMPLE) });
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  const labelOf = new Map(g.nodos.map((node) => [node.id, node.label?.text]));
  const controlNamed = (label) => compiled.controles.find((control) => labelOf.get(control.nodo) === label).nodo;
  const inbox = createControlInbox();
  const operator = {
    press: (button) => inbox.write(controlNamed(button), true),
    type: (value) => inbox.write(controlNamed("Target (bar)"), value),
    closeWindow: () => inbox.raise(PANEL_CLOSE),
  };
  const panel = { log: "", chart: [], burst: [], closed: false };
  const waiting = [...steps];
  const lookAtPanel = () => {
    while (waiting.length && waiting[0].when(panel)) waiting.shift().act(operator);
  };
  const show = { Log: (text) => (panel.log = text), "Pressure (bar)": (bar) => panel.chart.push(bar), Burst: (on) => panel.burst.push(on) };
  const values = Object.fromEntries(compiled.controles.map((control) => [control.nodo, startValue(g.nodos.find((node) => node.id === control.nodo))]));
  // The first step is done before anything is shown.
  lookAtPanel();
  await ejecutar(compiled, values, {
    inbox,
    alEscribir: (nodeId, value) => {
      show[labelOf.get(nodeId)]?.(value);
      lookAtPanel();
    },
    onMayClose: () => (panel.closed = true),
    senal: AbortSignal.timeout(RUN_LIMIT_MS),
    ...mode.options(),
  });
  assert.equal(waiting.length, 0, "the operator did every step");
  return panel;
}

const atOnce = () => true;
const logEnds = (line) => (panel) => panel.log.endsWith(`${line}\n`);
const pressureReaches = (bar) => (panel) => panel.chart.at(-1) === bar;
const linesOf = (panel) => panel.log.split("\n").slice(0, -1);
/** 0, 5, 10… up to `bar`, a point every 50 ms. */
const rampTo = (bar) => Array.from({ length: bar / 5 + 1 }, (_, step) => step * 5);

for (const mode of MODES) {
  test(`Burst Bench holds a hose at its target and bursts it at 75 bar, as LabVIEW does ${mode.name}`, async () => {
    const panel = await operate([
      { when: atOnce, act: (operator) => operator.press("Test") },
      { when: logEnds("Holding 60 bar"), act: (operator) => operator.press("Vent") },
      { when: logEnds("Vented"), act: (operator) => (operator.type(90), operator.press("Test")) },
      { when: logEnds("Burst at 75 bar"), act: (operator) => operator.press("Stop") },
    ], mode);
    assert.deepEqual(linesOf(panel), ["Test to 60 bar", "Holding 60 bar", "Vented", "Target +30 bar", "Test to 90 bar", "Burst at 75 bar", "Made safe"]);
    // Vented, the target's change and the end are a point of 0 each; the burst drops from 70 to 0.
    assert.deepEqual(panel.chart, [...rampTo(60), 0, 0, ...rampTo(70), 0, 0]);
    assert.deepEqual(panel.burst.filter(Boolean).length, 1, "the LED is lit by the burst alone");
  });

  test(`Burst Bench vents a hose under pressure before it ends, and keeps its window meanwhile ${mode.name}`, async () => {
    const panel = await operate([
      { when: atOnce, act: (operator) => operator.press("Test") },
      { when: pressureReaches(20), act: (operator) => operator.press("Vent") },
      { when: logEnds("Vented"), act: (operator) => operator.press("Test") },
      { when: (shown) => logEnds("Test to 60 bar")(shown) && pressureReaches(20)(shown), act: (operator) => operator.closeWindow() },
    ], mode);
    assert.deepEqual(linesOf(panel), ["Test to 60 bar", "Vented", "Test to 60 bar", "Made safe"]);
    assert.equal(panel.chart.at(-1), 0, "no pressure is left");
    assert.equal(panel.closed, false, "Discard? keeps the window");
  });
}
