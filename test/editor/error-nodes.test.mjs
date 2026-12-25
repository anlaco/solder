// The error functions in the editor (DT-159): the General Error Handler, Find First Error and the Error Ring with its dialog and its menu, as
// measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-25-errors-and-run.md, local evidence, never committed).

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import * as ERD from "../../editor/src/block-diagram/error-ring-dialog.mjs";
import * as V from "../../editor/src/run-error-dialog/error-dialog-view.ts";
import { esHueco } from "../../editor/src/common/labview-inventory.mjs";
import { CAT, INV, buildOVI } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ".");
const PALETTE = "palette.functions.programming.dialog-and-user-interface";
const MENU = "context.error-ring";
const ringWith = (config) => {
  const { g, id } = buildOVI(CAT, (b) => b.node("ring", "error-ring", config));
  return { g, id: id.ring, node: g.nodos[0] };
};

test("the error functions go on the diagram with the size and the terminals LabVIEW gives them", () => {
  for (const [name, inputs, outputs] of [["general-error-handler", 10, 5], ["find-first-error", 3, 2]]) {
    const entry = INV.entrada(`${PALETTE}.${name}`);
    assert.ok(!esHueco(entry));
    const { g } = Gr.crearNodo(Gr.nuevo(), CAT, entry.bloque, 100, 100);
    const [node] = g.nodos;
    const { ancho, alto } = D.caja(node, CTX);
    assert.deepEqual([ancho, alto], [32, 32]);
    const terminals = D.terminales(node, CTX);
    assert.deepEqual([terminals.filter(({ dir }) => dir === "in").length, terminals.filter(({ dir }) => dir === "out").length], [inputs, outputs]);
    const errorIn = terminals.find(({ puerto }) => puerto === "error-in");
    assert.equal(errorIn.x, 100, "error in enters by the left side");
  }
});

test("an Error Ring says its code on the diagram, with an input for each specifier", () => {
  const box = (config) => D.caja(ringWith(config).node, CTX);
  assert.equal(box({}).alto, 22);
  assert.equal(box({ code: 7 }).ancho, 255, "a long text is cut at the widest box");
  assert.equal(box({ code: 5000, description: "%s %d" }).alto, 22 + 2 * 8);
  const html = (config) => D.contenido({ ...ED.inicial(), g: ringWith(config).g }, CTX);
  assert.match(html({}), /0: No Error/);
  assert.match(html({ code: 7 }), /7: LabVIEW: .*\.\.\./);
  const { node } = ringWith({ code: 5000, description: "%.2f of %s, %%" });
  const terminals = D.terminales(node, CTX);
  assert.deepEqual(terminals.map(({ puerto, dir }) => [puerto, dir]), [["parameter-0", "in"], ["parameter-1", "in"], ["error-out", "out"]]);
  assert.equal(terminals.at(-1).x, node.x + D.caja(node, CTX).ancho);
});

test("Select Error picks a code by its description, or takes one of the user's with its text", () => {
  const { g, id } = ringWith({});
  let { errorRingDialog: dialog } = ED.openErrorRing({ ...ED.inicial(), g }, id);
  const press = (part, clicks) => ERD.click(dialog, `dialog.select-error.${part}`, clicks);
  const type = (text) => { for (const character of text) dialog = ERD.key(dialog, { key: character }).dialog; };
  assert.deepEqual(ERD.rowsOf(dialog), [{ code: 0, text: "No Error" }]);
  dialog = press("range").dialog;
  assert.match(ERD.view(INV, dialog), /data-id="dialog\.select-error\.range-2">Custom Error Code/);
  dialog = press("range-1").dialog;
  const all = ERD.rowsOf(dialog).length;
  type("PERMISSION");
  assert.ok(ERD.rowsOf(dialog).length > 0 && ERD.rowsOf(dialog).length < all, "in capitals or not");
  assert.ok(ERD.rowsOf(dialog).some(({ code }) => code === 8));
  type("zzz");
  assert.equal(ERD.canAccept(dialog), false, "with no row there is no OK");
  assert.equal(press("ok"), null);
  dialog = press("range-1").dialog;
  dialog = press("code-7", 2);
  assert.equal(dialog.accept, true);
  assert.deepEqual(ERD.apply(g, dialog.dialog).nodos[0].config, { code: 7 });
  dialog = press.call(null, "x") ?? dialog.dialog;
  dialog = ERD.click(dialog, "dialog.select-error.range-2").dialog;
  dialog = { ...dialog, codeText: "" };
  assert.equal(ERD.canAccept(dialog), false);
  type("-5001");
  dialog = ERD.key(dialog, { key: "Tab" }).dialog;
  type("a%s");
  dialog = ERD.key(dialog, { key: "Enter" }).dialog;
  type("b");
  dialog = press("warning").dialog;
  dialog = press("include-call-chain").dialog;
  const custom = ERD.apply(g, dialog);
  assert.deepEqual(custom.nodos[0].config, { code: -5001, description: "a%s\nb", warning: true, "call-chain": false });
  assert.deepEqual(leer(aTexto(custom, CAT), CAT).nodos[0].config, custom.nodos[0].config, "the file keeps it");
});

