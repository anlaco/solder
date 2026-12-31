// The Formula Node in the editor (DT-152), as measured in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2026-12-24-formula-node-look-editing.md B, C).

import assert from "node:assert/strict";
import { test } from "node:test";
import * as Gr from "../../core/model/graph.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as FE from "../../editor/src/block-diagram/formula-node-editing.mjs";
import * as FV from "../../editor/src/block-diagram/formula-node-view.mjs";
import { collect } from "../../editor/src/debugging/error-list.mjs";
import { keyOwner } from "../../editor/src/window/formula-typing.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = { cat: CAT, glifos: D.glifosPorBloque(INV), medir: (text) => text.length * 6, panelSize: { ancho: 600, alto: 400 } };
const BACKGROUND = { tipo: "fondo" };
const nodeOf = (g, id) => g.nodos.find((node) => node.id === id);
const formulaOf = (d, id) => nodeOf(d.g, id).config.formula;

/** A Formula Node at (100, 100), 200 by 120, with these terminals. */
function scene({ text = "y=x;", inputs = [{ name: "x", at: 30 }], outputs = [{ name: "y", at: 50 }] } = {}) {
  const { g, id } = FE.placedFormula(Gr.nuevo(), CAT, { x: 100, y: 100, ancho: 200, alto: 120 });
  return { d: { ...ED.inicial(), g: Gr.fijarConfig(g, id, { formula: { text, inputs, outputs } }) }, id };
}
const menuOn = (d, id, part, en) => ({ ...d, menu: { raiz: FE.menuRoot(part), nodo: id, puerto: part.port ?? null, x: 5, y: 5, en } });
const pick = (d, row) => ED.orden(d, `${d.menu.raiz}.${row}`, CTX);

test("the node is placed by its rectangle, 48 by 48 at least", () => {
  assert.equal(INV.entrada("palette.functions.programming.structures.formula-node").bloque, "formula-node");
  const placed = (from, to) => {
    let d = { ...ED.inicial(), accion: { tipo: "colocar", bloque: "formula-node" } };
    for (const p of [from, to]) d = ED.soltar(ED.pulsar(d, CTX, BACKGROUND, p), CTX, BACKGROUND, p);
    const [{ x, y, tam }] = d.g.nodos;
    return [x, y, tam.ancho, tam.alto];
  };
  assert.deepEqual(placed({ x: 40, y: 50 }, { x: 240, y: 170 }), [40, 50, 200, 120]);
  assert.deepEqual(placed({ x: 100, y: 100 }, { x: 100, y: 100 }), [76, 76, 48, 48], "about the click");
  assert.deepEqual(placed({ x: 100, y: 100 }, { x: 160, y: 130 }), [100, 91, 60, 48], "each dimension on its own");
});

test("Add Input and Add Output put a terminal at the click, its name being typed", () => {
  const { d, id } = scene();
  let added = pick(menuOn(d, id, {}, { x: 101, y: 180 }), "add-input");
  assert.deepEqual(formulaOf(added, id).inputs.at(-1), { name: "", side: "left", at: 80 });
  assert.deepEqual(added.edicion.formulaTerminal, { dir: "in", index: 1 });
  for (const key of "gain") added = ED.teclear(added, key);
  added = ED.confirmar(added, CTX);
  assert.equal(formulaOf(added, id).inputs[1].name, "gain");
  assert.equal(formulaOf(added, id).text, "y=x;", "the text does not follow the name");
  assert.equal(formulaOf(pick(menuOn(d, id, {}, { x: 299, y: 130 }), "add-output"), id).outputs[1].side, "right");
  const empty = ED.confirmar(pick(menuOn(d, id, {}, { x: 101, y: 180 }), "add-input"), CTX);
  assert.match(collect({ graph: empty.g, catalog: CAT, resolved: Gr.tipos(empty.g, CAT) }).map((row) => row.text).join(), /A terminal has no name/, "left with no name it breaks the OVI");
});

test("a wire ends anywhere on a terminal's box, by a drag or by clicks", () => {
  const { d, id } = scene();
  const { g, id: source } = Gr.crearNodo(d.g, CAT, "const", 0, 100);
  const start = { tipo: "terminal", nodo: source, puerto: "result", dir: "out" };
  const box = { tipo: "nodo", id, formulaTerminal: "input-0" };
  const over = { x: 105, y: 130 };
  const pulled = ED.pulsar({ ...d, g }, CTX, start, { x: 30, y: 108 });
  const dragged = ED.soltar(ED.moverA(pulled, CTX, over), CTX, box, over);
  const clicked = ED.pulsar(ED.soltar(pulled, CTX, start, { x: 30, y: 108 }), CTX, box, over);
  for (const wired of [dragged, clicked]) assert.deepEqual([wired.accion, wired.g.cables[0]?.a], [null, { nodo: id, puerto: "input-0" }]);
});

