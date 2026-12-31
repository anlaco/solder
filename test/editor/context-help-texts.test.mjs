// What Context Help says (DT-162): of every function of the palette, and of what else is on a diagram and on a panel, in the order LabVIEW 2026 Q3 has it
// (labview-captures/reports/2026-12-25-context-help.md §4 and §5).

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import { contexto, glifosPorBloque } from "../../editor/src/block-diagram/diagram-view.mjs";
import { drawFunction } from "../../editor/src/context-help/function-drawing.ts";
import { FUNCTION_TEXTS } from "../../editor/src/context-help/function-texts.ts";
import { helpOf } from "../../editor/src/context-help/help-of-subject.ts";
import { pointedSubject } from "../../editor/src/context-help/pointed-subject.ts";
import { ERROR } from "../../core/model/types.ts";
import { typeLines } from "../../editor/src/context-help/type-lines.ts";
import { CAT, DATOS, INV, buildAdder } from "../helpers.mjs";

const sourceOf = (graph, more = {}) => ({ graph, resolved: Gr.tipos(graph, CAT), drawing: contexto(CAT, glifosPorBloque(INV)), inventory: INV, oviName: "Adder.ovi", isRunning: false, isFull: false, ...more });
const built = DATOS.entradas.filter((entry) => entry.id.startsWith("palette.functions.") && entry.estado === "built" && entry.bloque);

test("every function of the palette that is built has a text of its own, and its drawing", () => {
  const graph = Gr.nuevo();
  const without = built.filter(({ bloque }) => !FUNCTION_TEXTS[bloque]).map(({ id }) => id);
  assert.deepEqual(without, []);
  for (const entry of built.filter(({ bloque }) => bloque !== "subvi")) {
    const help = helpOf({ kind: "palette-item", id: entry.id }, sourceOf(graph));
    assert.equal(help?.title, entry.etiqueta, entry.id);
    assert.ok(help.description.length, entry.id);
    assert.ok(!help.drawing || (Number.isFinite(help.drawing.width) && Number.isFinite(help.drawing.height)), entry.id);
  }
});

test("every category of the Functions palette that is built says what it is for", () => {
  const isCategory = ({ id }) => DATOS.entradas.some((other) => other.id.startsWith(`${id}.`));
  const categories = DATOS.entradas.filter((entry) => entry.id.startsWith("palette.functions.") && entry.estado === "built" && !entry.bloque && isCategory(entry));
  assert.ok(categories.length > 40);
  assert.deepEqual(categories.filter(({ id }) => !helpOf({ kind: "palette-item", id }, sourceOf(Gr.nuevo()))).map(({ id }) => id), []);
});

test("the icon of an OVI shows it as a caller sees it", () => {
  const { g } = buildAdder();
  const terminals = ["x", "y", "sum"].map((label, cell) => ({ name: g.nodos.find((node) => node.label?.text === label).name, cell: [11, 10, 3][cell] }));
  const help = helpOf({ kind: "this-ovi" }, sourceOf({ ...g, vi: { connector: { terminals } } }));
  assert.deepEqual([help.title, help.path], ["Adder", "Adder.ovi"]);
  assert.ok(help.drawing.html.includes("ch-icon"));
});