test("Ctrl+A in a field of Select Error selects it, what is typed takes its place, and the wheel goes down the list", () => {
  const { node } = ringWith({ code: 6, description: "old" });
  let dialog = ERD.open(node);
  const press = (key, rest = {}) => { dialog = ERD.key(dialog, { key, ...rest }).dialog; };
  press("5");
  press("0");
  assert.equal(dialog.codeText, "50", "it opens with the code selected");
  press("a", { ctrlKey: true });
  press("7");
  assert.equal(dialog.codeText, "7");
  dialog = ERD.click(dialog, "dialog.select-error.range-1").dialog;
  const last = ERD.rowsOf(dialog).length - 12;
  for (let notch = 0; notch < 100; notch++) dialog = ERD.wheel(dialog, 1);
  assert.equal(dialog.first, last);
  assert.match(ERD.view(INV, dialog), /er-thumb/);
});

test("the wire of an input that a new description does not have goes with it", () => {
  const { g, id } = buildOVI(CAT, (b) => {
    b.node("ring", "error-ring", { code: 5000, description: "%d %d" });
    for (const index of [0, 1]) { b.node(`n${index}`, "num-const", { type: "i32", value: 1 }); b.wire(`n${index}.result`, `ring.parameter-${index}`); }
  });
  const dialog = ERD.open(g.nodos.find((node) => node.id === id.ring));
  assert.equal(ERD.apply(g, { ...dialog, description: "%d" }).cables.length, 1);
});

test("the menu of an Error Ring sets its call chain and its kind", () => {
  const { g, id, node } = ringWith({ code: 7 });
  assert.equal(D.menuDe(node, undefined, g, false, CAT), MENU);
  const pick = (graph, row) => ED.orden(ED.abrirMenu({ ...ED.inicial(), g: graph }, MENU, id, 0, 0), `${MENU}.${row}`, CTX);
  const ticked = (graph) => [...ED.marcados(ED.abrirMenu({ ...ED.inicial(), g: graph }, MENU, id, 0, 0), CTX)].map((mark) => mark.split(".").at(-1)).filter((row) => /chain|generate/.test(row));
  assert.deepEqual(ticked(g), ["include-call-chain", "generate-error"]);
  const warned = pick(pick(g, "generate-warning").g, "exclude-call-chain").g;
  assert.deepEqual(ticked(warned), ["exclude-call-chain", "generate-warning"]);
  assert.deepEqual(JSON.parse(JSON.stringify(warned.nodos[0].config)), { code: 7, warning: true, "call-chain": false });
  assert.ok(pick(g, "properties").errorRingDialog);
});

test("a handler's dialog has the buttons, the icon and the link of its type", () => {
  const html = (question) => V.errorDialogHtml({ id: 1, pregunta: "dialogo-error", status: true, code: 7, source: "x", ...question });
  assert.match(html({ conStop: true, conEnlace: true }), />Continue<.*>Stop</);
  assert.doesNotMatch(html({ conStop: false, conEnlace: false }), /Stop<|Search ni/);
  assert.match(html({ code: 5000, conStop: true }), />Continue<.*>Stop<.*>Why not found\?</);
  assert.match(html({ code: 5000 }), />OK<.*>Why not found\?</);
  const own = html({ code: 5000, mensaje: "Error 5000 occurred at x\n\nPossible reason(s):\n\nmine\n---\nyours" });
  assert.match(own, /<strong>Error 5000 occurred at x<\/strong>.*mine<br>---<br>yours/);
  assert.notEqual(/dialogo-icono-error">(.*?)<\/span>/.exec(html({ status: false }))[1], /dialogo-icono-error">(.*?)<\/span>/.exec(html({}))[1], "a warning has its own icon");
});
