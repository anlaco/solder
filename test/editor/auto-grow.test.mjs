// Auto Grow (DT-166), with the numbers measured in LabVIEW 2026 Q3 (labview-captures/reports/2026-12-26-auto-grow.md, local evidence never committed): the loop is 200 × 160 at 80, 80, as there.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import { compilar } from "../../core/compiler/compiler.ts";
import { createContextRegion } from "../../core/model/context-region.ts";
import * as Gr from "../../core/model/graph.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import { stepName, touchedBy } from "../../editor/src/window/undo-steps.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",");

const nodeOf = (d, id) => d.g.nodos.find((node) => node.id === id);
const boxOf = (d, id) => D.caja(nodeOf(d, id), CTX, undefined, d.g);
/** The box of a node as [left, top, right, bottom], as the report gives them. */
const edges = (d, id) => {
  const { x, y, ancho, alto } = boxOf(d, id);
  return [x, y, x + ancho, y + alto];
};

/** A state with the structure `kind` at [80, 80, 280, 240]. */
function withStructure(kind = "while-loop", rect = [80, 80, 200, 160]) {
  const made = Gr.crearEstructura(ED.inicial().g, CAT, kind, ...rect);
  return { d: { ...ED.inicial(), g: ED.fijarBordes(made.g, CAT) }, id: made.id };
}

/** `block` at (x, y), in the structure `inside` when given, as an edit that comes to rest. */
function put(d, block, x, y, inside, frame) {
  const made = Gr.crearNodo(d.g, CAT, block, x, y);
  const g = inside ? Gr.meter(made.g, CAT, [made.id], inside, frame) : made.g;
  return { d: ED.withGrownStructures(d.g, { ...d, g }, CTX), id: made.id };
}

const move = (d, id, dx, dy) => ED.withGrownStructures(d.g, { ...d, g: Gr.mover(d.g, [id], dx, dy) }, CTX);

/** An Add put so that its box has `gap` px to the right edge of the loop. */
function withGapToTheRight(gap) {
  const { d, id } = withStructure();
  const inside = put(d, "add", 150, 150, id);
  const [, , right] = edges(inside.d, inside.id);
  return { d: move(inside.d, inside.id, 280 - gap - right, 0), loop: id, add: inside.id };
}

test("a structure grows on the side that is short of room, 6 px beyond what it holds, and its label", () => {
  for (const [gap, expected] of [[-4, 290], [0, 286], [2, 284], [5, 281], [6, 280], [12, 280]]) {
    const { d, loop } = withGapToTheRight(gap);
    assert.deepEqual(edges(d, loop), [80, 80, expected, 240], `gap ${gap}`);
  }
  const { d, id } = withStructure();
  const add = put(d, "add", 150, 150, id);
  assert.equal(edges(move(add.d, add.id, 76 - 150, 0), id)[0], edges(move(add.d, add.id, 76 - 150, 0), add.id)[0] - 6, "left");
  const up = move(add.d, add.id, 0, 76 - 150);
  assert.deepEqual([edges(up, id)[1], edges(up, id)[3]], [edges(up, add.id)[1] - 6, 240], "top, and only the top");
  const control = Gr.crearNodo(d.g, CAT, "control", 100, 150);
  const g = Gr.fijarEtiqueta(Gr.meter(control.g, CAT, [control.id], id), control.id, "A label much longer than its control, which goes out");
  const labelled = ED.withGrownStructures(d.g, { ...d, g }, CTX);
  const label = D.cajaEtiqueta(nodeOf(labelled, control.id), CTX, undefined, labelled.g);
  assert.ok(label.x + label.ancho > 280 || label.x < 80, "the label sticks out");
  const [left, , right] = edges(labelled, id);
  assert.ok(left <= label.x - 6 && right >= label.x + label.ancho + 6);
});