/** The scene with a constant wired to each input and an indicator to each output. */
function wiredScene(terminals) {
  const { d, id } = scene(terminals);
  let { g } = d;
  const { inputs, outputs } = nodeOf(g, id).config.formula;
  const put = (type) => { const placed = Gr.crearNodo(g, CAT, type, 0, 0); g = placed.g; return placed.id; };
  const wire = (from, output, to, input) => (g = Gr.conectar(g, CAT, { nodo: from, puerto: output, dir: "out" }, { nodo: to, puerto: input, dir: "in" }).g);
  const sources = inputs.map((_, index) => { const source = put("const"); wire(source, "result", id, `input-${index}`); return source; });
  const sinks = outputs.map((_, index) => { const sink = put("indicator"); wire(id, `output-${index}`, sink, "value"); return sink; });
  return { d: { ...d, g }, id, sources, sinks };
}

test("a terminal changes its direction where it is, and Remove renumbers the ones after it", () => {
  const { d, id, sources, sinks } = wiredScene({ inputs: [{ name: "a", at: 20 }, { name: "b", at: 50 }, { name: "c", at: 80 }] });
  const inputOf = (g, source) => g.cables.find((wire) => wire.de.nodo === source)?.a;
  const changed = pick(menuOn(d, id, { port: "input-1" }), "change-to-output");
  assert.deepEqual(formulaOf(changed, id).inputs.map(({ name }) => name), ["a", "c"]);
  assert.deepEqual(formulaOf(changed, id).outputs[1], { name: "b", at: 50, side: "left" });
  assert.ok(Gr.esSuelto(inputOf(changed.g, sources[1])), "its wire is broken");
  assert.equal(inputOf(changed.g, sources[2]).puerto, "input-1", "the one after it keeps its wire");
  const removed = pick(menuOn(d, id, { port: "output-0" }), "remove");
  assert.deepEqual(formulaOf(removed, id).outputs, []);
  assert.ok(Gr.esSuelto(removed.g.cables.find((wire) => wire.a.nodo === sinks[0]).de));
});

test("a terminal is dragged along the border and to any side of it, still wired", () => {
  const { d, id } = wiredScene();
  const terminal = { tipo: "nodo", id, formulaTerminal: "input-0" };
  const pressed = ED.pulsar(d, CTX, terminal, { x: 103, y: 130 });
  assert.deepEqual(formulaOf(ED.moverA(pressed, CTX, { x: 104, y: 131 }), id), formulaOf(d, id), "a press that hardly moves is a press");
  for (const [point, side, at] of [[{ x: 104, y: 190 }, "left", 90], [{ x: 297, y: 150 }, "right", 50], [{ x: 180, y: 104 }, "top", 80], [{ x: 220, y: 216 }, "bottom", 120]]) {
    const dragged = ED.soltar(ED.moverA(pressed, CTX, point), CTX, BACKGROUND, point);
    assert.deepEqual(formulaOf(dragged, id).inputs[0], { name: "x", at, side });
    assert.equal(dragged.g.cables.length, d.g.cables.length);
    const { x, y } = D.terminales(nodeOf(dragged.g, id), CTX).find(({ puerto }) => puerto === "input-0");
    assert.deepEqual({ left: x === 100, right: x === 300, top: y === 100, bottom: y === 220 }[side], true, "its wire meets it outside");
  }
});

test("the terminals are as wide as their names and the text starts after the widest", () => {
  const { d, id } = scene({ inputs: [{ name: "x", at: 30 }, { name: "longname", at: 60 }, { name: "", at: 90 }] });
  const node = nodeOf(d.g, id);
  assert.deepEqual(FV.terminalBoxes(node, CTX.medir).map(({ x, y, width, height }) => [x, y, width, height]), [[0, 20, 11, 20], [0, 50, 53, 20], [0, 80, 8, 20], [189, 40, 11, 20]]);
  assert.deepEqual(FV.textBox(node, CTX.medir), { x: 55, y: 7, width: 200 - 55 - 13, height: 106 });
});

