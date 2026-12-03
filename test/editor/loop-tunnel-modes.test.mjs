// The output tunnel's Concatenating and Conditional modes in the editor (DT-119), as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-03-tunnel-modes-look.md, local evidence never committed): the Tunnel Mode submenu's
// rows and ticks, the glyphs, the condition terminal's place, the loose wire left by removing it and the Error List row.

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
const ROOT = "context.loop-tunnel-output.tunnel-mode";

const nodeOf = (d, id) => d.g.nodos.find((node) => node.id === id);
const tunnelOf = (d) => d.g.nodos.find((node) => node.tipo === "tunnel-out");
const terminalOf = (d, nodeId, port) => terminales(nodeOf(d, nodeId), CTX, undefined, d.g).find((candidate) => candidate.puerto === port);
const hit = (d, nodeId, port) => {
  const terminal = terminalOf(d, nodeId, port);
  return [{ tipo: "terminal", nodo: nodeId, puerto: port, dir: terminal.dir }, { x: terminal.x, y: terminal.y }];
};

function wire(d, [from, fromPoint], [to, toPoint]) {
  d = ED.pulsar(d, CTX, from, fromPoint);
  d = ED.moverA(d, CTX, toPoint);
  return ED.soltar(d, CTX, to, toPoint);
}

function place(d, block, point) {
  d = ED.moverA(ED.coger(d, block), CTX, point);
  d = ED.pulsar(d, CTX, FONDO, point);
  return { d, id: d.g.nodos.at(-1).id };
}

/** A While Loop with an Increment inside whose result leaves through an output tunnel to another Increment outside. */
function loopWithTunnel() {
  let d = ED.moverA(ED.coger(ED.inicial(), "while-loop"), CTX, { x: 100, y: 100 });
  d = ED.pulsar(d, CTX, FONDO, { x: 100, y: 100 });
  d = ED.soltar(d, CTX, FONDO, { x: 100, y: 100 });
  d = ED.moverA(d, CTX, { x: 400, y: 300 });
  d = ED.pulsar(d, CTX, FONDO, { x: 400, y: 300 });
  const loopId = d.g.nodos.find((node) => node.tipo === "while-loop").id;
  const inside = place(d, "increment", { x: 200, y: 150 });
  const outside = place(inside.d, "increment", { x: 480, y: 200 });
  d = wire(outside.d, hit(outside.d, inside.id, "result"), hit(outside.d, outside.id, "x"));
  return { d, loopId, insideId: inside.id, outsideId: outside.id, tunnelId: tunnelOf(d).id };
}

/** Picks a row of the output tunnel's Tunnel Mode submenu. */
const pick = (d, tunnelId, row) => ED.orden(ED.abrirMenu(d, "context.loop-tunnel-output", tunnelId, 0, 0), `${ROOT}.${row}`, CTX);

/** The ticked rows of the Tunnel Mode submenu, and the ones that are greyed. */
function submenu(d, tunnelId) {
  const open = ED.abrirMenu(d, "context.loop-tunnel-output", tunnelId, 0, 0);
  const html = D.menuContextual(INV, ED.sobreMenu(open, ROOT, true).menu, ED.marcados(open, CTX));
  const rowsWith = (attribute) => [...html.matchAll(/class="item-menu([^"]*)" data-id="[^"]*tunnel-mode\.([a-z-]+)"/g)].filter(([, classes]) => classes.includes(attribute)).map(([, , row]) => row);
  return { ticked: rowsWith("marcado"), greyed: rowsWith("hueco") };
}

const scene = (d) => D.contenido(d, CTX, Gr.tipos(d.g, CAT));

test("every Tunnel Mode row is enabled and the ticks follow the mode and the conditional terminal", () => {
  const { d, tunnelId } = loopWithTunnel();
  assert.deepEqual(submenu(d, tunnelId), { ticked: ["last-value"], greyed: [] });
  const concatenating = pick(d, tunnelId, "concatenating");
  assert.deepEqual(submenu(concatenating, tunnelId).ticked, ["concatenating"]);
  const conditional = pick(concatenating, tunnelId, "conditional");
  assert.deepEqual(submenu(conditional, tunnelId), { ticked: ["concatenating", "conditional"], greyed: [] });
  assert.deepEqual(submenu(pick(conditional, tunnelId, "indexing"), tunnelId).ticked, ["indexing", "conditional"], "the mode changes, the terminal stays");
  const removed = pick(conditional, tunnelId, "conditional");
  assert.deepEqual(submenu(removed, tunnelId).ticked, ["concatenating"], "picking Conditional again takes the terminal away");
});

