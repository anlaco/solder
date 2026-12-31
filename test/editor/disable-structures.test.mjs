// The Diagram Disable and Conditional Disable Structures in the editor (DT-150), as measured in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2026-12-24-disable-structures.md).

import assert from "node:assert/strict";
import { test } from "node:test";
import * as Gr from "../../core/model/graph.ts";
import { symbolsFor } from "../../core/model/conditional-symbols.ts";
import * as CD from "../../editor/src/block-diagram/configure-condition-dialog.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as MD from "../../editor/src/window/modal-dialog.mjs";
import { collect } from "../../editor/src/debugging/error-list.mjs";
import { CAT as ANY, INV } from "../helpers.mjs";

const CAT = { ...ANY, symbols: symbolsFor("linux") };
const CTX = { cat: CAT, glifos: D.glifosPorBloque(INV), medir: (text) => text.length * 6 };
const BACKGROUND = { tipo: "fondo" };
const DIAGRAM = "diagram-disable-structure";
const CONDITIONAL = "conditional-disable-structure";
const nodeOf = (g, id) => g.nodos.find((node) => node.id === id);
const framesOf = (d, id) => nodeOf(d.g, id).config.marcos;

/** A structure drawn with the mouse from (100, 100) to (300, 250) on the diagram `g`. */
function placed(block, g = Gr.nuevo()) {
  let d = { ...ED.inicial(), g, accion: { tipo: "colocar", bloque: block } };
  for (const p of [{ x: 100, y: 100 }, { x: 300, y: 250 }]) d = ED.soltar(ED.pulsar(d, CTX, BACKGROUND, p), CTX, BACKGROUND, p);
  return { d, id: d.g.nodos.find((node) => node.tipo === block).id };
}

const pick = (d, id, row) => {
  const root = D.menuDe(nodeOf(d.g, id), null, d.g, false, CAT);
  return ED.orden({ ...d, menu: { raiz: root, nodo: id, x: 5, y: 6 } }, `${root}.${row}`, CTX);
};
const variants = (d, id) => ED.variantes({ ...d, menu: { raiz: D.menuDe(nodeOf(d.g, id), null, d.g, false, CAT), nodo: id } }, CTX);
const isShown = (d, id, row) => ![...variants(d, id).ocultos].some((hidden) => hidden.endsWith(`.${row}`));
const listOf = (d, id) => [...D.contenido({ ...d, lista: { nodo: id, x: 0, y: 0 } }, CTX, Gr.tipos(d.g, CAT)).matchAll(/item-marco[^>]*><span[^>]*>([^<]*)</g)].map((match) => match[1]);

test("the two structures are placed from the palette with LabVIEW's frames", () => {
  for (const [block, texts, listed] of [[DIAGRAM, ["Disabled", "Enabled"], ["Disabled", "[*]Enabled"]], [CONDITIONAL, ["Default"], ["[*]Default"]]]) {
    assert.ok(INV.resolver(`palette.functions.programming.structures.${block}`).bloque === block);
    const inside = Gr.crearNodo(Gr.nuevo(), CAT, "add", 180, 170);
    const { d, id } = placed(block, inside.g);
    assert.deepEqual(D.textosMarcos(nodeOf(d.g, id)), texts);
    assert.deepEqual(listOf(d, id), listed);
    assert.deepEqual([nodeOf(d.g, inside.id).dentro, nodeOf(d.g, inside.id).marco], [id, 0], "what it is drawn around goes into the frame shown");
  }
});

