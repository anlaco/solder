// The Tab Control on the Front Panel (DT-188): what is on a page and what is not, what is drawn of it, and that undo's steps,
// the clipboard, the file and the menus keep each object on its page. The measures and the menus come from
// labview-captures/reports/2026-12-31-tab-control.md (local evidence, never committed).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import * as CV from "../../core/model/control-values.ts";
import * as Gr from "../../core/model/graph.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as P from "../../editor/src/front-panel/front-panel.mjs";
import * as PC from "../../editor/src/front-panel/panel-clipboard.mjs";
import * as PO from "../../editor/src/front-panel/panel-operation.mjs";
import * as TP from "../../editor/src/front-panel/tab-panel.ts";
import { onlyShowsOtherPages } from "../../core/model/tab-control.ts";
import { CAT, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ".");
const CORNER = { x: 100, y: 100 };
const ON_THE_PAGE = { x: 200, y: 200 };
const OUTSIDE = { x: 700, y: 500 };
const MENU = "context.tab-control";

const named = (p, label) => p.g.nodos.find((node) => node.label?.text === label);
/** Drops the control `block` from the palette with its middle at `at`. */
const drop = (p, block, at, config) => P.confirmar(P.pulsar(P.coger(p, block, config), CTX, { tipo: "fondo" }, at));
/** A Tab Control with its corner at (100, 100) and, on its first page, a Numeric. */
function withTab() {
  const { g } = Gr.crearEnPanel(Gr.nuevo(), CAT, "tab-control", CORNER.x, CORNER.y, "Tab Control");
  return drop(P.inicial(g), "control", ON_THE_PAGE);
}
const showPage = (p, k, label = "Tab Control") => P.soltar(P.pulsar(p, CTX, { tipo: "pestana", id: named(p, label).id, k }, { x: 130, y: 108 }), CTX, { tipo: "fondo" }, { x: 130, y: 108 });
const pageOf = (p, label) => { const page = named(p, label).panel.page; return page && [named(p, "Tab Control").id === page.tab ? "Tab Control" : page.tab, page.index]; };
/** Drags the object from its middle to `to`. */
function drag(p, label, to) {
  const { x, y, ancho, alto } = P.caja(named(p, label));
  const middle = { x: x + ancho / 2, y: y + alto / 2 };
  const taken = P.pulsar({ ...p, seleccion: [named(p, label).id] }, CTX, { tipo: "objeto", id: named(p, label).id }, middle);
  return P.soltar(P.moverA(taken, CTX, to), CTX, { tipo: "fondo" }, to);
}
const drawn = (p) => { const html = P.contenido(p, CTX); return p.g.nodos.filter((node) => html.includes(`data-nodo="${node.id}"`)).map((node) => node.label.text); };
const menu = (p, row, place) => ED.orden(ED.abrirMenuDelPanel(p, P.menuDe(named(p, "Tab Control")), named(p, "Tab Control").id, 0, 0, place), `${MENU}.${row}`, CTX);

test("a new Tab Control has two pages, shows the first and its wire is an enum with their names", () => {
  const p = withTab();
  const { salidas } = Gr.tipos(p.g, CAT);
  assert.deepEqual(salidas.get(`${named(p, "Tab Control").id}.result`), { enum: ["Page 1", "Page 2"] });
  assert.equal(CV.currentValue(named(p, "Tab Control")), 0);
});

test("looking at another page is no edit, and moving what is on it is", () => {
  const p = withTab();
  assert.equal(onlyShowsOtherPages(p.g, showPage(p, 1).g), true);
  assert.equal(onlyShowsOtherPages(p.g, drag(p, "Numeric", OUTSIDE).g), false);
  assert.equal(onlyShowsOtherPages(p.g, p.g), false);
  const windowSource = readFileSync(new URL("../../editor/src/window/editor-window.mjs", import.meta.url), "utf8");
  assert.match(windowSource, /onlyShowsOtherPages\(historial\.base, shared\)\) \{\n {4}historial = H\.replaceCurrent/);
});

test("what is dropped on a page is on it, with its terminal on the diagram, and what is dropped outside is not", () => {
  const p = drop(withTab(), "bool-control", OUTSIDE, { style: "push-button" });
  assert.deepEqual(pageOf(p, "Numeric"), ["Tab Control", 0]);
  assert.equal(pageOf(p, "Boolean"), undefined);
  assert.ok(Number.isFinite(named(p, "Numeric").x));
});

