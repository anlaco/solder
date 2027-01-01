// Whatever the editor saves, the reader opens. From 0.17.0 to 0.18.1 the check of a file against its schema (DT-132) refused
// diagrams that the editor makes: a cluster type with an element whose label is no identifier ("Target (bar)", or none), the row
// count of an unwired Bundle, a case whose selector is still empty, and a wire to a terminal whose name begins with a digit. The files were whole; they could not be opened.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { conectar, crearEstructura, crearNodo, fijarConfig, fijarMarcos, nuevo } from "../../core/model/graph.ts";
import { escribir, leer } from "../../core/model/ovi-format.ts";
import { followWiredClusters } from "../../core/model/wired-clusters.ts";
import { CAT, RAIZ } from "../helpers.mjs";

/** Labels a user gives an element: with spaces and signs, starting with a digit, accented, long, repeated or none at all. */
const LABELS = ["Target (bar)", "2nd", "Presión", "a.b", "x".repeat(80), "", ""];
const AWKWARD_CLUSTER = { cluster: LABELS.map((name) => ({ name, type: "number" })) };
const AWKWARD_VALUE = LABELS.map((_, index) => index + 0.5);

const savedText = (g) => JSON.stringify(escribir(g, CAT));

/** Saves `g`, opens it and saves it again: the same file. Returns what was opened. */
function reopened(g, what) {
  const text = savedText(g);
  let opened;
  assert.doesNotThrow(() => (opened = leer(text, CAT)), what);
  assert.equal(savedText(opened), text, `${what}: the same file`);
  return opened;
}

function withNode(g, block, config) {
  const created = crearNodo(g, CAT, block, 100, 100);
  return { g: config ? fijarConfig(created.g, created.id, config) : created.g, id: created.id };
}

test("a cluster type keeps the names of its elements, whatever they are, with its value", () => {
  for (const [block, config] of [
    ["cluster-indicator", { type: AWKWARD_CLUSTER, value: AWKWARD_VALUE }],
    ["arr-const", { type: { array: AWKWARD_CLUSTER }, value: [AWKWARD_VALUE, AWKWARD_VALUE] }],
    ["unbundle", { type: AWKWARD_CLUSTER }],
  ]) {
    const { g, id } = withNode(nuevo(), block, config);
    const [node] = reopened(g, block).nodos;
    assert.deepEqual(node.config.type, config.type, block);
    if (config.value) assert.deepEqual(node.config.value, config.value, block);
    assert.ok(id);
  }
});

test("an unwired Bundle keeps the rows it was stretched to, and only a Property Node has a list of them", () => {
  const { g } = withNode(nuevo(), "bundle", { rows: 5 });
  assert.equal(reopened(g, "bundle").nodos[0].config.rows, 5);
  for (const [block, rows] of [["bundle", []], ["bundle", 0], ["property-node", 3], ["add", 2]]) {
    const file = escribir(withNode(nuevo(), "bundle", { rows: 2 }).g, CAT);
    Object.assign(file["block-diagram"].nodes[0], { type: block, config: { rows } });
    assert.throws(() => leer(JSON.stringify(file), CAT), /rows|must be/, `${block} with ${JSON.stringify(rows)}`);
  }
});

test("a case whose selector is still empty is saved and opened, and the OVI does not run", () => {
  const { g, id } = crearEstructura(nuevo(), CAT, "case-structure", 100, 100, 200, 100);
  const [first, second] = g.nodos.find((node) => node.id === id).config.marcos;
  const unfinished = fijarMarcos(g, CAT, id, [first, second, { ...second, valores: [] }]);
  const opened = reopened(unfinished, "case-structure");
  assert.deepEqual(opened.nodos.find((node) => node.tipo === "case-structure").config.marcos[2].valores, []);
  assert.ok(compilar(opened, CAT).errores?.length, "an unfinished case is an error of the diagram, not of the file");
});

/** Blocks never placed by themselves: the parts of a structure or of a Feedback Node, and the region a context help draws with its own size. */
const PARTS = new Set([
  "context-region",
  "loop-iteration", "loop-condition", "loop-count", "tunnel-in", "tunnel-out", "shift-register-left", "shift-register-right",
  "feedback-store", "event-timeout", "event-registration", "event-data-node", "event-filter-node", "case-selector", "case-tunnel-out",
]);

const placedAlone = (block) => (CAT.bloque(block).estructura ? crearEstructura(nuevo(), CAT, block, 100, 100, 200, 100) : withNode(nuevo(), block));

test("every terminal of the catalog can be the end of a wire", () => {
  // Write Delimited Spreadsheet's 2d-data and 1d-data begin with a digit: a file with either wired did not open.
  const { pattern } = JSON.parse(readFileSync(path.join(RAIZ, "docs/schema/qvi.schema.json"), "utf8")).$defs.endpoint;
  const refused = Object.keys(CAT.datos.blocks).flatMap((block) => {
    const { in: inputs, out: outputs } = CAT.puertos({ id: "node", tipo: block, x: 0, y: 0, config: {} });
    return [...inputs, ...outputs].map((port) => `node.${port.name}`).filter((end) => !new RegExp(pattern, "u").test(end)).map((end) => `${block}: ${end}`);
  });
  assert.deepEqual(refused, []);
});

test("every block opens again after it is placed, and after a cluster with awkward names is wired to it", () => {
  let wiredBlocks = 0;
  for (const block of Object.keys(CAT.datos.blocks).filter((name) => !PARTS.has(name))) {
    const placed = placedAlone(block);
    reopened(placed.g, block);
    const source = withNode(placed.g, "cluster-constant", { type: AWKWARD_CLUSTER, value: AWKWARD_VALUE });
    for (const port of CAT.puertos(source.g.nodos.find((node) => node.id === placed.id)).in) {
      const wired = conectar(source.g, CAT, { nodo: source.id, puerto: "result", dir: "out" }, { nodo: placed.id, puerto: port.name, dir: "in" });
      if (wired.motivo) continue;
      wiredBlocks += 1;
      reopened(followWiredClusters(wired.g, CAT), `${block}.${port.name}`);
    }
  }
  assert.ok(wiredBlocks > 20, `${wiredBlocks} inputs took the cluster`);
});
