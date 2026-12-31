// The Map and Set controls and indicators on the Front Panel (DT-179): the palette, their boxes, what they show, the bar, how they show more
// elements, their types and their menus. Every measure comes from labview-captures/reports/2026-12-31-collections-panel.md and its captures
// (local evidence, never committed).

import assert from "node:assert/strict";
import { test } from "node:test";

import * as CV from "../../core/model/control-values.ts";
import * as Gr from "../../core/model/graph.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import { esHueco } from "../../editor/src/common/labview-inventory.mjs";
import * as P from "../../editor/src/front-panel/front-panel.mjs";
import * as PO from "../../editor/src/front-panel/panel-operation.mjs";
import * as RV from "../../editor/src/window/run-values.mjs";
import { CAT, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ".");
const FOLDER = "palette.controls.modern.data-containers";
const MENU = "context.collection-control";
const [NUMBER_MENU, STRING_MENU] = ["context.collection-element", "context.collection-element-string"];
const TEXT_MAP = { map: { key: "string", value: "i32" } };
const [THREE_PAIRS, THREE_NUMBERS] = [[["alpha", 1000], ["beta", 20], ["c", 3]], [5, 7, 9]];
const CORNER = { x: 100, y: 100 };

/** The panel with only an object `block`, its corner at (100, 100), holding `value` now. */
function panelWith(block, config, value) {
  const { g } = Gr.crearEnPanel(Gr.nuevo(), CAT, block, CORNER.x, CORNER.y, "It", config);
  const id = g.nodos[0].id;
  return P.inicial(value === undefined ? g : CV.setCurrentValue(g, id, value));
}
const only = (p) => p.g.nodos[0];
const html = (p) => P.objectHtml(p, CTX, only(p).id);
const sizeOf = (p) => { const { ancho, alto } = P.caja(only(p)); return [ancho, alto]; };
/** The places drawn, each its text, "" and all, and with a "-" before it when no element is there. */
const places = (p) => [...html(p).matchAll(/<span class="sd-place ([^"]*)"[^>]*><span class="sd-field"><span class="sd-value">([^<]*)</g)].map(([, classes, text]) => (classes.includes("sd-empty") ? `-${text}` : text));
const steps = (p) => [...html(p).matchAll(/data-paso="(-?1)"/g)].map(([, step]) => Number(step));
const press = (p, target, at = { x: 0, y: 0 }) => P.soltar(P.pulsar(p, CTX, { id: only(p).id, ...target }, at), CTX, { tipo: "fondo" }, at);
const step = (p, by) => press(p, { tipo: "paso", paso: by });

test("Data Containers has the Set and the Map, typed as LabVIEW's, with their boxes", () => {
  const looks = { set: [{ set: "string" }, "Set", [114, 75]], map: [TEXT_MAP, "Map", [178, 75]] };
  for (const [name, [type, label, size]] of Object.entries(looks)) {
    const entry = INV.entrada(`${FOLDER}.${name}`);
    assert.ok(!esHueco(entry));
    const at = { x: 300, y: 300 };
    const p = P.confirmar(P.pulsar(P.moverA(P.coger(P.inicial(), entry.bloque, entry.config), CTX, at), CTX, { tipo: "fondo" }, at));
    assert.deepEqual([only(p).tipo, only(p).config.type, only(p).label.text, sizeOf(p)], [`${name}-control`, type, label, size]);
    assert.match(html(p), />Size: 0</);
    assert.deepEqual(places(p), name === "set" ? ["-"] : ["-", "-0"]);
    assert.deepEqual(steps(p), [], "with nothing to go through, its arrows are off");
  }
});

test("an indicator is as measured, a number's place narrower than a string's", () => {
  assert.deepEqual(sizeOf(panelWith("set-indicator", { type: { set: "i32" } })), [64, 71]);
  assert.deepEqual(sizeOf(panelWith("map-indicator", { type: TEXT_MAP })), [174, 71]);
  assert.deepEqual(sizeOf(panelWith("set-control", { type: { set: "string" }, visibles: [6, 1] })), [130, 189]);
});

test("it shows how many elements it has and the first in order; an arrow moves one, until none is seen", () => {
  let p = panelWith("map-indicator", { type: TEXT_MAP }, THREE_PAIRS);
  assert.match(html(p), />Size: 3</);
  const seen = [];
  for (let turn = 0; turn < 6; turn++, p = step(p, 1)) seen.push([places(p), steps(p)]);
  assert.deepEqual(seen, [
    [["alpha", "1000"], [1]], [["beta", "20"], [-1, 1]], [["c", "3"], [-1, 1]], [["-", "-0"], [-1]], [["-", "-0"], [-1]], [["-", "-0"], [-1]],
  ]);
  assert.deepEqual(places(step(p, -1)), ["c", "3"]);
});

