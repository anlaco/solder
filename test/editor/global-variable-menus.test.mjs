// The right-click menu of the Global Variable (DT-116 §9). Its rows, their order and their greying come from
// labview-captures/reports/2026-11-29-global-variable-behavior.md Q8 (local evidence, never committed); what the report
// did not measure is marked in global-variable-menus.mjs.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.mjs";
import { DBL } from "../../core/model/types.mjs";
import { GLOBAL_KIND } from "../../core/model/global-variable.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as H from "../../editor/src/block-diagram/undo-history.mjs";
import * as GVM from "../../editor/src/block-diagram/global-variable-menus.mjs";
import { CAT, INV, buildOVI, callerCatalog } from "../helpers.mjs";

const ROOT = "context.global-variable";

/** A global whose DBL controls have the labels `labels`. */
function globalWith(labels) {
  const global = buildOVI(CAT, (b) => labels.forEach((_, index) => b.node(`o${index}`, "control", { type: DBL })));
  const labelOf = new Map(labels.map((label, index) => [global.id[`o${index}`], label]));
  const nodos = global.g.nodos.map((node) => (labelOf.has(node.id) ? { ...node, label: { text: labelOf.get(node.id) } } : node));
  return { ...global, g: { ...global.g, nodos, vi: { kind: GLOBAL_KIND } } };
}

const GLOBAL_CAT = callerCatalog({ "G.ovi": globalWith(["Numeric", "bravo", "Text 2", "Count"]) });
const CTX = D.contexto(GLOBAL_CAT, D.glifosPorBloque(INV), ",");
const nodeOf = (g, id) => g.nodos.find((candidate) => candidate.id === id);
const boxOf = (g, id) => D.caja(nodeOf(g, id), CTX, undefined, g);
const centreX = (g, id) => boxOf(g, id).x + boxOf(g, id).ancho / 2;

/** A diagram with one Global Variable at (200, 100) of `global`, item `item`, writing or reading. */
function diagramWith({ global = "G.ovi", item = "Numeric", write = true } = {}) {
  const made = Gr.crearNodo(Gr.nuevo(), GLOBAL_CAT, "global-variable", 200, 100);
  return { g: Gr.fijarConfig(made.g, made.id, { global, item, write }), nodeId: made.id };
}

const openMenu = (d, nodeId) => ED.abrirMenu(d, D.menuDe(nodeOf(d.g, nodeId), null, d.g, false, GLOBAL_CAT), nodeId, 5, 6, null);
const menuOf = (diagram) => openMenu({ ...ED.inicial(), g: diagram.g }, diagram.nodeId);

function menuRows(d, parent = d.menu.raiz) {
  const drawing = D.menuContextual(INV, { ...d.menu, x: 0, y: 0 }, ED.marcados(d, CTX), (text) => text.length * 6, ED.variantes(d, CTX));
  const menu = drawing.split('<div class="menu-contextual"').find((part) => part.includes(`data-menu="${parent}"`));
  return [...menu.matchAll(/(<div class="separador-menu"[^>]*><\/div>)?<div class="item-menu([^"]*)" data-id="([^"]+)"[^>]*><span class="texto-menu"[^>]*>([^<]*)</g)].map((m) => ({
    id: m[3], label: m[4].replaceAll("&amp;", "&"), greyed: /hueco|desactivado/.test(m[2]), separated: !!m[1], checked: /marcado/.test(m[2]),
  }));
}
const hover = (d, ...ids) => ids.reduce((menu, id) => ED.sobreMenu(menu, id, true), d);
const shown = (rows) => rows.flatMap((row) => (row.separated ? ["---", row.label] : [row.label]));
const greyed = (rows) => rows.filter((row) => row.greyed).map((row) => row.label);
const run = (d, row) => ED.orden(d, `${ROOT}.${row}`, CTX);

test("the right-click menu of a Global Variable has LabVIEW's rows in order, for write, read and no global", () => {
  const top = ["Visible Items", "Find", "Select Item"];
  const fromHelp = ["Help", "Examples", "Description and Tip...", "---", "Add Breakpoint"];
  const tail = ["---", "Replace", "---", "Relink To SubOVI", "Open Front Panel", "Show OVI Hierarchy", "Explore...", "---", "Remove and Rewire", "---", "Properties"];
  const write = menuOf(diagramWith());
  assert.equal(write.menu.raiz, ROOT);
  assert.deepEqual(shown(menuRows(write)), [...top, "Change To Read", ...fromHelp, "---", "Numeric Palette", "Create", ...tail]);
  assert.deepEqual(shown(menuRows(menuOf(diagramWith({ write: false })))), [...top, "Change To Write", ...fromHelp, "---", "Numeric Palette", "Create", ...tail]);
  assert.deepEqual(greyed(menuRows(write)), ["Find", "Help", "Examples", "Description and Tip...", "Numeric Palette", "Replace", "Relink To SubOVI", "Show OVI Hierarchy", "Explore...", "Properties"]);
  for (const hole of menuRows(write).filter((row) => row.greyed)) assert.match(INV.explicacion(INV.resolver(hole.id)).solder, /^Missing: /, hole.label);
  const create = menuRows(hover(write, `${ROOT}.create`), `${ROOT}.create`);
  assert.deepEqual(shown(create), ["Constant", "Control", "Indicator", "Channel Writer...", "---", "All Controls and Indicators", "All Constants"]);

  // Unbound (measured): Find and Select Item greyed, no palette row, Create takes its separator.
  const unbound = menuOf(diagramWith({ global: null, item: null }));
  assert.deepEqual(shown(menuRows(unbound)), [...top, "Change To Read", ...fromHelp, "---", "Create", ...tail]);
  assert.ok(greyed(menuRows(unbound)).includes("Select Item"));
  assert.deepEqual(greyed(menuRows(hover(unbound, `${ROOT}.create`), `${ROOT}.create`)).slice(0, 3), ["Constant", "Control", "Indicator"]);
});