test("Wait (ms)'s optional output is out of sight until it is asked for", () => {
  const placed = Gr.crearNodo(Gr.nuevo(), CAT, "wait-ms", 0, 0);
  const [short, full] = [false, true].map((isFull) => helpOf({ kind: "node", id: placed.id }, sourceOf(placed.g, { isFull })).drawing.html);
  assert.doesNotMatch(short, /ch-terminal[^>]*>millisecond timer value/);
  assert.match(full, /is-optional"[^>]*>millisecond timer value/);
});

test("no node of the palette draws a word that is not there", () => {
  for (const entry of built.filter(({ bloque }) => bloque !== "subvi")) assert.doesNotMatch(helpOf({ kind: "palette-item", id: entry.id }, sourceOf(Gr.nuevo())).drawing?.html ?? "", /undefined|NaNpx/, entry.id);
});

test("a function shows its required terminals in bold and, for the one pointed at, its type", () => {
  const { g, ids: { add } } = buildAdder();
  const whole = helpOf({ kind: "node", id: add }, sourceOf(g));
  assert.equal(whole.title, "Add");
  assert.equal(whole.types, undefined);
  assert.equal((whole.drawing.html.match(/ch-terminal is-required/g) ?? []).length, 2);
  const pointed = helpOf({ kind: "node", id: add, port: "a" }, sourceOf(g));
  assert.equal(pointed.typesTitle, "Terminal Data Type");
  assert.deepEqual(pointed.types.map(({ name, type }) => [name, type]), [["x", "(double [64-bit real (~15 digit precision)])"]]);
  assert.match(pointed.drawing.html, /ch-pointed/);
});

test("a control says its label and its type, and only its label while the OVI runs", () => {
  const { g, ids: { x } } = buildAdder();
  const [atRest, running] = [false, true].map((isRunning) => helpOf({ kind: "panel-object", id: x }, sourceOf(g, { isRunning })));
  assert.deepEqual([atRest.title, atRest.isLabel, atRest.types.length, atRest.hasDetailedHelp], ["x", true, 1, true]);
  assert.deepEqual(running, { title: "x", isLabel: true, description: ["No description available."] });
});

test("a wire says the type it carries, a tree for a cluster, and a broken one why", () => {
  let g = Gr.nuevo();
  const add = (block, config) => {
    const placed = Gr.crearNodo(g, CAT, block, 0, 0);
    g = Gr.fijarConfig(placed.g, placed.id, config);
    return placed.id;
  };
  const type = { cluster: [{ name: "volts", type: "number" }, { name: "", type: "string" }] };
  const [from, to] = [add("cluster-control", { type }), add("cluster-indicator", { type })];
  g = { ...g, nodos: g.nodos.map((node) => (node.id === from ? { ...node, label: { text: "Reading" } } : node)) };
  g = Gr.conectar(g, CAT, { nodo: from, puerto: "result", dir: "out" }, { nodo: to, puerto: "value", dir: "in" }).g;
  const help = helpOf({ kind: "wire", id: g.cables[0].id }, sourceOf(g));
  assert.equal(help.title, "Data type of wire");
  assert.deepEqual(help.types.map(({ depth, name, type: text }) => [depth, name, text]), [[0, "Reading", "(cluster of 2 elements)"], [1, "volts", "(double [64-bit real (~15 digit precision)])"], [1, "", "(string)"]]);
  g = Gr.fijarConfig(g, to, { type: { cluster: [{ name: "volts", type: "string" }] } });
  const broken = helpOf({ kind: "wire", id: g.cables[0].id }, sourceOf(g));
  assert.equal(broken.title, "Broken wire");
  assert.match(broken.description[0], /Incompatible types/);
});

test("what is on the border of a loop shows the help of the loop", () => {
  const loop = Gr.crearEstructura(Gr.nuevo(), CAT, "while-loop", 0, 0, 200, 150);
  const iteration = loop.g.nodos.find((node) => node.tipo === "loop-iteration");
  for (const id of [loop.id, iteration.id]) assert.equal(helpOf({ kind: "node", id }, sourceOf(loop.g)).title, "While Loop");
});

test("an integer's type says its range and an array's its element", () => {
  assert.deepEqual(typeLines("u32").map(({ type }) => type), ["(unsigned long [32-bit integer (0 to 4294967295)])"]);
  assert.deepEqual(typeLines({ array: "i32" }).map(({ depth, name, type }) => [depth, name, type]), [[0, "Array", "(1D array of)"], [1, "Numeric", "(long [32-bit integer (-2147483648 to 2147483647)])"]]);
});

test("the labels of a function do not cover each other, and its wires do not cross", () => {
  const routes = [];
  const terminal = (side, x, y, isInput) => ({ label: `${side} ${y}`, need: "recommended", isInput, side, x, y, isPointed: false, strokes: (route) => (routes.push(route), "") });
  const terminals = [...[2, 6, 10, 16, 22, 26].map((y) => terminal("left", 0, y, true)), terminal("top", 8, 0, true), terminal("top", 20, 0, true), terminal("bottom", 12, 32, true), terminal("right", 32, 16, false)];
  const { html } = drawFunction({ html: "", width: 32, height: 32 }, terminals, (text) => text.length * 6);
  const tops = [...html.matchAll(/right:[\d.]+px;top:([-\d.]+)px/g)].map((match) => Number(match[1])).sort((one, other) => one - other);
  assert.equal(tops.length, 9);
  tops.slice(1).forEach((top, index) => assert.ok(top - tops[index] >= 16.9, `${tops[index]} and ${top}`));
  const segments = routes.flatMap((route, wire) => route.slice(1).map((end, index) => ({ wire, from: route[index], to: end })));
  const spans = ({ from, to }, axis) => [Math.min(from[axis], to[axis]), Math.max(from[axis], to[axis])];
  for (const flat of segments.filter(({ from, to }) => from[1] === to[1])) for (const upright of segments.filter(({ from, to }) => from[0] === to[0])) {
    if (flat.wire === upright.wire) continue;
    const [[left, right], [top, bottom]] = [spans(flat, 0), spans(upright, 1)];
    const isCrossed = upright.from[0] > left && upright.from[0] < right && flat.from[1] > top && flat.from[1] < bottom;
    assert.ok(!isCrossed, `wires ${flat.wire} and ${upright.wire}`);
  }
});

test("an element of a cluster of the panel says its own label and type", () => {
  const element = { id: "c.elements.0", tipo: "control", inside: "c", label: { text: "volts" }, config: { type: "number" }, panel: { x: 0, y: 0 } };
  const help = helpOf({ kind: "panel-object", id: element.id }, sourceOf({ nodos: [element], cables: [] }));
  assert.deepEqual([help.title, help.types.length], ["volts", 1]);
});

test("an element of an error cluster of the palette, which is one object, says its own name and type", () => {
  const placed = Gr.crearEnPanel(Gr.nuevo(), CAT, "cluster-control", 0, 0, "error in", { type: ERROR, style: "error-in" });
  const help = (field) => helpOf({ kind: "panel-object", id: placed.id, field }, sourceOf(placed.g));
  assert.deepEqual(["code", "source", undefined].map((field) => [help(field).title, help(field).types.length]), [["code", 1], ["source", 1], ["error in", 4]]);
  const part = { dataset: { campo: "code" } };
  const element = { closest: (selector) => (selector === "[data-campo]" ? part : selector === ".objeto-panel" ? { dataset: { nodo: "n1" } } : selector === ".lienzo" ? {} : null) };
  assert.deepEqual(pointedSubject(element, true), { kind: "panel-object", id: "n1", field: "code" });
});