test("with all its elements in sight there is nothing to go through, and the places after the last are greyed", () => {
  const p = panelWith("map-indicator", { type: TEXT_MAP, visibles: 4 }, THREE_PAIRS);
  assert.deepEqual(places(p), ["alpha", "1000", "beta", "20", "c", "3", "-", "-0"]);
  assert.deepEqual(steps(p), []);
  assert.equal(sizeOf(p)[0], 4 * 160 + 14, "160 px from one to the next");
});

test("a press on the bar takes its thumb there, and one that shows less than it did stays inside", () => {
  const many = Array.from({ length: 1000 }, (_, index) => index);
  const p = panelWith("set-indicator", { type: { set: "i32" }, visibles: 4 }, many);
  const pressAt = (x) => press(p, { tipo: "barra" }, { x: CORNER.x + x, y: CORNER.y + 55 });
  assert.equal(only(pressAt(7 + 200 - 17)).config.indice, 1000, "the end of the track is past the last one");
  const middle = only(pressAt(7 + 100)).config.indice;
  assert.ok(middle > 400 && middle < 600, `${middle}`);
  assert.equal(only(press(pressAt(7 + 100), { tipo: "barra" }, { x: CORNER.x + 7 + 17, y: CORNER.y + 55 })).config.indice, undefined);
  const narrow = panelWith("set-indicator", { type: { set: "i32" } }, THREE_NUMBERS);
  assert.equal(only(press(narrow, { tipo: "barra" }, { x: CORNER.x + 7 + 16 + 14, y: CORNER.y + 55 })).config.indice, undefined, "on the thumb itself nothing moves");
  const shorter = { ...pressAt(7 + 200 - 17), valores: { [only(p).id]: [1, 2] } };
  assert.deepEqual(places(shorter), ["-0", "-0", "-0", "-0"]);
  assert.deepEqual(places(step(shorter, -1)), ["2", "-0", "-0", "-0"]);
});

test("while it runs, a map shows what the Run gives and its bar works; when it ends, that is its value", () => {
  const p = { ...panelWith("map-indicator", { type: TEXT_MAP }), valores: {} };
  const { id } = only(p);
  const running = { ...p, valores: { [id]: THREE_PAIRS } };
  assert.deepEqual(places(running), ["alpha", "1000"]);
  const { panel } = PO.pressWhileRunning(running, CTX, { tipo: "paso", id, paso: 1 }, CORNER);
  assert.deepEqual(places(panel), ["beta", "20"]);
  assert.equal(PO.pressWhileRunning(running, CTX, { tipo: "lugar", id, lugar: "key" }, CORNER).panel, running, "nothing is typed into it");
  assert.deepEqual(CV.currentValue(RV.afterRun(running.g, running.valores).graph.nodos[0]), THREE_PAIRS);
});

test("a press on a place selects the object and moves it, and does not type", () => {
  const p = panelWith("set-control", { type: { set: "string" } });
  const { id } = only(p);
  const pressed = P.pulsar(p, CTX, { tipo: "lugar", id, lugar: "element" }, { x: 130, y: 135 });
  assert.deepEqual([pressed.seleccion, pressed.edicion], [[id], null]);
  assert.deepEqual(only(P.soltar(P.moverA(pressed, CTX, { x: 140, y: 140 }), CTX, { tipo: "fondo" }, { x: 140, y: 140 })).panel, { ...only(p).panel, x: 110, y: 105 });
});

/** The object after its handle on `side` is dragged by (dx, dy), and the handles it has then. */
function stretched(p, side, dx, dy) {
  const from = { x: 200, y: 200 };
  const to = { x: from.x + dx, y: from.y + dy };
  const target = { tipo: "asa-control", id: only(p).id, lado: side };
  const done = P.soltar(P.moverA(P.pulsar(p, CTX, target, from), CTX, to), CTX, { tipo: "fondo" }, to);
  return { p: done, config: only(done).config, panel: [only(done).panel.x, only(done).panel.y], handles: [...html(done).matchAll(/data-asa-control="(\w+)"/g)].map(([, name]) => name) };
}