test("it never shrinks back, its terminals follow it, and an edit that needs no room changes nothing", () => {
  const { d, loop, add } = withGapToTheRight(-4);
  const back = move(d, add, -60, 0);
  assert.deepEqual(edges(back, loop), [80, 80, 290, 240]);
  const condition = d.g.nodos.find((node) => node.tipo === "loop-condition");
  assert.equal(boxOf(d, condition.id).x, 290 - 26);
  assert.equal(ED.withGrownStructures(d.g, back, CTX), back);
});

test("what would end under it is pushed 1 px beyond the new edge, with all that is beyond it on that side; the rest stays", () => {
  const { d: base, id: loop } = withStructure();
  const inside = put(base, "add", 150, 150, loop);
  const places = { near: [286, 150], far: [320, 600], before: [282, 700], above: [150, 20], over: [270, 90] };
  let d = inside.d;
  const ids = {};
  for (const [name, [x, y]] of Object.entries(places)) ({ d, id: ids[name] } = put(d, "add", x, y));
  // `before` ends where the obstacle begins or earlier, so it stays.
  d = { ...d, g: Gr.cambiarNodo(d.g, ids.before, (node) => ({ ...node, x: 300 - boxOf(d, ids.before).ancho - 15 })) };
  const was = Object.fromEntries(Object.entries(ids).map(([name, id]) => [name, edges(d, id)]));
  const [, , right] = edges(d, inside.id);
  const grown = move(d, inside.id, 300 - right, 0);
  assert.equal(edges(grown, loop)[2], 306);
  const shift = 307 - was.near[0];
  assert.deepEqual(edges(grown, ids.near), [307, was.near[1], was.near[2] + shift, was.near[3]]);
  assert.equal(edges(grown, ids.far)[0], was.far[0] + shift, "whatever its height");
  for (const name of ["before", "above", "over"]) assert.deepEqual(edges(grown, ids[name]), was[name], name);
});

test("with 1 px clear nothing is pushed, however far it grew", () => {
  const { d, id: loop } = withStructure();
  const inside = put(d, "add", 150, 150, loop);
  const beside = put(inside.d, "add", 400, 150);
  const [left] = edges(beside.d, beside.id);
  const [, , right] = edges(beside.d, inside.id);
  const grown = move(beside.d, inside.id, left - 7 - right, 0);
  assert.equal(edges(grown, loop)[2], left - 1);
  assert.equal(edges(grown, beside.id)[0], left);
});

test("a loop in a loop: the outer grows too, 7 px beyond the inner", () => {
  const { d: base, id: outer } = withStructure("while-loop", [40, 40, 340, 300]);
  const made = Gr.crearEstructura(base.g, CAT, "while-loop", 80, 80, 200, 160);
  const nested = { ...base, g: ED.fijarBordes(Gr.meter(made.g, CAT, [made.id], outer), CAT) };
  const inside = put(nested, "add", 150, 150, made.id);
  const [, , right] = edges(inside.d, inside.id);
  const grown = move(inside.d, inside.id, 388 - right, 0);
  assert.deepEqual([edges(grown, made.id)[2], edges(grown, outer)[2]], [394, 401]);
});

test("Undo selects what was moved, and neither the structure that grew nor what it pushed", () => {
  const { d, id } = withStructure();
  const inside = put(d, "add", 150, 150, id);
  const register = { ...inside.d, g: ED.fijarBordes(Gr.crearRegistro(inside.d.g, CAT, id, 200).g, CAT) };
  const beside = put(register, "add", 286, 150);
  const [, , right] = edges(beside.d, inside.id);
  const grown = move(beside.d, inside.id, 300 - right, 0);
  assert.notDeepEqual(edges(grown, beside.id), edges(beside.d, beside.id));
  assert.deepEqual([touchedBy(grown.g, beside.d.g, false), touchedBy(beside.d.g, grown.g, false)], [[inside.id], [inside.id]]);
  // A structure stretched or moved by itself is what was done.
  const wider = { ...d, g: Gr.cambiarNodo(d.g, id, (node) => ({ ...node, tam: { ancho: 300, alto: 160 } })) };
  assert.ok(touchedBy(d.g, wider.g, false).includes(id));
  assert.ok(touchedBy(inside.d.g, Gr.mover(inside.d.g, [id], 5, 5), false).includes(id));
  assert.equal(stepName(inside.d.g, move(inside.d, inside.id, 3, 0).g), "Move");
});

