// Visible Items ▸ Label of the constants of the diagram, measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2027-01-02-constant-labels.md),
// and the menu of a Boolean Constant, read there too.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import * as Gr from "../../core/model/graph.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import { CAT, INV } from "../helpers.mjs";
import { hover, menuRows } from "./menu-rows.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ".");
const ELSEWHERE = { x: 600, y: 600 };
/** The constants whose label was measured, and the menu of each. */
const CONSTANTS = [
  ["num-const", "numeric"], ["str-const", "string"], ["bool-const", "boolean"], ["enum-const", "enum"], ["ring-const", "ring"], ["arr-const", "array"], ["path-constant", "path"], ["cluster-constant", "cluster"],
];

const placed = (block) => {
  const d = ED.pulsar(ED.moverA(ED.coger(ED.inicial(), block), CTX, { x: 200, y: 200 }), CTX, { tipo: "fondo" }, { x: 200, y: 200 });
  return { ...ED.confirmar(d, CTX), seleccion: [] };
};
const constantOf = (d) => d.g.nodos[0];
const menuOn = (d) => ({ ...d, menu: { x: 10, y: 10, nodo: constantOf(d).id, puerto: null, raiz: D.menuDe(constantOf(d), null, d.g, false, CAT), abiertos: [] } });
/** Label picked in the constant's menu. */
const pick = (d) => {
  const open = menuOn(d);
  return ED.orden(hover(open, `${open.menu.raiz}.visible-items`), `${open.menu.raiz}.visible-items.label`, CTX, INV);
};
const isTicked = (d) => ED.marcados(menuOn(d), CTX).has(`${menuOn(d).menu.raiz}.visible-items.label`);
const typed = (d, text) => ED.confirmar([...text].reduce((state, key) => ED.teclear(state, key), d), CTX);
const drawn = (d) => D.contenido(d, CTX, Gr.tipos(d.g, CAT));

test("Visible Items Label shows a label with the caret in it, and one left empty goes", () => {
  for (const [block, name] of CONSTANTS) {
    const d = placed(block);
    assert.equal(menuOn(d).menu.raiz, `context.${name}-constant`);
    assert.deepEqual([constantOf(d).label, isTicked(d)], [undefined, false], name);
    const shown = pick(d);
    assert.deepEqual([constantOf(shown).label, shown.edicion.etiqueta, shown.edicion.texto, isTicked(shown)], [{ text: "" }, true, "", true], name);
    const box = D.cajaEtiqueta(constantOf(shown), CTX, shown.edicion, shown.g);
    assert.deepEqual([box.x, box.y + box.alto], [constantOf(shown).x, constantOf(shown).y], `${name}: on top of its box, by its left edge`);
    const left = ED.pulsar(shown, CTX, { tipo: "fondo" }, ELSEWHERE);
    assert.deepEqual([constantOf(left).label, isTicked(left)], [undefined, false], `${name}: nothing typed, no label`);
  }
});

test("a label hidden keeps its text and its place, and is not being typed when it is shown again", () => {
  for (const [block, name] of CONSTANTS) {
    const named = typed(pick(placed(block)), "alpha");
    assert.match(drawn(named), />alpha</, name);
    const moved = { ...named, g: Gr.fijarSitioEtiqueta(named.g, constantOf(named).id, "diagrama", 40, -30) };
    const hidden = pick(moved);
    assert.deepEqual([constantOf(hidden).label, isTicked(hidden), drawn(hidden).includes("alpha")], [{ text: "alpha", hidden: true }, false, false], name);
    const again = pick(hidden);
    assert.deepEqual([constantOf(again).label, constantOf(again).etiqueta, again.edicion, isTicked(again)], [{ text: "alpha" }, [40, -30], null, true], name);
  }
});

test("the file keeps a label, and that it is hidden", () => {
  const named = typed(pick(placed("num-const")), "alpha");
  const throughFile = (d) => leer(aTexto(d.g, CAT), CAT).nodos[0].label;
  assert.deepEqual(throughFile(named), { text: "alpha" });
  assert.deepEqual(throughFile(pick(named)), { text: "alpha", hidden: true });
});

test("a user event is called by the label of its constant, shown or hidden, and has no name without it", () => {
  const problems = (d) => {
    const event = Gr.crearNodo(d.g, CAT, "create-user-event", 400, 200);
    const { g, motivo } = Gr.conectar(event.g, CAT, { nodo: constantOf(d).id, puerto: "result", dir: "out" }, { nodo: event.id, puerto: "user-event-datatype", dir: "in" });
    assert.ok(!motivo, motivo);
    return (compilar(g, CAT).errores ?? []).map(({ motivo: why }) => why);
  };
  const named = typed(pick(placed("num-const")), "alpha");
  assert.deepEqual([problems(named), problems(pick(named))], [[], []]);
  assert.match(problems(placed("num-const")).join(), /has no label/);
});

test("a Boolean Constant has its measured menu, with the rows that are not built greyed", () => {
  const rows = menuRows(menuOn(placed("bool-const")));
  assert.deepEqual(rows.map(({ label }) => label), [
    "Visible Items", "Change to Control", "Change to Indicator", "Change to Array", "Make Type Def.", "Description and Tip...", "Boolean Palette", "Create", "Replace", "Data Operations", "Advanced", "Properties",
  ]);
  assert.deepEqual(rows.filter(({ greyed }) => !greyed).map(({ label }) => label), ["Visible Items"]);
});
