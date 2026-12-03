// The For Loop's conditional terminal in the editor (DT-118), as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-03-for-loop-conditional-look.md, local evidence never committed): the border menu's
// Visible Items ▸ Conditional Terminal row, the terminal's place, the N terminal's look and the Error List rows.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import { caja, contexto, glifosPorBloque, terminales } from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as Gr from "../../core/model/graph.mjs";
import * as H from "../../editor/src/block-diagram/undo-history.mjs";
import * as EL from "../../editor/src/debugging/error-list.mjs";
import * as G from "../../editor/src/common/glyphs.mjs";
import { compilar } from "../../core/compiler/compiler.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = contexto(CAT, glifosPorBloque(INV), ",");
const FONDO = { tipo: "fondo" };
const ROW = "context.for-loop.visible-items.conditional-terminal";

function placeLoop(from, to) {
  let d = ED.moverA(ED.coger(ED.inicial(), "for-loop"), CTX, from);
  d = ED.pulsar(d, CTX, FONDO, from);
  d = ED.soltar(d, CTX, FONDO, from);
  d = ED.moverA(d, CTX, to);
  return ED.pulsar(d, CTX, FONDO, to);
}

const nodeOf = (d, id) => d.g.nodos.find((node) => node.id === id);
const childOf = (d, loopId, type) => d.g.nodos.find((node) => node.dentro === loopId && node.tipo === type);
const boxOf = (d, id) => caja(nodeOf(d, id), CTX);
const forLoopOf = (d) => d.g.nodos.find((node) => node.tipo === "for-loop");

/** Opens the For Loop's border menu and picks the Conditional Terminal row. */
const pickConditionalTerminal = (d, loopId) => ED.orden(ED.abrirMenu(d, "context.for-loop", loopId, 0, 0), ROW, CTX);

/** The marks and greyed rows of the For Loop's open border menu. */
function menuState(d, loopId) {
  const open = ED.abrirMenu(d, "context.for-loop", loopId, 0, 0);
  return { ticked: ED.marcados(open, CTX).has(ROW), greyed: ED.variantes(open, CTX, INV).desactivados?.has(ROW) ?? false };
}

function loopWithTerminal() {
  const d = placeLoop({ x: 100, y: 100 }, { x: 400, y: 300 });
  const loop = forLoopOf(d);
  return { d: pickConditionalTerminal(d, loop.id), loopId: loop.id };
}

test("the Conditional Terminal row is unchecked without the terminal and checked with it", () => {
  const d = placeLoop({ x: 100, y: 100 }, { x: 400, y: 300 });
  const loop = forLoopOf(d);
  assert.deepEqual(menuState(d, loop.id), { ticked: false, greyed: false });
  assert.equal(childOf(d, loop.id, "loop-condition"), undefined);

  const withTerminal = pickConditionalTerminal(d, loop.id);
  assert.deepEqual(menuState(withTerminal, loop.id), { ticked: true, greyed: false });
  assert.equal(childOf(withTerminal, loop.id, "loop-condition").config?.mode ?? "stop-if-true", "stop-if-true", "born Stop if True");

  const removed = pickConditionalTerminal(withTerminal, loop.id);
  assert.equal(childOf(removed, loop.id, "loop-condition"), undefined, "picking it again removes the terminal");
  assert.deepEqual(menuState(removed, loop.id), { ticked: false, greyed: false });
});

test("the conditional terminal row is ticked and greyed while wired", () => {
  let { d, loopId } = loopWithTerminal();
  const condition = childOf(d, loopId, "loop-condition");
  d = ED.moverA(ED.coger(d, "bool-const"), CTX, { x: 200, y: 200 });
  d = ED.pulsar(d, CTX, FONDO, { x: 200, y: 200 });
  const constant = d.g.nodos.at(-1);
  const source = terminales(constant, CTX).find((port) => port.puerto === "result");
  const sink = terminales(condition, CTX).find((port) => port.puerto === "stop");
  d = ED.pulsar(d, CTX, { tipo: "terminal", nodo: constant.id, puerto: "result", dir: "out" }, { x: source.x, y: source.y });
  d = ED.moverA(d, CTX, { x: sink.x, y: sink.y });
  d = ED.soltar(d, CTX, { tipo: "terminal", nodo: condition.id, puerto: "stop", dir: "in" }, { x: sink.x, y: sink.y });
  assert.equal(d.g.cables.length, 1, "the terminal is wired");
  assert.deepEqual(menuState(d, loopId), { ticked: true, greyed: true });
});

