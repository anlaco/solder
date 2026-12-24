// The stacked elements of a shift register in the editor (DT-149), as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-24-stacked-shift-registers.md).

import assert from "node:assert/strict";
import { test } from "node:test";
import * as Gr from "../../core/model/graph.ts";
import { withRegisterElements } from "../../core/model/shift-register.ts";
import { PARTLY_INITIALIZED_REASON } from "../../core/model/shift-register-elements.ts";
import { compilar } from "../../core/compiler/compiler.ts";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import { collect } from "../../editor/src/debugging/error-list.mjs";
import { CAT } from "../helpers.mjs";

const CTX = { cat: CAT, medir: (text) => text.length * 6 };
const TOP = 100;
const HEIGHT = 12;
const [VALUE, INIT] = ["value", "init"];
const on = (port, element) => (element ? `${port}-${element}` : port);

/** A For Loop with a register of `elements` elements; those in `wired` have a constant outside and an indicator inside. */
function scene(elements, wired) {
  let g = Gr.nuevo();
  const add = (type, inside) => {
    const placed = Gr.crearNodo(g, CAT, type, 20, 20);
    g = inside ? Gr.meter(placed.g, CAT, [placed.id], inside) : placed.g;
    return placed.id;
  };
  const wire = (from, output, to, input) => (g = Gr.conectar(g, CAT, { nodo: from, puerto: output, dir: "out" }, { nodo: to, puerto: input, dir: "in" }).g);
  const loop = Gr.crearEstructura(g, CAT, "for-loop", 50, 50, 200, 150);
  const pair = Gr.crearRegistro(loop.g, CAT, loop.id, TOP);
  g = { ...pair.g, nodos: pair.g.nodos.map((node) => (node.id === pair.izquierdo ? withRegisterElements(node, elements) : node)) };
  const [initial, read] = [{}, {}];
  for (const element of wired) {
    wire(initial[element] = add("const"), "result", pair.izquierdo, on(INIT, element));
    wire(pair.izquierdo, on(VALUE, element), read[element] = add("indicator", loop.id), "value");
  }
  return { d: { ...ED.inicial(), g }, left: pair.izquierdo, right: pair.derecho, initial, read };
}

const nodeOf = (g, id) => g.nodos.find((node) => node.id === id);
const elementsOf = (g, id) => nodeOf(g, id).config.stack ?? 1;
/** The place on the stack of the element whose initial value is the constant `id`: its wire's input. */
const inputOf = (g, id) => g.cables.find((wire) => wire.de.nodo === id)?.a;
const outputOf = (g, id) => g.cables.find((wire) => wire.a.nodo === id)?.de;
const menuOn = ({ d }, id, element = 0) => ({ ...d, menu: { raiz: "context.shift-register", nodo: id, x: 5, y: 6, en: { x: 55, y: TOP + HEIGHT * element + 5 } } });
const pick = (state, row) => ED.orden(state, `context.shift-register.${row}`, CTX);

test("Add Element on a shift register puts one below the one clicked, and each wire stays with its element", () => {
  const s = scene(3, [0, 1, 2]);
  const { g } = pick(menuOn(s, s.left, 1), "add-element");
  assert.equal(elementsOf(g, s.left), 4);
  assert.deepEqual([0, 1, 2].map((element) => inputOf(g, s.initial[element]).puerto), ["init", "init-1", "init-3"]);
  assert.deepEqual([0, 1, 2].map((element) => outputOf(g, s.read[element]).puerto), ["value", "value-1", "value-3"]);
  const appended = pick(menuOn(s, s.right), "add-element").g;
  assert.deepEqual([elementsOf(appended, s.left), inputOf(appended, s.initial[2]).puerto], [4, "init-2"], "on the right terminal it goes at the bottom");
});

test("Remove Element leaves its wires broken, and the elements below become one turn newer", () => {
  const s = scene(3, [0, 1, 2]);
  const { g } = pick(menuOn(s, s.left, 1), "remove-element");
  assert.equal(elementsOf(g, s.left), 2);
  assert.ok(Gr.esSuelto(inputOf(g, s.initial[1])) && Gr.esSuelto(outputOf(g, s.read[1])));
  assert.deepEqual([inputOf(g, s.initial[2]).puerto, outputOf(g, s.read[2]).puerto], ["init-1", "value-1"]);
  assert.equal(nodeOf(g, s.left).y, TOP);
  const withoutTop = pick(menuOn(s, s.left, 0), "remove-element").g;
  assert.deepEqual([nodeOf(withoutTop, s.left).y, nodeOf(withoutTop, s.right).y], [TOP + HEIGHT, TOP + HEIGHT], "the others stay where they were on the screen");
  assert.equal(inputOf(withoutTop, s.initial[1]).puerto, "init");
  const withoutLast = pick(menuOn(s, s.right), "remove-element").g;
  assert.ok(Gr.esSuelto(inputOf(withoutLast, s.initial[2])), "on the right terminal it takes the bottom one");
});