test("the menu adds, enables, disables and deletes subdiagrams", () => {
  const { d, id } = placed(DIAGRAM);
  const added = pick(d, id, "add-subdiagram-after");
  assert.deepEqual([framesOf(added, id), nodeOf(added.g, id).config.activo], [[{}, {}, { enabled: true }], 1], "a Disabled one, which is shown");
  assert.ok(isShown(added, id, "enable-this-subdiagram") && !isShown(added, id, "disable-this-subdiagram"));
  const enabled = pick(added, id, "enable-this-subdiagram");
  assert.deepEqual(framesOf(enabled, id), [{}, { enabled: true }, {}], "the old one is Disabled");
  assert.ok(isShown(enabled, id, "disable-this-subdiagram") && !isShown(enabled, id, "enable-this-subdiagram"));
  for (const row of ["disable-this-subdiagram", "delete-this-subdiagram"]) {
    const none = pick(enabled, id, row);
    assert.ok(framesOf(none, id).every((frame) => !frame.enabled), row);
    const rows = collect({ graph: none.g, catalog: CAT, resolved: Gr.tipos(none.g, CAT) });
    assert.match(rows[0].text, /no subdiagram is enabled/);
    assert.equal(rows[0].target.node, id);
  }
  const one = pick(pick(d, id, "delete-this-subdiagram"), id, "delete-this-subdiagram");
  assert.equal(framesOf(one, id).length, 1, "the last one stays");
});

const OS_LINUX = { symbol: "OS", operator: "==", value: "Linux" };

/** The dialog after clicking its parts and typing its keys, a text for each part. */
const typed = (d, ...steps) => steps.reduce((state, step) => {
  const open = MD.openDialog(state, null);
  const intent = step.click ? MD.clickIntent(open, `dialog.configure-condition.${step.click}`) : MD.keyIntent(open, { key: step.key });
  return { ...state, conditionDialog: intent?.dialog ?? state.conditionDialog, intent };
}, d);
const text = (word) => [...word].map((key) => ({ key }));

test("Configure Condition writes the conditions of the subdiagram, or of a new one", () => {
  const { d, id } = placed(CONDITIONAL);
  const open = pick(d, id, "add-subdiagram-after");
  assert.deepEqual(open.conditionDialog.rows, [{ symbol: "TARGET_TYPE", operator: "==", value: "" }]);
  assert.equal(typed(open, { click: "ok" }).intent, null, "OK waits for a value");
  const filled = typed(open, { click: "arrow-0" }, { click: "option-3" }, { click: "value-0" }, ...text("Linux"), { click: "add-0" }, { click: "join-1" }, { click: "option-1" }, { click: "operator-1" }, { click: "option-1" }, { click: "value-1" }, ...text("x"));
  assert.deepEqual(typed(filled, { click: "ok" }).intent, { accept: true });
  const g = MD.accepted(MD.openDialog(filled, null), filled.g);
  const second = { symbol: "TARGET_TYPE", operator: "!=", value: "x", join: "or" };
  assert.deepEqual(nodeOf(g, id).config, { marcos: [{ default: true }, { conditions: [OS_LINUX, second] }], activo: 1 });
  assert.equal(D.textosMarcos(nodeOf(g, id))[1], "OS==Linux||TARGET_TYPE!=x");
  const edited = pick({ ...ED.inicial(), g }, id, "edit-condition-for-this-subdiagram");
  assert.deepEqual(edited.conditionDialog.rows, [OS_LINUX, second], "it opens again with what it has");
  const asDefault = typed(edited, { click: "remove-1" }, { click: "make-default" });
  assert.deepEqual(nodeOf(CD.apply(g, asDefault.conditionDialog), id).config.marcos, [{}, { conditions: [OS_LINUX], default: true }], "only one is the Default");
  assert.deepEqual(typed(edited, { key: "Escape" }).intent, { cancel: true });
  assert.match(CD.view(INV, filled.conditionDialog), /width:577px;height:188px/);
});

test("the Conditional Disable's menu moves the Default and opens Configure Condition", () => {
  const start = placed(CONDITIONAL);
  const { id } = start;
  assert.ok(variants(start.d, id).desactivados.has("context.conditional-disable-structure.delete-this-subdiagram"));
  const d = { ...start.d, g: Gr.fijarConfig(start.d.g, id, { marcos: [{ default: true }, { conditions: [OS_LINUX] }], activo: 1 }) };
  assert.deepEqual(listOf(d, id), ["Default", "[*]OS==Linux"]);
  const moved = pick(d, id, "make-this-the-default-subdiagram");
  assert.deepEqual(D.textosMarcos(nodeOf(moved.g, id)), ["", "OS==Linux, Default"], "the former one is left with no condition");
  assert.match(collect({ graph: moved.g, catalog: CAT, resolved: Gr.tipos(moved.g, CAT) })[0].text, /has no condition/);
  assert.ok(isShown(moved, id, "remove-default") && !isShown(d, id, "remove-default"));
  assert.deepEqual(framesOf(pick(moved, id, "remove-default"), id), [{}, { conditions: [OS_LINUX] }]);
});

