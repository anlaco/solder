// Selecting a tunnel or a shift register with a click, and wiring from the zones beside it, as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-10-tunnel-select.md).

import assert from "node:assert/strict";
import { test } from "node:test";

import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as Gr from "../../core/model/graph.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",");

/** A While Loop with a shift register, one input tunnel and one output tunnel (left unwired unless the test wires them). */
function loopWithBorderNodes() {
  const loop = Gr.crearEstructura(Gr.nuevo(), CAT, "while-loop", 100, 100, 300, 240);
  const register = Gr.crearRegistro(ED.fijarBordes(loop.g, CAT), CAT, loop.id, 200);
  const g = ED.fijarBordes(register.g, CAT);
  const [left, right] = [register.izquierdo, register.derecho].map((id) => g.nodos.find((node) => node.id === id));
  return { g, loop: loop.id, left, right };
}

const nodeOf = (g, type) => g.nodos.find((node) => node.tipo === type);
const inside = (zone, x, y) => x >= zone.x && x < zone.x + zone.ancho && y >= zone.y && y < zone.y + zone.alto;
/** Whether a press at (x, y) of `node` lands on one of the zones that start a wire. */
const wiresAt = (g, node, x, y) => D.terminales(node, CTX, undefined, g).some((terminal) => terminal.zonas.some((zone) => inside(zone, x, y)));
const selectedBy = (g, id) => ED.pulsar({ ...ED.inicial(), g }, CTX, { tipo: "nodo", id }, { x: 0, y: 0 }).seleccion;

test("a shift register's terminal: its 16 x 12 box selects, 6 px outside on both sides start a wire", () => {
  const { g, left } = loopWithBorderNodes();
  const box = D.caja(left, CTX);
  assert.deepEqual([box.ancho, box.alto], [16, 12]);
  const middle = box.y + 6;
  for (const x of [box.x, box.x + 8, box.x + 15]) assert.equal(wiresAt(g, left, x, middle), false, `inside the box at ${x}`);
  for (const x of [box.x - 6, box.x - 1, box.x + 16, box.x + 21]) assert.equal(wiresAt(g, left, x, middle), true, `outside at ${x}`);
  for (const x of [box.x - 7, box.x + 22]) assert.equal(wiresAt(g, left, x, middle), false, `beyond the zone at ${x}`);
  assert.equal(wiresAt(g, left, box.x - 3, box.y - 1), false, "only over the box's rows");
  assert.equal(wiresAt(g, left, box.x - 3, box.y + 12), false);
});

test("a click on either shift register terminal selects both, and Shift toggles the pair", () => {
  const { g, left, right } = loopWithBorderNodes();
  assert.deepEqual([...selectedBy(g, left.id)].sort(), [left.id, right.id].sort());
  assert.deepEqual([...selectedBy(g, right.id)].sort(), [left.id, right.id].sort());
  const both = { ...ED.inicial(), g, seleccion: [left.id, right.id] };
  assert.deepEqual(ED.pulsar(both, CTX, { tipo: "nodo", id: left.id }, { x: 0, y: 0 }, true).seleccion, [], "Shift removes the pair");
});

test("a press in a shift register's wiring zone starts a wire from it", () => {
  const { g, left } = loopWithBorderNodes();
  const zone = D.terminales(left, CTX, undefined, g).find((terminal) => terminal.dir === "in");
  const started = ED.pulsar({ ...ED.inicial(), g }, CTX, { tipo: "terminal", nodo: left.id, puerto: zone.puerto, dir: "in" }, { x: zone.x - 2, y: zone.y });
  assert.equal(started.accion?.tipo, "cablear");
});

test("a wired side of a shift register has no wiring zone of its own; the other side keeps its zone", () => {
  const { g, left } = loopWithBorderNodes();
  const input = D.terminales(left, CTX, undefined, g).find((t) => t.dir === "in");
  const constant = Gr.crearNodo(g, CAT, "const", 20, 100);
  const wired = Gr.conectar(constant.g, CAT, { nodo: constant.id, puerto: "result", dir: "out" }, { nodo: left.id, puerto: input.puerto, dir: "in" }).g;
  const after = D.terminales(wired.nodos.find((node) => node.id === left.id), CTX, undefined, wired);
  assert.deepEqual(after.find((t) => t.dir === "in").zonas, [], "wired: only the wire's zones");
  assert.equal(after.find((t) => t.dir === "out").zonas.length, 1, "unwired side still wires");
});

test("a tunnel: its 9 x 9 box selects alone, 6 px beyond it over its rows start a wire", () => {
  let { g } = loopWithBorderNodes();
  const constant = Gr.crearNodo(g, CAT, "const", 20, 140);
  const add = Gr.crearNodo(constant.g, CAT, "increment", 200, 140);
  g = ED.alojar(add.g, CTX, [add.id]);
  g = Gr.conectarCruzando(g, CAT, { nodo: constant.id, puerto: "result", dir: "out" }, { nodo: add.id, puerto: "x", dir: "in" }).g;
  const tunnel = nodeOf(g, "tunnel-in");
  const box = D.caja(tunnel, CTX);
  assert.deepEqual([box.ancho, box.alto], [9, 9]);
  assert.deepEqual(selectedBy(g, tunnel.id), [tunnel.id], "the tunnel alone, not the loop");
  // Both its sides are wired by the crossing: the whole box and its surroundings belong to the tunnel and the wires.
  for (const terminal of D.terminales(tunnel, CTX, undefined, g)) assert.deepEqual(terminal.zonas, []);
  // Unwired, the box is the arrow and each side has its 6 px zone.
  const bare = { ...tunnel };
  const bareGraph = { ...g, cables: [] };
  const zonesOf = D.terminales(bare, CTX, undefined, bareGraph);
  const middle = box.y + 4;
  const inputZone = zonesOf.find((t) => t.dir === "in").zonas[0];
  const outputZone = zonesOf.find((t) => t.dir === "out").zonas[0];
  assert.deepEqual([inputZone.x, inputZone.ancho, inputZone.y, inputZone.alto], [box.x - 6, 6, box.y, 9]);
  assert.deepEqual([outputZone.x, outputZone.ancho, outputZone.y, outputZone.alto], [box.x + 9, 6, box.y, 9]);
  for (const x of [box.x, box.x + 4, box.x + 8]) assert.equal(wiresAt(bareGraph, bare, x, middle), false, `box at ${x}`);
});