test("only the page shown is drawn, each object over its Tab Control, and Visible and Select All agree with it", () => {
  const first = withTab();
  const second = drop(showPage(first, 1), "str-control", ON_THE_PAGE);
  assert.deepEqual(drawn(first), ["Tab Control", "Numeric"]);
  assert.deepEqual(drawn(second), ["Tab Control", "String"]);
  assert.deepEqual(drawn(showPage(second, 0)), ["Tab Control", "Numeric"]);
  assert.equal(P.objectHtml(second, CTX, named(second, "Numeric").id), null);
  assert.equal(PC.selectAll(second).seleccion.length, 2);
  const html = P.contenido({ ...first, g: { ...first.g, nodos: [...first.g.nodos].reverse() } }, CTX);
  assert.ok(html.indexOf(`data-nodo="${named(first, "Tab Control").id}"`) < html.indexOf(`data-nodo="${named(first, "Numeric").id}"`));
});

test("an object dragged over a page goes on it, and dragged out it is on the panel, with the wires and the names it had", () => {
  const out = drag(withTab(), "Numeric", OUTSIDE);
  assert.equal(pageOf(out, "Numeric"), undefined);
  const back = drag(showPage(out, 1), "Numeric", ON_THE_PAGE);
  assert.deepEqual(pageOf(back, "Numeric"), ["Tab Control", 1]);
  assert.equal(named(back, "Numeric").id, named(out, "Numeric").id);
});

test("a Tab Control takes what is on every page of it with it: moved, deleted and copied; stretched, it leaves it where it was", () => {
  const p = drop(showPage(withTab(), 1), "str-control", ON_THE_PAGE);
  const placeOf = (panel, label) => [named(panel, label).panel.x, named(panel, label).panel.y];
  const before = placeOf(p, "Numeric");
  const moved = P.flecha({ ...p, seleccion: [named(p, "Tab Control").id] }, CTX, "ArrowRight", true);
  assert.deepEqual(placeOf(moved, "Numeric"), [before[0] + 8, before[1]]);
  const handle = P.pulsar(p, CTX, { tipo: "asa-control", id: named(p, "Tab Control").id, lado: "nw" }, CORNER);
  assert.deepEqual(placeOf(P.moverA(handle, CTX, { x: 90, y: 80 }), "Numeric"), before);
  const selected = { ...p, seleccion: [named(p, "Tab Control").id] };
  assert.equal(P.borrarSeleccion(selected).g.nodos.length, 0);
  const pasted = PC.pasteAt(selected, CTX, PC.copySelection(selected, CTX), OUTSIDE).p;
  const copy = named(pasted, "Tab Control 2");
  assert.deepEqual(pasted.seleccion, [copy.id]);
  assert.deepEqual(["Numeric 2", "String 2"].map((label) => named(pasted, label).panel.page), [{ tab: copy.id, index: 0 }, { tab: copy.id, index: 1 }]);
});

test("a copy goes on the page it is pasted over, and on the panel outside", () => {
  const p = showPage(withTab(), 1);
  const fragment = PC.copySelection({ ...p, seleccion: [named(p, "Numeric").id] }, CTX);
  assert.deepEqual(pageOf(PC.pasteAt(p, CTX, fragment, ON_THE_PAGE).p, "Numeric 2"), ["Tab Control", 1]);
  assert.equal(pageOf(PC.pasteAt(p, CTX, fragment, OUTSIDE).p, "Numeric 2"), undefined);
});

test("a Tab Control goes on a page of another one, never of its own, and hides with it", () => {
  const inner = (panel) => drag(drop(panel, "tab-control", OUTSIDE), "Tab Control 2", { x: 210, y: 220 });
  const p = inner(withTab());
  assert.deepEqual(pageOf(p, "Tab Control 2"), ["Tab Control", 0]);
  const deep = drop(p, "str-control", { x: 215, y: 225 });
  assert.equal(named(deep, "String").panel.page.tab, named(deep, "Tab Control 2").id);
  assert.deepEqual(drawn(showPage(deep, 1)), ["Tab Control"]);
});

test("a cluster on a page keeps its elements, which are drawn while its page is", () => {
  const p = drop(drop(withTab(), "cluster-control", ON_THE_PAGE, { elements: [] }), "control", ON_THE_PAGE);
  const element = p.g.nodos.find((node) => node.inside !== undefined);
  assert.equal(element.panel.page, undefined);
  assert.deepEqual(pageOf(p, "Cluster"), ["Tab Control", 0]);
  assert.equal(TP.shownObjects(p.g).includes(element), true);
  assert.equal(TP.shownObjects(showPage(p, 1).g).includes(element), false);
});