test("Visible Items Label shows the node's label and hides it again", () => {
  const diagram = diagramWith();
  const shownLabel = run(hover(menuOf(diagram), `${ROOT}.visible-items`), "visible-items.label");
  assert.deepEqual(nodeOf(shownLabel.g, diagram.nodeId).label, { text: "G.ovi" }, "the global's file name (look report Q6)");
  const hiddenAgain = run(hover(openMenu(shownLabel, diagram.nodeId), `${ROOT}.visible-items`), "visible-items.label");
  assert.equal(nodeOf(hiddenAgain.g, diagram.nodeId).label, undefined);
  const unbound = diagramWith({ global: null, item: null });
  assert.deepEqual(nodeOf(run(menuOf(unbound), "visible-items.label").g, unbound.nodeId).label, { text: "Global 1" });
});

test("Select Item lists the global's items by character code, ticks the linked one and relinks about the centre", () => {
  const diagram = diagramWith();
  const open = hover(menuOf(diagram), `${ROOT}.select-item`);
  const rows = menuRows(open, `${ROOT}.select-item`);
  assert.deepEqual(rows.map((row) => row.label), ["Count", "Numeric", "Text 2", "bravo"], "stage 1 Q2");
  assert.deepEqual(rows.filter((row) => row.checked).map((row) => row.label), ["Numeric"]);
  const centreBefore = centreX(diagram.g, diagram.nodeId);
  const chosen = ED.orden(open, `${ROOT}.select-item.Count`, CTX);
  assert.equal(nodeOf(chosen.g, diagram.nodeId).config.item, "Count", "linked by label (DT-116 §2)");
  assert.notEqual(boxOf(chosen.g, diagram.nodeId).ancho, boxOf(diagram.g, diagram.nodeId).ancho);
  assert.ok(Math.abs(centreX(chosen.g, diagram.nodeId) - centreBefore) <= 0.5);
  const history = H.registrar(H.registrar(H.nuevo(Gr.nuevo()), diagram.g), chosen.g);
  assert.equal(H.deshacer(history).g, diagram.g, "one step of undo");
  assert.equal(ED.orden(open, `${ROOT}.select-item.nothing`, CTX).g, open.g, "an item the global lacks changes nothing");
});

test("Change To Read and Change To Write flip the direction and leave the wire", () => {
  let diagram = diagramWith();
  const constant = Gr.crearNodo(diagram.g, GLOBAL_CAT, "num-const", 100, 100);
  const wired = Gr.conectar(constant.g, GLOBAL_CAT, { nodo: constant.id, puerto: "result", dir: "out" }, { nodo: diagram.nodeId, puerto: "value", dir: "in" });
  assert.equal(wired.motivo, undefined);
  diagram = { ...diagram, g: wired.g };
  const read = run(menuOf(diagram), "change-to-read");
  assert.equal(nodeOf(read.g, diagram.nodeId).config.write, false);
  assert.deepEqual(read.g.cables, diagram.g.cables);
  assert.ok(Gr.tipos(read.g, GLOBAL_CAT).cables.get(read.g.cables[0].id).roto, "broken, as LabVIEW does (stage 1 Q7)");
  const written = run(openMenu(read, diagram.nodeId), "change-to-read");
  assert.equal(nodeOf(written.g, diagram.nodeId).config.write, true);
  assert.ok(!Gr.tipos(written.g, GLOBAL_CAT).cables.get(written.g.cables[0].id).roto);
});

test("Create Constant, Control and Indicator on a Global Variable make the object, wired beside it", () => {
  const write = diagramWith();
  const constant = run(hover(menuOf(write), `${ROOT}.create`), "create.constant");
  assert.equal(constant.g.cables.length, 1, "a constant wired to the writing node");
  const wire = constant.g.cables[0];
  assert.equal(wire.a.nodo, write.nodeId);
  assert.ok(boxOf(constant.g, wire.de.nodo).x + boxOf(constant.g, wire.de.nodo).ancho <= boxOf(constant.g, write.nodeId).x, "to its left");
  const read = diagramWith({ write: false });
  const indicator = run(hover(menuOf(read), `${ROOT}.create`), "create.indicator");
  const made = nodeOf(indicator.g, indicator.g.cables[0].a.nodo);
  assert.equal(indicator.g.cables[0].de.nodo, read.nodeId);
  assert.equal(made.label?.text, "Numeric", "named after the item (unverified: as a local's)");
});

test("Open Front Panel asks the window for the global's front panel", () => {
  const diagram = diagramWith();
  const open = menuOf(diagram);
  assert.deepEqual(GVM.windowRequest(open, `${ROOT}.open-front-panel`), { kind: "open-global", node: diagram.nodeId });
  assert.equal(GVM.windowRequest(open, `${ROOT}.find`), null);
});

test("Remove and Rewire removes the node, its wire and a wired constant", () => {
  const write = diagramWith();
  const withConstant = run(hover(menuOf(write), `${ROOT}.create`), "create.constant");
  const removed = run(openMenu(withConstant, write.nodeId), "remove-and-rewire");
  assert.deepEqual([removed.g.nodos.length, removed.g.cables.length], [0, 0]);
});
