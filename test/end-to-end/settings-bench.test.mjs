// Settings Bench (examples/settings-bench) is a producer/consumer whose messages carry a variant (DT-147): one event case handles
// three controls of different types, and the settings of a test and its result travel as attributes. What it shows is what the
// README's table says (examples/README.md §5).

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
import { variantLines } from "../../editor/src/front-panel/variant-text.mjs";
import { CAT, RAIZ } from "../helpers.mjs";

const EXAMPLE = path.join(RAIZ, "examples/settings-bench/Settings Bench.ovi");
/** A run that has not ended by then never will. */
const RUN_LIMIT_MS = 30_000;

const pool = createNodePool(4);
after(() => pool.close());
const MODES = [
  { name: "on one thread", options: () => ({}) },
  { name: "on a pool of threads", options: () => ({ poolPorts: pool.connect() }) },
];

const textOf = (variant) => variantLines(variant).map((line) => line.text).join("\n");

/**
 * Runs the example while an operator does `steps` in order, each `{ when(panel), control, value }` as soon as the panel is as its
 * `when` wants. Returns the texts of each indicator, in the order they were shown.
 */
async function operate(steps, mode) {
  const g = leer(readFileSync(EXAMPLE, "utf8"), CAT);
  const compiled = compilar(g, CAT, { name: path.basename(EXAMPLE) });
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  const labelOf = new Map(g.nodos.map((node) => [node.id, node.label?.text]));
  const inbox = createControlInbox();
  const panel = { Log: [], Changes: [], "Last change": [], Result: [], released: [] };
  const waiting = [...steps];
  const lookAtPanel = () => {
    while (waiting.length && waiting[0].when(panel)) {
      const { control, value } = waiting.shift();
      inbox.write(compiled.controles.find(({ nodo }) => labelOf.get(nodo) === control).nodo, value);
    }
  };
  lookAtPanel();
  const values = Object.fromEntries(compiled.controles.map((control) => [control.nodo, startValue(g.nodos.find((node) => node.id === control.nodo))]));
  await ejecutar(compiled, values, {
    inbox,
    alEscribir: (nodeId, value) => {
      const label = labelOf.get(nodeId);
      panel[label].push(typeof value === "object" ? textOf(value) : value);
      lookAtPanel();
    },
    alSoltar: (nodeId) => panel.released.push(labelOf.get(nodeId)),
    senal: AbortSignal.timeout(RUN_LIMIT_MS),
    ...mode.options(),
  });
  assert.equal(waiting.length, 0, "the operator did every step");
  return panel;
}

const atOnce = () => true;
const changesAre = (count) => (panel) => panel.Changes.at(-1) === count;
const logHas = (lines) => (panel) => (panel.Log.at(-1) ?? "").split("\n").length - 1 === lines;
const resultText = (mean, cycles, operator) => `${mean}\n\n2 Attribute(s):\n'cycles' -> ${cycles}\n'operator' -> "${operator}"`;

for (const mode of MODES) {
  test(`Settings Bench shows each change with its own type and tests with the settings it was sent ${mode.name}`, async () => {
    const panel = await operate([
      { when: atOnce, control: "Test", value: true },
      { when: logHas(1), control: "Target (bar)", value: 42.5 },
      { when: changesAre(1), control: "Cycles", value: 4 },
      { when: changesAre(2), control: "Operator", value: "Eve" },
      { when: changesAre(3), control: "Test", value: true },
      { when: logHas(2), control: "Stop", value: true },
    ], mode);
    assert.deepEqual(panel["Last change"], ["42.500E+0", "4", '"Eve"']);
    assert.deepEqual(panel.Result, [resultText("60.500E+0", 3, "Ana"), resultText("43.250E+0", 4, "Eve")]);
    assert.equal(panel.Log.at(-1), "Ana: 3 cycles at 60.0 bar, mean 60.500 bar\nEve: 4 cycles at 42.5 bar, mean 43.250 bar\nMade safe\n");
    assert.equal(panel.Changes.at(-1), 3);
    assert.deepEqual(panel.released, ["Test", "Test", "Stop"], "each button comes back up once its case has read it");
  });
}