test("a handle shows more elements, side by side or one under another and never both", () => {
  const p = panelWith("set-control", { type: { set: "string" } });
  assert.equal(stretched(p, "e", 0, 0).handles.length, 8);
  const wide = stretched(p, "e", 210, 0);
  assert.deepEqual([wide.config.visibles, wide.panel, wide.handles], [3, [100, 100], ["w", "e"]]);
  const tall = stretched(p, "s", 0, 5 * 26 + 3);
  assert.deepEqual([tall.config.visibles, sizeOf(tall.p), tall.handles], [[6, 1], [130, 189], ["n", "s"]]);
  assert.match(html(tall.p), /sd-bar sd-vertical/);
  assert.deepEqual(stretched(p, "se", 100, 260).config.visibles, 2, "no grid");
  const toTheLeft = stretched(p, "w", -200, 0);
  assert.deepEqual([toTheLeft.config.visibles, toTheLeft.panel], [3, [-100, 100]], "the right edge stays");
  assert.deepEqual(stretched(p, "n", 0, -26).panel, [100, 100 + 75 - sizeOf(stretched(p, "n", 0, -26).p)[1]], "and the lower one");
  const back = stretched(wide.p, "e", -900, 0);
  assert.deepEqual([back.config.visibles, sizeOf(back.p)], [undefined, [114, 75]], "one at least");
});

/** `p` with a control `block` of the palette let go at (x, y). */
const droppedAt = (p, block, x, y, config) => P.pulsar(P.moverA(P.coger(p, block, config), CTX, { x, y }), CTX, { tipo: "fondo" }, { x, y });

test("a control dropped on a place of a map or a set gives it its type, and the object is empty again", () => {
  const map = panelWith("map-control", { type: TEXT_MAP, indice: 2 }, THREE_PAIRS);
  const shown = { ...map, valores: { [only(map).id]: THREE_PAIRS } };
  const typed = (block, x, y, config) => droppedAt(shown, block, x, y, config);
  const value = typed("control", 100 + 130, 100 + 35);
  assert.equal(value.g.nodos.length, 1);
  assert.deepEqual([only(value).config, CV.currentValue(only(value)), value.edicion], [{ type: { map: { key: "string", value: "number" } } }, undefined, null]);
  assert.match(html(value), />Size: 0</);
  assert.deepEqual(only(typed("bool-control", 150, 135, { style: "push-button" })).config.type, { map: { key: "boolean", value: "i32" } });
  assert.deepEqual(only(typed("path-control", 230, 135)).config.type, { map: { key: "string", value: "path" } });
  assert.deepEqual(only(typed("set-control", 230, 135, { type: { set: "i32" } })).config.type, { map: { key: "string", value: { set: "i32" } } });
  for (const [block, x, y, config] of [["control", 150, 110], ["control", 212, 135], ["waveform-graph", 230, 135], ["arr-control", 230, 135, { type: { array: "void" } }]]) {
    const loose = typed(block, x, y, config);
    assert.deepEqual([loose.g.nodos.length, only(loose).config.type], [2, TEXT_MAP], `${block} at ${x}, ${y} stays loose`);
  }
});

const menuOf = (p, place) => ED.abrirMenuDelPanel(p, P.menuDe(only(p), false, place), only(p).id, 0, 0, place);
const rowsOf = (p, id) => { const { ocultos, rotulos } = ED.variantes(p, CTX, INV); return INV.hijos(id).filter((row) => !ocultos?.has(row.id)).map((row) => rotulos?.get(row.id) ?? row.etiqueta); };
const pick = (p, row) => ED.orden(p, `${p.menu.raiz}.${row}`, CTX, INV);

test("the frame has LabVIEW's menu, a map's and a set's", () => {
  const map = menuOf(panelWith("map-control", { type: TEXT_MAP }));
  assert.equal(map.menu.raiz, MENU);
  assert.deepEqual(rowsOf(map, MENU), [
    "Visible Items", "Find Terminal", "Change to Indicator", "Change to Array", "Make Type Def.", "Description and Tip...", "Create", "Replace", "Data Operations", "Advanced",
    "Fit Control to Pane", "Scale Object with Pane", "Auto Arrange Key Value", "Properties",
  ]);
  assert.deepEqual(rowsOf(map, `${MENU}.visible-items`), ["Label", "Caption", "Size", "Vertical Scrollbar", "Horizontal Scrollbar", "Discriminator"]);
  assert.deepEqual(rowsOf(map, `${MENU}.data-operations`), ["Reinitialize to Default Value", "Make Current Value Default", "Cut Data", "Copy Data", "Paste Data", "Empty Map"]);
  const set = menuOf(panelWith("set-indicator", { type: { set: "i32" } }));
  assert.ok(rowsOf(set, MENU).includes("Change to Control") && !rowsOf(set, MENU).includes("Auto Arrange Key Value"));
  assert.deepEqual(rowsOf(set, `${MENU}.data-operations`).at(-1), "Empty Set");
  assert.ok(rowsOf(set, `${MENU}.advanced`).includes("Hide Indicator"));
  assert.ok(!rowsOf(set, `${MENU}.visible-items`).includes("Discriminator"));
  const marks = (p) => [...ED.marcados(p, CTX)].map((id) => id.slice(MENU.length + 1)).filter((row) => row !== "view-as-icon").sort();
  assert.deepEqual(marks(map), ["visible-items.discriminator", "visible-items.horizontal-scrollbar", "visible-items.label", "visible-items.size"]);
  assert.ok(marks(menuOf(panelWith("set-control", { type: { set: "i32" }, visibles: [2, 1] }))).includes("visible-items.vertical-scrollbar"));
});