test("what is pushed inside a loop makes that loop grow", () => {
  const { d: base, id: outer } = withStructure("while-loop", [40, 40, 340, 300]);
  const made = Gr.crearEstructura(base.g, CAT, "while-loop", 80, 80, 200, 160);
  let d = { ...base, g: ED.fijarBordes(Gr.meter(made.g, CAT, [made.id], outer), CAT) };
  const inside = put(d, "add", 150, 150, made.id);
  const beside = put(inside.d, "add", 300, 150, outer);
  const [, , right] = edges(beside.d, inside.id);
  const grown = move(beside.d, inside.id, 360 - right, 0);
  assert.equal(edges(grown, beside.id)[0], 367);
  assert.equal(edges(grown, outer)[2], edges(grown, beside.id)[2] + 6);
});

test("in a Flat Sequence the frame grows, to the right moving those after it and to the left those before it", () => {
  const made = Gr.crearEstructura(ED.inicial().g, CAT, "flat-sequence", 80, 80, 200, 160);
  let g = Gr.fijarMarcos(made.g, CAT, made.id, [{ de: 0, ancho: 100 }, { ancho: 100 }]);
  g = Gr.cambiarNodo(g, made.id, (node) => ({ ...node, tam: { ...node.tam, ancho: 215 } }));
  let d = { ...ED.inicial(), g };
  const [first, second] = [put(d, "add", 110, 120, made.id, 0)].flatMap((one) => [one, put(one.d, "add", 220, 120, made.id, 1)]);
  d = second.d;
  assert.deepEqual(edges(d, made.id), [80, 80, 295, 240], "there is room");
  const widthsOf = (state) => nodeOf(state, made.id).config.marcos.map(({ ancho }) => ancho);
  const [, , right] = edges(d, first.id);
  const wider = move(d, first.id, 188 - right, 0);
  assert.deepEqual([widthsOf(wider), edges(wider, made.id)[2]], [[104, 100], 299]);
  assert.equal(edges(wider, second.id)[0], edges(d, second.id)[0] + 4, "the frame after it moves with what it holds");
  const [left] = edges(d, second.id);
  const leftwards = move(d, second.id, 185 - left, 0);
  assert.deepEqual([widthsOf(leftwards), edges(leftwards, made.id)[0], edges(leftwards, made.id)[2]], [[100, 106], 74, 295]);
  assert.equal(edges(leftwards, first.id)[0], edges(d, first.id)[0] - 6);
  assert.equal(edges(leftwards, second.id)[0], 185, "what was moved stays where it was let go");
  const down = move(d, first.id, 0, 240 - edges(d, first.id)[3]);
  assert.equal(edges(down, made.id)[3], 250, "10 px below what it holds");
});

test("a hidden frame of a Case counts as the one seen", () => {
  const { d, id } = withStructure("case-structure");
  const hidden = put(d, "add", 150, 150, id, 1);
  const [, , right] = edges(hidden.d, hidden.id);
  assert.equal(edges(move(hidden.d, hidden.id, 284 - right, 0), id)[2], 290);
});

test("a region grows with the structure in it, and the loop that holds the region too", () => {
  const { d: base, id: outer } = withStructure("while-loop", [40, 40, 400, 360]);
  const region = createContextRegion(base.g, CAT, 60, 50, 260, 220);
  const made = Gr.crearEstructura(region.g, CAT, "while-loop", 80, 80, 200, 160);
  let g = Gr.meter(made.g, CAT, [region.id, made.id], outer);
  g = ED.fijarBordes(Gr.cambiarNodo(g, made.id, (node) => ({ ...node, region: region.id })), CAT);
  const inside = put({ ...base, g }, "add", 150, 150, made.id);
  const [, , right] = edges(inside.d, inside.id);
  const grown = move(inside.d, inside.id, 440 - right, 0);
  assert.equal(edges(grown, made.id)[2], 446);
  assert.ok(edges(grown, region.id)[2] >= 446 && edges(grown, outer)[2] >= edges(grown, region.id)[2] + 6);
});