test("an edit of the text is one step, and one that changes nothing is none", () => {
  const { d, id } = scene();
  const typing = FE.startText(d, id);
  const typed = ED.pulsar({ ...typing, edicion: { ...typing.edicion, texto: "y=x*2;\n" } }, CTX, BACKGROUND, { x: 5, y: 5 });
  assert.equal(typed.edicion, null, "a press outside ends it");
  assert.equal(formulaOf(typed, id).text, "y=x*2;\n");
  assert.equal(ED.confirmar(typing, CTX).g, d.g);
});

test("Enter and Tab, Escape and the shortcuts go where LabVIEW sends them", () => {
  const owner = (key, more = {}) => keyOwner({ key, code: key, ...more });
  assert.deepEqual(["a", "Enter", "ArrowUp", "Backspace"].map((key) => owner(key)), ["text", "text", "text", "text"]);
  assert.deepEqual([owner("Tab"), owner("Escape")], ["nothing", "nothing"]);
  assert.deepEqual([owner("Enter", { code: "NumpadEnter" }), owner("Enter", { ctrlKey: true })], ["end", "end"]);
  assert.deepEqual(["c", "v", "z", "r", "s"].map((key) => owner(key, { ctrlKey: true })), ["text", "text", "text", "editor", "editor"]);
});

test("Visible Items, Scrollbar shows the bars of the text", () => {
  const { d, id } = scene();
  const shown = pick(menuOn(d, id, { isText: true }), "visible-items.scrollbar");
  assert.ok(ED.marcados(menuOn(shown, id, {}), CTX).has("context.formula-node.visible-items.scrollbar"));
  assert.match(D.contenido(shown, CTX, Gr.tipos(shown.g, CAT)), /formula-text scrolls/);
  assert.equal(formulaOf(pick(menuOn(shown, id, {}), "visible-items.scrollbar"), id).scrollbar, undefined);
  const text = aTexto(shown.g, CAT);
  assert.equal(aTexto(leer(text, CAT), CAT), text, "and the file keeps it, with the node's size");
  assert.deepEqual(leer(text, CAT).nodos[0].tam, { ancho: 200, alto: 120 });
});

test("Create on a terminal makes what it is wired to", () => {
  const { d, id } = scene({ text: "float64 y[3]; y[0]=x;" });
  const control = pick(menuOn(d, id, { port: "input-0" }), "create.control");
  assert.equal(control.g.cables[0].a.puerto, "input-0");
  const indicator = pick(menuOn(d, id, { port: "output-0" }), "create.indicator");
  assert.equal(indicator.g.nodos.at(-1).tipo, "arr-indicator");
  assert.deepEqual([control, indicator].map(({ g }) => g.nodos.at(-1).label.text), ["input variable", "output variable"]);
  assert.equal(pick(menuOn(d, id, { port: "input-0" }), "create.all-controls-and-indicators").g.cables.length, 2);
});

test("the text is drawn as it is, whatever it holds, and its fault is in the Error List with its line", () => {
  const { d, id } = scene({ text: "if (x < 1 && 2 > x) y = 1;\n</textarea><b>;" });
  const html = D.contenido(d, CTX, Gr.tipos(d.g, CAT));
  assert.match(html, /&lt;\/textarea&gt;&lt;b&gt;/);
  assert.equal([...html.matchAll(/<\/textarea>/g)].length, 1);
  const [row] = collect({ graph: d.g, catalog: CAT, resolved: Gr.tipos(d.g, CAT) }).filter(({ target }) => target?.node === id);
  assert.match(row.text, /^Formula Node: /);
  assert.match(row.details, /Line 2.*#<\/textarea>/);
});

test("a handle resizes the node, never under 48, and what is on the right follows its side", () => {
  const { d, id } = scene();
  const pressed = ED.pulsar(d, CTX, { tipo: "asa", nodo: id, lado: "se" }, { x: 300, y: 220 });
  const grown = ED.moverA(pressed, CTX, { x: 340, y: 200 });
  assert.deepEqual(nodeOf(grown.g, id).tam, { ancho: 240, alto: 100 });
  assert.equal(D.terminales(nodeOf(grown.g, id), CTX).find(({ puerto }) => puerto === "output-0").x, 340);
  assert.deepEqual(nodeOf(ED.moverA(pressed, CTX, { x: 0, y: 0 }).g, id).tam, { ancho: 48, alto: 48 });
});