test("a place that holds a number or a string has a menu of its own, and Representation changes its type", () => {
  const p = panelWith("map-control", { type: TEXT_MAP }, THREE_PAIRS);
  assert.deepEqual(["key", "value"].map((place) => menuOf(p, place).menu.raiz), [STRING_MENU, NUMBER_MENU]);
  assert.equal(menuOf(panelWith("set-control", { type: { set: "path" } }), "element").menu.raiz, MENU);
  assert.ok(ED.marcados(menuOf(p, "key"), CTX).has(`${STRING_MENU}.normal-display`));
  const number = menuOf(p, "value");
  assert.ok(ED.marcados(number, CTX).has(`${NUMBER_MENU}.representation.i32`));
  const retyped = pick(number, "representation.dbl");
  assert.deepEqual([only(retyped).config.type, CV.currentValue(only(retyped)), retyped.menu], [{ map: { key: "string", value: "number" } }, undefined, null]);
  assert.deepEqual(CV.currentValue(only(pick(number, "representation.i32"))), THREE_PAIRS, "the one it has changes nothing");
});

test("Change to Control turns an indicator into a control and back", () => {
  const p = panelWith("set-indicator", { type: { set: "i32" } }, THREE_NUMBERS);
  const control = pick(menuOf(p), "change-to-indicator");
  assert.deepEqual([only(control).tipo, CV.currentValue(only(control))], ["set-control", THREE_NUMBERS]);
  assert.equal(only(pick(menuOf(control, "element"), "change-to-indicator")).tipo, "set-indicator", "from its place too");
});

test("Data Operations keeps what a Run left as the default, goes back to it and empties the object", () => {
  const p = panelWith("map-control", { type: TEXT_MAP }, THREE_PAIRS);
  const kept = pick(menuOf(p), "data-operations.make-current-value-default");
  assert.deepEqual(only(kept).config.value, THREE_PAIRS);
  const read = leer(aTexto(kept.g, CAT), CAT);
  assert.deepEqual(read.nodos[0].config.value, THREE_PAIRS, "the file has it");
  const empty = pick(menuOf(kept), "data-operations.empty-map");
  assert.deepEqual([CV.currentValue(only(empty)), places(empty)], [[], ["-", "-0"]]);
  assert.deepEqual(CV.currentValue(only(pick(menuOf(empty), "data-operations.reinitialize-to-default-value"))), THREE_PAIRS);
});

test("the file keeps how many it shows and from which", () => {
  const { g } = panelWith("set-control", { type: { set: "i32" }, visibles: [3, 1], indice: 2 });
  const { type, visibles, indice } = leer(aTexto(g, CAT), CAT).nodos[0].config;
  assert.deepEqual({ type, visibles, indice }, { type: { set: "i32" }, visibles: [3, 1], indice: 2 });
});

test("a value of any type has its text in a place, and one too long says so", () => {
  const measured = { ...CTX, medir: (text) => text.length * 6 };
  const shownAs = (type, value) => places(panelWith("set-indicator", { type: { set: type } }, [value]))[0];
  assert.deepEqual([shownAs("boolean", true), shownAs({ enum: ["Bake", "Grill"] }, 1), shownAs({ array: "i32" }, [1, 2]), shownAs({ set: "i32" }, [1]), shownAs("i64", 2n ** 60n)], ["T", "Grill", "[2]", "{1}", "1152921504606846976"]);
  const long = panelWith("set-control", { type: { set: "string" } }, ["a text that is longer than its place <b>"]);
  assert.match(P.objectHtml(long, measured, only(long).id), /sd-cut.*&lt;b&gt;/);
  assert.doesNotMatch(P.objectHtml(panelWith("set-control", { type: { set: "string" } }, ["short"]), measured, only(long).id), /sd-cut/);
});

test("an array of sets says how many each has, and nothing is typed into it", () => {
  const p = panelWith("arr-control", { type: { array: { set: "i32" } }, visibles: 2 }, [[1, 2, 3]]);
  assert.match(html(p), />\{3\}<.*>\{0\}</);
  assert.equal(P.editarElemento(p, CTX, only(p).id, 0, false), p);
});