test("Remove All takes the whole register off and leaves its wires broken", () => {
  const s = scene(3, [0, 2]);
  const { g } = pick(menuOn(s, s.left, 1), "remove-all");
  assert.ok(!nodeOf(g, s.left) && !nodeOf(g, s.right));
  assert.equal(g.cables.length, 4);
  assert.ok(g.cables.every((wire) => Gr.esSuelto(wire.de) || Gr.esSuelto(wire.a)));
});

test("Remove Element is greyed with one element, and Replace with Feedback Node with more", () => {
  const greyed = (s, id) => [...ED.variantes(menuOn(s, id), CTX).desactivados].filter((row) => !row.includes(".create"));
  for (const [elements, row] of [[1, "remove-element"], [2, "replace-with-feedback-node"]]) {
    const s = scene(elements, [0]);
    for (const id of [s.left, s.right]) assert.deepEqual(greyed(s, id), [`context.shift-register.${row}`]);
    assert.equal(elementsOf(pick(menuOn(s, s.left), row).g, s.left), elements, "and picking it does nothing");
  }
});

/** Drags the handle on `side` of the left terminal by `dy` pixels. */
function dragged({ d, left }, side, dy) {
  const pressed = ED.pulsar(d, CTX, { tipo: "asa", nodo: left, lado: side }, { x: 58, y: TOP });
  return ED.moverA(pressed, CTX, { x: 58, y: TOP + dy }).g;
}

test("the handles grow the stack at either end, and shrink it down to the elements that are wired", () => {
  const s = scene(3, [0, 1]);
  assert.equal(elementsOf(dragged(s, "abajo", 26), s.left), 5);
  const fromTop = dragged(s, "arriba", -26);
  assert.deepEqual([elementsOf(fromTop, s.left), inputOf(fromTop, s.initial[0]).puerto], [5, "init-2"], "the new ones on top are the most recent");
  assert.deepEqual([nodeOf(fromTop, s.left).y, nodeOf(fromTop, s.right).y], [TOP - 2 * HEIGHT, TOP - 2 * HEIGHT]);
  assert.equal(elementsOf(dragged(s, "abajo", -100), s.left), 2);
  assert.equal(elementsOf(dragged(scene(3, []), "abajo", -100), s.left), 1);
});

test("a terminal of three elements is 16 by 36, with an arrow and a wire's place for each", () => {
  const { d, left } = scene(3, [0, 1, 2]);
  const { ancho, alto } = D.caja(nodeOf(d.g, left), CTX, undefined, d.g);
  assert.deepEqual([ancho, alto], [16, 36]);
  const terminals = D.terminales(nodeOf(d.g, left), CTX, undefined, d.g);
  assert.deepEqual(terminals.filter(({ dir }) => dir === "out").map(({ puerto, y }) => [puerto, y]), [["value", TOP + 6], ["value-1", TOP + 18], ["value-2", TOP + 30]]);
  const drawn = D.contenido(d, CTX, Gr.tipos(d.g, CAT));
  assert.equal([...drawn.matchAll(/register-handle/g)].length, 2);
});

test("some elements started and others not breaks the OVI, and the Error List says why", () => {
  for (const [wired, broken] of [[[0], true], [[1], true], [[0, 1], false], [[], false]]) {
    const { d: { g }, left } = scene(2, wired);
    const resolved = Gr.tipos(g, CAT);
    const errors = (compilar(g, CAT).errores ?? []).filter(({ motivo }) => motivo === PARTLY_INITIALIZED_REASON);
    assert.equal(errors.length, broken ? 1 : 0, `wired: ${wired}`);
    const rows = collect({ graph: g, catalog: CAT, resolved }).filter(({ target }) => target?.node === left);
    assert.equal(rows.length, broken ? 1 : 0);
    if (broken) assert.equal(Gr.ejecutable(g, CAT, resolved), false);
  }
});
