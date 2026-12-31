// Diagrams with a Static OVI Reference and a node that takes its terminals, built as a user does, for the tests of the references to OVIs
// (ovi-reference-nodes.test.mjs) and of the asynchronous calls (asynchronous-call-nodes.test.mjs).

import assert from "node:assert/strict";

import * as Gr from "../../core/model/graph.ts";
import * as Q from "../../core/model/ovi-format.ts";
import { followWiredClusters } from "../../core/model/wired-clusters.ts";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import { buildHierarchy } from "../../editor/src/window/hierarchy-client.mjs";
import { CAT, INV, buildOVI } from "../helpers.mjs";

const BACKGROUND = { tipo: "fondo" };
export const contextOf = (cat) => D.contexto(cat, D.glifosPorBloque(INV), ".", (text) => [...text].length * 6);
export const CTX = contextOf(CAT);

/** The controls and the indicator with their labels, which the builder does not give. */
const LABELS = { control_1: "left", control_2: "right", indicator_1: "result" };
const labelled = (g) => ({ ...g, nodos: g.nodos.map((node) => (node.name in LABELS ? { ...node, label: { text: LABELS[node.name] } } : node)) });

/** `left` op `right` = `result`, on cells 11, 5 and 3 of the pane unless `cells` says otherwise. */
const operation = (block, cells = [11, 5, 3]) => labelled(buildOVI(CAT, (b) => {
  b.node("left", "control", { type: "i32", value: 0 });
  b.node("right", "control", { type: "i32", value: 0 });
  b.node("op", block);
  b.node("result", "indicator", { type: "i32" });
  b.wire("left.result", "op.a");
  b.wire("right.result", "op.b");
  b.wire("op.result", "result.value");
  b.connector([{ name: "left", cell: cells[0] }, { name: "right", cell: cells[1] }], [{ name: "result", cell: cells[2] }]);
}).g);
export const textOf = (g) => Q.aTexto(g, CAT);
export const TEXTS = { "/p/add.ovi": textOf(operation("add")), "/p/subtract.ovi": textOf(operation("sub")), "/p/turned.ovi": textOf(operation("add", [5, 11, 0])) };

/** The diagram `g` of /p/main.ovi with what it calls, as the window has it. */
export const inHierarchy = (g, texts = TEXTS) => buildHierarchy({ rootKey: "/p/main.ovi", rootGraph: g, texts, baseCatalog: CAT, readOVI: Q.leer });

export const placedOn = (d, ctx, block, at) => ED.pulsar(ED.moverA(ED.coger(d, block), ctx, at), ctx, BACKGROUND, at);
export const only = (g, block) => g.nodos.find((node) => node.tipo === block);

/** A static reference to `path` and a node of type `call`, a Call By Reference, on a diagram, and the catalog that knows the OVI. */
export function referenceAndCall(path = "add.ovi", strict = true, texts = TEXTS, call = "call-by-reference") {
  let d = placedOn(ED.inicial(), CTX, "static-ovi-reference", { x: 60, y: 100 });
  d = placedOn(d, CTX, call, { x: 260, y: 100 });
  const g = Gr.fijarConfig(d.g, only(d.g, "static-ovi-reference").id, { vi: path, ...(strict && { strict: true }) });
  const { catalog, errors } = inHierarchy(g, texts);
  return { d: { ...d, g }, cat: catalog, ctx: contextOf(catalog), errors, source: only(g, "static-ovi-reference").id, call: only(g, call).id };
}

/** As the window settles an edit. */
export const settled = (d, { cat, ctx }) => ({ ...d, g: followWiredClusters(d.g, cat, ED.terminalPlacer(ctx, d.g)) });
export const wired = (scene, from, fromPort, to, toPort, d = scene.d) => {
  const made = Gr.conectar(d.g, scene.cat, { nodo: from, puerto: fromPort, dir: "out" }, { nodo: to, puerto: toPort, dir: "in" });
  assert.ok(!made.motivo, made.motivo);
  return settled({ ...d, g: made.g }, scene);
};
/** The scene with the reference wired to the call. */
export const withReferenceWired = (scene) => ({ ...scene, d: wired(scene, scene.source, "reference", scene.call, "reference") });
export const labelsOf = (cat, g, id, dir) => cat.puertos(g.nodos.find((node) => node.id === id))[dir].map((port) => port.label);

/** The scene with a constant wired to `left` and another to `right`. */
export function withInputsWired(scene) {
  let { d } = scene;
  for (const [index, y] of [[0, 200], [1, 240]]) {
    d = placedOn(d, scene.ctx, "num-const", { x: 60, y });
    const { id } = d.g.nodos.at(-1);
    d = { ...d, g: Gr.fijarConfig(d.g, id, { type: "i32", value: 7 - 2 * index }) };
    d = wired(scene, id, "result", scene.call, `terminal-${index}`, d);
  }
  return { ...scene, d };
}

// ——— Menus ———

export const menuOn = (d, id, port = null) => ED.abrirMenu(d, D.menuDe(d.g.nodos.find((node) => node.id === id), port, d.g, false, CAT), id, 0, 0, port);

/** The rows of the open menu: each with a line before it when it has one. */
export function rowsOf(d, ctx) {
  const html = D.menuContextual(INV, { ...d.menu, x: 0, y: 0 }, ED.marcados(d, ctx), ctx.medir, ED.variantes(d, ctx));
  return [...html.matchAll(/(<div class="separador-menu"[^>]*><\/div>)?<div class="item-menu([^"]*)" data-id="([^"]+)"[^>]*><span class="texto-menu"[^>]*>([^<]*)</g)].map(([, line, classes, , label]) => ({ label: line ? `| ${label}` : label, greyed: /hueco|desactivado/.test(classes) }));
}
export const labels = (rows) => rows.map(({ label }) => label);
export const greyed = (rows, label) => rows.find((row) => row.label.replace("| ", "") === label).greyed;