test("the loop's own terminals: 'i' wires by 6 px inside and 6 outside its data side, rows 2 to 13; the rest selects", () => {
  const { g, loop } = loopWithBorderNodes();
  const iteration = g.nodos.find((node) => node.dentro === loop && node.tipo === "loop-iteration");
  const box = D.caja(iteration, CTX);
  const row = box.y + 8;
  for (const dx of [10, 15, 16, 21]) assert.equal(wiresAt(g, iteration, box.x + dx, row), true, `x+${dx}`);
  for (const dx of [0, 5, 9, 22]) assert.equal(wiresAt(g, iteration, box.x + dx, row), false, `x+${dx}`);
  assert.equal(wiresAt(g, iteration, box.x + 12, box.y + 1), false, "row 1");
  assert.equal(wiresAt(g, iteration, box.x + 12, box.y + 2), true, "row 2");
  assert.equal(wiresAt(g, iteration, box.x + 12, box.y + 13), true, "row 13");
  assert.equal(wiresAt(g, iteration, box.x + 12, box.y + 14), false, "row 14");
});

test("the conditional terminal wires by 5 px inside its left side and a Case selector by 6 px inside; the rest selects", () => {
  const { g, loop } = loopWithBorderNodes();
  const condition = g.nodos.find((node) => node.dentro === loop && node.tipo === "loop-condition");
  const box = D.caja(condition, CTX);
  assert.equal(wiresAt(g, condition, box.x + 4, box.y + 8), true);
  assert.equal(wiresAt(g, condition, box.x + 5, box.y + 8), false);
  assert.equal(wiresAt(g, condition, box.x + 12, box.y + 8), false);
  const selector = { id: "sel", tipo: "case-selector", x: 300, y: 300, dentro: "case" };
  const selectorBox = D.caja(selector, CTX);
  assert.deepEqual([selectorBox.ancho, selectorBox.alto], [8, 12]);
  assert.equal(wiresAt(g, selector, selectorBox.x + 5, selectorBox.y + 6), true);
  assert.equal(wiresAt(g, selector, selectorBox.x + 6, selectorBox.y + 6), false);
});

test("dragging a selected tunnel slides it along the border, and the two shift register terminals together", () => {
  const { g, left, right } = loopWithBorderNodes();
  const dragged = (state, id, dy) => {
    let d = ED.pulsar(state, CTX, { tipo: "nodo", id }, { x: 0, y: 0 });
    d = ED.moverA(d, CTX, { x: 0, y: dy });
    return ED.soltar(d, CTX, { tipo: "nodo", id }, { x: 0, y: dy });
  };
  const moved = dragged({ ...ED.inicial(), g }, left.id, 20);
  const [leftAfter, rightAfter] = [left, right].map((node) => moved.g.nodos.find((candidate) => candidate.id === node.id));
  assert.equal(leftAfter.y - left.y, 20);
  assert.equal(rightAfter.y - right.y, 20, "once, not twice, although both are selected");
  // Dragging with the pair already selected slides each once.
  const pair = dragged({ ...ED.inicial(), g, seleccion: [left.id, right.id] }, left.id, 20);
  assert.equal(pair.g.nodos.find((node) => node.id === left.id).y - left.y, 20);
  assert.equal(pair.g.nodos.find((node) => node.id === right.id).y - right.y, 20);
});

test("Delete: a selected shift register goes with its pair and its wires stay broken; 'i' ignores it", () => {
  const { g, loop, left, right } = loopWithBorderNodes();
  const constant = Gr.crearNodo(g, CAT, "const", 20, 100);
  const wired = Gr.conectar(constant.g, CAT, { nodo: constant.id, puerto: "result", dir: "out" }, { nodo: left.id, puerto: "init", dir: "in" }).g;
  const deleted = ED.borrarSeleccion({ ...ED.inicial(), g: wired, seleccion: selectedBy(wired, left.id) }, CTX);
  assert.ok(![left.id, right.id].some((id) => deleted.g.nodos.some((node) => node.id === id)), "both terminals go");
  assert.equal(deleted.g.cables.length, 1);
  assert.ok(Gr.esSuelto(deleted.g.cables[0].a) || Gr.esSuelto(deleted.g.cables[0].de), "the wire stays, broken");
  const iteration = g.nodos.find((node) => node.dentro === loop && node.tipo === "loop-iteration");
  assert.equal(ED.borrarSeleccion({ ...ED.inicial(), g, seleccion: [iteration.id] }, CTX).g.nodos.some((node) => node.id === iteration.id), true);
});