/** `add` inside the frame `frame` of the structure, between a constant and an indicator outside, through its tunnels. */
function wiredThrough(frame) {
  const start = placed(DIAGRAM);
  let g = Gr.fijarConfig(start.d.g, start.id, { activo: frame });
  const put = (type, x, y, inside) => {
    const node = Gr.crearNodo(g, CAT, type, x, y);
    g = inside ? Gr.meter(node.g, CAT, [node.id], inside, frame) : node.g;
    return node.id;
  };
  const [source, middle, sink] = [put("const", 20, 160), put("increment", 180, 160, start.id), put("indicator", 400, 160)];
  const wire = (from, output, to, input) => (g = Gr.conectarCruzando(g, CAT, { nodo: from, puerto: output, dir: "out" }, { nodo: to, puerto: input, dir: "in" }).g);
  wire(source, "result", middle, "x");
  wire(middle, "result", sink, "value");
  return { d: { ...ED.inicial(), g }, id: start.id, source, middle, sink };
}

test("removing the structure keeps what is shown, wired through", () => {
  const { d, id, source, middle, sink } = wiredThrough(0);
  const { g } = pick(d, id, "remove-diagram-disable-structure");
  assert.deepEqual(g.nodos.map((node) => node.id).sort(), [source, middle, sink].sort());
  assert.deepEqual(g.cables.map((wire) => [wire.de.nodo, wire.a.nodo]), [[source, middle], [middle, sink]]);
  assert.equal(nodeOf(g, middle).dentro, undefined);
  const other = pick({ ...d, g: Gr.fijarConfig(d.g, id, { activo: 1 }) }, id, "remove-diagram-disable-structure").g;
  assert.ok(!nodeOf(other, middle), "what is not shown goes, whether it was the one that ran or not");
  assert.ok(other.cables.every((wire) => Gr.esSuelto(wire.de)), "and the wire that came out of it is broken");
});

test("replacing one Disable structure with the other keeps its frames", () => {
  const { d, id, middle } = wiredThrough(1);
  const conditional = pick(d, id, "replace-with-conditional-disable-structure");
  assert.deepEqual([nodeOf(conditional.g, id).tipo, framesOf(conditional, id)], [CONDITIONAL, [{}, { default: true }]]);
  assert.equal(nodeOf(conditional.g, middle).marco, 1);
  assert.deepEqual(framesOf(pick(conditional, id, "replace-with-diagram-disable-structure"), id), [{}, { enabled: true }]);
});

test("what is in a frame that does not run is dimmed, its tunnels are not, and it is not in the Error List", () => {
  for (const [frame, dimmed] of [[0, true], [1, false]]) {
    const { d, id, middle } = wiredThrough(frame);
    const unwired = Gr.crearNodo(d.g, CAT, "add", 180, 200);
    const g = Gr.meter(unwired.g, CAT, [unwired.id], id, frame);
    const html = D.contenido({ ...d, g }, CTX, Gr.tipos(g, CAT));
    const classOf = (node) => new RegExp(`class="([^"]*)" data-nodo="${node}"`).exec(html)[1];
    assert.equal(/disabled-code/.test(classOf(middle)), dimmed);
    assert.equal(/disabled-code/.test(classOf(g.nodos.find((node) => node.tipo === "tunnel-in").id)), false);
    assert.equal(/class="cable[^"]*disabled-code/.test(html), dimmed);
    const rows = collect({ graph: g, catalog: CAT, resolved: Gr.tipos(g, CAT) }).filter((row) => row.target?.node === unwired.id);
    assert.equal(rows.length, dimmed ? 0 : 1);
  }
});