test("each of the three modes and the conditional terminal has its own glyph, 9 x 9 or 9 x 18", () => {
  const { d, tunnelId } = loopWithTunnel();
  const glyphOf = (diagram) => scene(diagram).match(/<div class="glifo-borde">(<svg class="tunel"[^>]*>.*?<\/svg>)<\/div>/g).find((html) => html.includes("tunel")) ?? "";
  const lastValue = glyphOf(d);
  const concatenating = glyphOf(pick(d, tunnelId, "concatenating"));
  const indexing = glyphOf(pick(d, tunnelId, "indexing"));
  const conditional = glyphOf(pick(d, tunnelId, "conditional"));
  assert.equal(new Set([lastValue, concatenating, indexing, conditional]).size, 4, "four different pictures");
  assert.match(conditional, /width="9" height="18"/);
  assert.match(conditional, /#007f00/, "the green question mark");
  assert.match(lastValue, /width="9" height="9"/);
  assert.match(concatenating, /width="9" height="9"/);
  assert.equal(G.tunelDeSalida("#f00", "concatenating", false).match(/<rect/g).length, 6, "frame, two bars, the column and two blocks");
  assert.match(G.tunelDeSalida("#f00", "concatenating", false), /fill="var\(--structure-terminal-fill\)"/, "on the pale yellow");
  assert.doesNotMatch(G.tunelDeSalida("#f00", "last-value", true).slice(0, 200), /structure-terminal-fill/, "Last Value's upper half is the solid fill");
});

test("the condition terminal is the lower half of the 9 x 18 tunnel, inside the loop, and follows the tunnel and the loop", () => {
  const { d, loopId, tunnelId } = loopWithTunnel();
  assert.deepEqual([caja(tunnelOf(d), CTX).ancho, caja(tunnelOf(d), CTX).alto], [9, 9]);
  let withCondition = pick(d, tunnelId, "conditional");
  const tunnelBox = () => caja(nodeOf(withCondition, tunnelId), CTX);
  assert.deepEqual([tunnelBox().ancho, tunnelBox().alto], [9, 18]);
  const place = () => ({ condition: terminalOf(withCondition, tunnelId, "condition"), data: terminalOf(withCondition, tunnelId, "x"), result: terminalOf(withCondition, tunnelId, "y") });
  const offsets = () => {
    const { condition, data, result } = place();
    const { x, y } = tunnelBox();
    return { condition: [condition.x - x, condition.y - y, condition.dir], data: [data.x - x, data.y - y], result: [result.x - x, result.y - y, result.dir] };
  };
  const before = offsets();
  assert.equal(before.condition[2], "in", "the wire comes from inside the loop");
  assert.ok(before.condition[1] >= 9 && before.condition[1] <= 18, "in the lower half");
  assert.ok(before.data[1] < 9 && before.result[1] < 9, "the data and the result stay in the upper half");
  // With the loop resized, the terminal keeps its place on the tunnel.
  const loop = nodeOf(withCondition, loopId);
  const corner = { x: loop.x + loop.tam.ancho, y: loop.y + loop.tam.alto };
  let resized = { ...withCondition, seleccion: [loopId] };
  resized = ED.pulsar(resized, CTX, { tipo: "asa", nodo: loopId, lado: "se" }, corner);
  resized = ED.moverA(resized, CTX, { x: corner.x + 60, y: corner.y + 40 });
  resized = ED.soltar(resized, CTX, FONDO, { x: corner.x + 60, y: corner.y + 40 });
  withCondition = resized;
  assert.equal(nodeOf(withCondition, loopId).tam.ancho, loop.tam.ancho + 60, "the loop did grow");
  assert.deepEqual(offsets(), before);
});

test("a Boolean wired to the condition terminal compiles clean and the tunnel keeps inside the loop at the bottom edge", () => {
  const { d, loopId, tunnelId } = loopWithTunnel();
  let withCondition = pick(d, tunnelId, "conditional");
  const constant = place(withCondition, "bool-const", { x: 220, y: 240 });
  withCondition = wire(constant.d, hit(constant.d, constant.id, "result"), hit(constant.d, tunnelId, "condition"));
  const conditionWire = withCondition.g.cables.find((cable) => cable.a.nodo === tunnelId && cable.a.puerto === "condition");
  assert.equal(conditionWire?.de.nodo, constant.id, "wired to the lower half");
  assert.ok(!Gr.tipos(withCondition.g, CAT).cables.get(conditionWire.id).roto, "not broken");
  const loop = nodeOf(withCondition, loopId);
  const tunnel = nodeOf(withCondition, tunnelId);
  assert.ok(tunnel.y + 18 <= loop.y + loop.tam.alto, "the taller tunnel is still inside the loop");
});

test("removing the conditional terminal leaves its wire broken with a loose end where the terminal was", () => {
  const { d, tunnelId } = loopWithTunnel();
  let withCondition = pick(d, tunnelId, "conditional");
  const constant = place(withCondition, "bool-const", { x: 220, y: 240 });
  withCondition = wire(constant.d, hit(constant.d, constant.id, "result"), hit(constant.d, tunnelId, "condition"));
  const conditionPort = terminalOf(withCondition, tunnelId, "condition");
  const removed = pick(withCondition, tunnelId, "conditional");
  const remaining = removed.g.cables.find((cable) => cable.de.nodo === constant.id);
  assert.ok(remaining, "the wire stays");
  assert.deepEqual(remaining.a.suelto, [conditionPort.x, conditionPort.y], "loose end at the drawn point of the terminal");
  assert.ok(Gr.tipos(removed.g, CAT).cables.get(remaining.id).roto, "and it is broken");
});

test("adding and removing the terminal, and changing the mode, are one undo step each", () => {
  const { d, tunnelId } = loopWithTunnel();
  let history = H.nuevo(d.g);
  const added = pick(d, tunnelId, "conditional");
  history = H.registrar(history, added.g);
  const concatenating = pick(added, tunnelId, "concatenating");
  history = H.registrar(history, concatenating.g);
  let undone = H.deshacer(history);
  assert.ok(!nodeOf({ g: undone.g }, tunnelId).config.concatenating, "one undo takes the mode back");
  assert.equal(nodeOf({ g: undone.g }, tunnelId).config.conditional, true);
  undone = H.deshacer(undone.h);
  assert.equal(nodeOf({ g: undone.g }, tunnelId).config?.conditional, undefined, "the terminal is gone again");
});

test("an unwired condition terminal shows LabVIEW's text on the tunnel node, with details of our own", () => {
  const { d, tunnelId } = loopWithTunnel();
  const withCondition = pick(d, tunnelId, "conditional");
  const rows = EL.collect({ graph: withCondition.g, catalog: CAT, resolved: Gr.tipos(withCondition.g, CAT), compileErrors: compilar(withCondition.g, CAT).errores ?? [], inventory: INV });
  const tunnelRows = rows.filter((candidate) => candidate.target?.node === tunnelId);
  assert.equal(tunnelRows.length, 1, "one row, no general 'unwired or bad terminal' twin");
  const [row] = tunnelRows;
  assert.equal(row.text, "Loop Tunnel: Condition terminal is not wired.");
  assert.match(row.details, /Boolean/);
});

test("a wire dropped on the data face of a conditional tunnel ends on its data terminal, not the condition", () => {
  const { d, tunnelId } = loopWithTunnel();
  const withCondition = pick(d, tunnelId, "conditional");
  const dropped = D.borderFaceFor(withCondition.g, CTX, { nodo: tunnelId, puerto: "y", dir: "out" }, "out");
  assert.equal(dropped.puerto, "x", "the upper band is the data's");
});

test("a tunnel at the bottom of its loop moves up when it grows to 9 x 18, so it stays inside", () => {
  const { d, loopId, tunnelId } = loopWithTunnel();
  const loop = nodeOf(d, loopId);
  const lowest = ED.fijarBordes({ ...d.g, nodos: d.g.nodos.map((node) => (node.id === tunnelId ? { ...node, y: loop.y + loop.tam.alto } : node)) }, CAT);
  const atBottom = { ...d, g: lowest };
  const grown = pick(atBottom, tunnelId, "conditional");
  assert.ok(nodeOf(grown, tunnelId).y < nodeOf(atBottom, tunnelId).y, "pushed up");
  assert.ok(nodeOf(grown, tunnelId).y + 18 <= loop.y + loop.tam.alto, "inside the loop's frame");
});