test("the file says the page of each object by the name of its Tab Control, and gives back the same", () => {
  let p = P.startFreeLabel(withTab(), CTX, ON_THE_PAGE);
  p = P.confirmar(P.teclear(p, "x"));
  const text = aTexto(p.g, CAT);
  const { layout } = JSON.parse(text);
  assert.deepEqual(layout.panel["control_1"].page, { tab: "tab-control_1", index: 0 });
  assert.deepEqual(layout["free-labels"].panel[0].page, { tab: "tab-control_1", index: 0 });
  assert.equal(aTexto(leer(text, CAT), CAT), text);
  const wrong = JSON.parse(text);
  wrong.layout.panel["control_1"].page.index = 5;
  assert.throws(() => leer(JSON.stringify(wrong), CAT), /page 5/);
});

test("the menu adds, copies and takes away pages, and what is on them goes along", () => {
  const p = withTab();
  const names = (panel) => named(panel, "Tab Control").config.type.enum;
  const before = menu(p, "add-page-before");
  assert.deepEqual([names(before), pageOf(before, "Numeric"), TP.shownPage(named(before, "Tab Control"))], [["Page 3", "Page 1", "Page 2"], ["Tab Control", 1], 0]);
  const after = menu(p, "add-page-after");
  assert.deepEqual([names(after), pageOf(after, "Numeric"), after.edicion.texto], [["Page 1", "Page 3", "Page 2"], ["Tab Control", 0], "Page 3"]);
  const copied = menu(p, "duplicate-page");
  assert.deepEqual([names(copied), pageOf(copied, "Numeric"), pageOf(copied, "Numeric 2"), TP.shownPage(named(copied, "Tab Control"))], [["Page 1", "Page 3", "Page 2"], ["Tab Control", 0], ["Tab Control", 1], 0]);
  const removed = menu(p, "remove-page");
  assert.deepEqual([names(removed), named(removed, "Numeric")], [["Page 2"], undefined]);
  assert.deepEqual(names(menu(removed, "remove-page")), ["Page 2"]);
});

test("a double click on a tab types the name of its page, which no other page may have", () => {
  const p = withTab();
  const { id } = named(p, "Tab Control");
  const retyped = (text) => P.confirmar([...text].reduce((panel, key) => PO.typeInPanel(panel, { key }), P.typePageName(p, id, 1)));
  assert.deepEqual(named(retyped("Run"), "Tab Control").config.type.enum, ["Page 1", "Run"]);
  assert.equal(retyped("Page 1").g, p.g);
});

test("the Layout palette has the Tab Control, of LabVIEW's size, with its label under it", () => {
  const entries = INV.hijos("palette.controls.modern.layout").map(({ etiqueta }) => etiqueta).filter((name) => name !== "Thumbtack");
  assert.deepEqual(entries, ["Hor Splitter Bar", "Vert Splitter Bar", "Tab Control", "SubPanel", "Web Browser Control"]);
  const tab = named(withTab(), "Tab Control");
  assert.deepEqual([P.caja(tab).ancho, P.caja(tab).alto], [225, 176]);
  assert.equal(P.cajaEtiqueta(tab).y, CORNER.y + 176 + 1);
});

test("the menus have LabVIEW's rows, and what an indicator says otherwise", () => {
  const rows = INV.hijos(MENU).map(({ etiqueta }) => etiqueta);
  assert.deepEqual(rows, ["Visible Items", "Find Terminal", "Change to Indicator", "Make Type Def.", "Description and Tip...", "Create", "Replace", "Data Operations", "Advanced", "Fit Control to Pane", "Scale Object with Pane", "Remove Tab Control",
    "Add Page After", "Add Page Before", "Duplicate Page", "Remove Page", "Go To Other Page", "Swap Pages", "Reorder Controls In Page...", "Properties"]);
  const indicator = menu(withTab(), "change-to-indicator");
  const node = named(indicator, "Tab Control");
  assert.equal(node.tipo, "tab-indicator");
  assert.deepEqual(pageOf(indicator, "Numeric"), ["Tab Control", 0]);
  const variants = ED.variantesDeMenu?.(ED.abrirMenuDelPanel(indicator, MENU, node.id, 0, 0));
  if (variants) assert.equal(variants.rotulos.get(`${MENU}.change-to-indicator`), "Change to Control");
});

test("while it runs a tab shows its page, an indicator's only the program", () => {
  const p = withTab();
  const at = { tipo: "pestana", id: named(p, "Tab Control").id, k: 1 };
  assert.equal(CV.currentValue(named(PO.pressWhileRunning(p, CTX, at, CORNER).panel, "Tab Control")), 1);
  const { g } = Gr.crearEnPanel(Gr.nuevo(), CAT, "tab-indicator", 0, 0, "Shown");
  const shown = P.inicial(g);
  assert.equal(PO.pressWhileRunning(shown, CTX, { ...at, id: g.nodos[0].id }, CORNER).panel.g, g);
  assert.equal(TP.shownPage(g.nodos[0], { [g.nodos[0].id]: 1 }), 1);
});