test("stretched by a handle, it stops at what it holds", () => {
  const { d, id } = withStructure();
  const inside = put(d, "add", 150, 150, id);
  const [left, top, right, bottom] = edges(inside.d, inside.id);
  const stretch = (state, side, from, to) => {
    const pressed = ED.pulsar({ ...state, seleccion: [id] }, CTX, { tipo: "asa", nodo: id, lado: side }, from);
    return ED.soltar(ED.moverA(pressed, CTX, to), CTX, { tipo: "fondo" }, to);
  };
  assert.deepEqual(edges(stretch(inside.d, "se", { x: 280, y: 240 }, { x: 100, y: 100 }), id), [80, 80, right + 6, bottom + 6]);
  assert.deepEqual(edges(stretch(inside.d, "nw", { x: 80, y: 80 }, { x: 260, y: 220 }), id), [left - 6, top - 6, 280, 240]);
  const free = { ...inside.d, g: Gr.cambiarNodo(inside.d.g, id, (node) => ({ ...node, config: { ...node.config, autoGrow: false } })) };
  assert.equal(edges(stretch(free, "e", { x: 280, y: 160 }, { x: 140, y: 160 }), id)[2], 140, "without Auto Grow it goes under it");
});

test("Auto Grow unticked: nothing grows, what sticks out is of the loop and is cut by its border; ticked again it grows at once", () => {
  const { d, id } = withStructure();
  const inside = put(d, "add", 150, 150, id);
  const choose = (state) => ED.orden(ED.abrirMenu(state, "context.while-loop", id, 0, 0), "context.while-loop.auto-grow", CTX);
  const ticked = (state) => ED.marcados(ED.abrirMenu(state, "context.while-loop", id, 0, 0), CTX).has("context.while-loop.auto-grow");
  const off = choose(inside.d);
  assert.deepEqual([ticked(inside.d), ticked(off)], [true, false]);
  const [, , right] = edges(off, inside.id);
  const out = move(off, inside.id, 284 - right, 0);
  assert.deepEqual(edges(out, id), [80, 80, 280, 240]);
  assert.equal(nodeOf(out, inside.id).dentro, id);
  const html = (state) => D.contenido(state, CTX, Gr.tipos(state.g, CAT));
  assert.match(html(out), /class="clipped" style="left:86px;top:86px;width:188px;height:148px"/);
  assert.doesNotMatch(html(off), /class="clipped"/);
  const touching = (state, x) => D.dentroDe(state.g, CTX, { x0: x, y0: 160, x1: x, y1: 160 });
  assert.deepEqual([touching(out, 283), touching(out, 270)], [[], [inside.id]], "a click finds only what is seen");
  const indicator = Gr.crearNodo(out.g, CAT, "indicator", 150, 200);
  const wired = Gr.conectar(Gr.meter(indicator.g, CAT, [indicator.id], id), CAT, { nodo: inside.id, puerto: "result", dir: "out" }, { nodo: indicator.id, puerto: "value", dir: "in" });
  assert.match(html({ ...out, g: wired.g }), /<clipPath id="wires-of-[^"]+"><rect x="80" y="80" width="200" height="160"\/>[\s\S]*clip-path="url\(#wires-of-/, "its wire is cut too");
  const text = aTexto(out.g, CAT);
  assert.equal(JSON.parse(text).layout.diagram[nodeOf(out, id).name]["auto-grow"], false);
  assert.equal(aTexto(leer(text, CAT), CAT), text, "it is kept in the file");
  const bytes = (g) => JSON.stringify(compilar(g, CAT));
  assert.equal(bytes(leer(text, CAT)), bytes(leer(aTexto(inside.d.g, CAT), CAT)), "and changes nothing of the program");
  const on = ED.withGrownStructures(out.g, choose(out), CTX);
  assert.deepEqual(edges(on, id), [80, 80, 290, 240]);
});