test("adding and removing the conditional terminal are one undo step each", () => {
  const empty = placeLoop({ x: 100, y: 100 }, { x: 400, y: 300 });
  const loopId = forLoopOf(empty).id;
  let history = H.nuevo(empty.g);
  const added = pickConditionalTerminal(empty, loopId);
  history = H.registrar(history, added.g);
  const removed = pickConditionalTerminal(added, loopId);
  history = H.registrar(history, removed.g);
  let undone = H.deshacer(history);
  assert.ok(childOf({ g: undone.g }, loopId, "loop-condition"), "undo brings the terminal back");
  undone = H.deshacer(undone.h);
  assert.equal(childOf({ g: undone.g }, loopId, "loop-condition"), undefined, "one more undo takes it away");
  assert.equal(undone.g, empty.g, "back to the loop as it was");
});

test("the conditional terminal ends 15 px before the loop's frame line and keeps there when the loop is resized", () => {
  let { d, loopId } = loopWithTerminal();
  const conditionId = childOf(d, loopId, "loop-condition").id;
  const distances = () => {
    const [loop, condition] = [boxOf(d, loopId), boxOf(d, conditionId)];
    return [loop.x + loop.ancho - condition.x, loop.y + loop.alto - condition.y, condition.ancho, condition.alto];
  };
  // 16 × 16 ending 15 px before the frame line, which is 5 px inside the loop's box (look report Q2, editor try Q1).
  assert.deepEqual(distances(), [36, 36, 16, 16]);
  const loop = nodeOf(d, loopId);
  const corner = { x: loop.x + loop.tam.ancho, y: loop.y + loop.tam.alto };
  d = { ...d, seleccion: [loopId] };
  d = ED.pulsar(d, CTX, { tipo: "asa", nodo: loopId, lado: "se" }, corner);
  d = ED.moverA(d, CTX, { x: corner.x + 60, y: corner.y + 40 });
  d = ED.soltar(d, CTX, FONDO, { x: corner.x + 60, y: corner.y + 40 });
  assert.equal(nodeOf(d, loopId).tam.ancho, loop.tam.ancho + 60, "the loop did grow");
  assert.deepEqual(distances(), [36, 36, 16, 16], "re-placed after the resize (Q5)");
});

test("N draws a smaller N with a red dot and box while the loop has a conditional terminal, and plain again without it", () => {
  const { d, loopId } = loopWithTerminal();
  const scene = (diagram) => D.contenido(diagram, CTX, Gr.tipos(diagram.g, CAT));
  assert.ok(scene(d).includes(G.TERMINAL_CUENTA_CONDICIONAL), "the variant glyph");
  assert.ok(!scene(d).includes(G.TERMINAL_CUENTA), "and not the plain one");
  const removed = pickConditionalTerminal(d, loopId);
  assert.ok(scene(removed).includes(G.TERMINAL_CUENTA), "plain again once removed");
  assert.ok(!scene(removed).includes(G.TERMINAL_CUENTA_CONDICIONAL));
  assert.match(G.TERMINAL_CUENTA_CONDICIONAL, /#ff0000/, "the red dot");
});

test("an unwired N and an unwired conditional terminal show LabVIEW's texts on their own nodes", () => {
  const { d, loopId } = loopWithTerminal();
  const compiled = compilar(d.g, CAT);
  const rows = EL.collect({ graph: d.g, catalog: CAT, resolved: Gr.tipos(d.g, CAT), compileErrors: compiled.errores ?? [], inventory: INV });
  const countId = childOf(d, loopId, "loop-count").id;
  const conditionId = childOf(d, loopId, "loop-condition").id;
  const rowOf = (nodeId) => rows.find((row) => row.target?.node === nodeId);
  assert.equal(rowOf(countId).text, "For Loop: N is not wired, and there are no indexing inputs.");
  assert.equal(rowOf(conditionId).text, "For Loop: Conditional terminal is not wired");
  assert.match(rowOf(countId).details, /N/);
  assert.match(rowOf(conditionId).details, /Boolean/);
  assert.equal(rows.length, 2, "one row each, no general 'unwired or bad terminal' twin");
});
