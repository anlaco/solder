// The time stamp as an object (DT-158): its control and indicator on the panel, its calendar, its constant and its terminal, as measured in
// LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-25-time-and-compare.md §2, local evidence, never committed).

import assert from "node:assert/strict";
import { test } from "node:test";

import * as CV from "../../core/model/control-values.ts";
import * as Gr from "../../core/model/graph.ts";
import { blockForTerminal } from "../../core/model/create-on-terminal.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import * as ED from "../../editor/src/block-diagram/diagram-editing.mjs";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import { timeStampAt, timeStampFromText, timeStampText } from "../../editor/src/common/time-stamp-text.mjs";
import * as P from "../../editor/src/front-panel/front-panel.mjs";
import * as TSD from "../../editor/src/front-panel/time-stamp-dialog.mjs";
import * as PO from "../../editor/src/front-panel/panel-operation.mjs";
import { compilar } from "../../core/compiler/compiler.ts";
import { valuesBlock } from "../../core/runtime/panel-inbox-writer.mjs";
import { CAT, INV, buildOVI } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ",");
const HALF_SECOND = 2n ** 63n;
/** 2026-12-25 06:16:03.5 by the clock of wherever the test runs. */
const MOMENT = timeStampAt({ year: 2026, month: 12, day: 25, hour: 6, minute: 16, second: 3, fraction: HALF_SECOND });

const panelWith = (tipo) => {
  const at = { x: 100, y: 100 };
  const p = P.confirmar(P.pulsar(P.moverA(P.coger(P.inicial(), tipo), CTX, at), CTX, { tipo: "fondo" }, at));
  return { p, id: p.g.nodos[0].id };
};
const typed = (p, id, texto) => P.confirmar({ ...P.editarValor(p, CTX, id, true), edicion: { ...P.editarValor(p, CTX, id, true).edicion, texto } });

test("a time stamp shows its time and its date in two lines", () => {
  assert.equal(timeStampText(MOMENT, ",", true), "06:16:03,500\n25/12/26");
  assert.equal(timeStampText(MOMENT, ".", false), "06:16:03.500\n12/25/26");
  assert.equal(timeStampText(undefined, ",", true), "00:00:00,000\nDD/MM/YY", "0 shows the letters");
  for (const tipo of ["time-stamp-control", "time-stamp-indicator"]) {
    const { p, id } = panelWith(tipo);
    const html = P.contenido({ ...p, g: CV.setCurrentValue(p.g, id, MOMENT) }, CTX);
    assert.match(html, /06:16:03,500\n/);
    assert.equal(html.includes("data-calendar"), tipo === "time-stamp-control", "only a control has its calendar");
    assert.equal(html.includes("sd-incrementer"), tipo === "time-stamp-control");
  }
});

test("what is typed changes only what it says, and what says nothing changes nothing", () => {
  const read = (text, dayFirst = true) => timeStampText(timeStampFromText(text, MOMENT, dayFirst), ",", true);
  assert.equal(read("07:08"), "07:08:00,000\n25/12/26");
  assert.equal(read("01/02/2027"), "06:16:03,500\n01/02/27");
  assert.equal(read("01/02/27", false), "06:16:03,500\n02/01/27", "the month first where the system writes it so");
  assert.equal(read("23:59:58,250\n31/12/99"), "23:59:58,250\n31/12/99");
  for (const nothing of ["hello", "", "25:00", "10:61", "40/01/2026"]) assert.equal(timeStampFromText(nothing, MOMENT, true), null, nothing);
  const { p, id } = panelWith("time-stamp-control");
  const start = { ...p, g: CV.setCurrentValue(p.g, id, MOMENT) };
  const valueOf = (panel) => CV.currentValue(panel.g.nodos.find((node) => node.id === id));
  assert.equal(timeStampText(valueOf(typed(start, id, "07:08:09")), ",", true), "07:08:09,000\n25/12/26");
  assert.deepEqual(valueOf(typed(start, id, "hello")), MOMENT);
  const untouched = { seconds: MOMENT.seconds, fraction: 1n };
  const exact = { ...p, g: CV.setCurrentValue(p.g, id, untouched) };
  assert.deepEqual(valueOf(P.confirmar(P.editarValor(exact, CTX, id, true))), untouched, "confirmed untouched, it keeps the digits it does not show");
});

test("the calendar picks a day, a month, a year and now, and writes the moment", () => {
  const { p, id } = panelWith("time-stamp-control");
  const opened = P.openTimeStampDialog({ ...p, g: CV.setCurrentValue(p.g, id, MOMENT) }, id, CTX);
  const press = (dialog, part, clicks) => TSD.click(dialog, `dialog.time-stamp.${part}`, clicks);
  assert.match(TSD.view(INV, opened.timeStampDialog), /class="pv-dia elegido" data-id="dialog\.time-stamp\.day-25"/);
  let dialog = press(opened.timeStampDialog, "day-31").dialog;
  dialog = press(dialog, "month").dialog;
  assert.equal(TSD.view(INV, dialog).match(/data-id="dialog\.time-stamp\.month-\d+"/g).length, 12);
  dialog = press(dialog, "month-2").dialog;
  assert.doesNotMatch(TSD.view(INV, dialog), /ts-months/, "the list closes");
  dialog = press(dialog, "year-up").dialog;
  assert.deepEqual([dialog.parts.year, dialog.parts.month, dialog.parts.day], [2027, 2, 28], "a day past its month's end is the last");
  for (const character of "07:08:09") dialog = TSD.key(dialog, { key: character }).dialog;
  const written = CV.currentValue(TSD.apply(opened.g, dialog).nodos.find((node) => node.id === id));
  assert.equal(timeStampText(written, ",", true), "07:08:09,000\n28/02/27");
  assert.equal(press(dialog, "day-3", 2).accept, true, "a double click picks and accepts");
  const before = BigInt(Math.floor(Date.now() / 1000)) + 2_082_844_800n;
  const now = TSD.momentOf(press(dialog, "now").dialog).seconds;
  assert.ok(now >= before - 1n && now <= before + 5n, "Set Time to Now");
  assert.deepEqual([press(dialog, "ok"), press(dialog, "cancel"), press(dialog, "help")], [{ accept: true }, { cancel: true }, { explain: true }]);
});

test("the constant is a box of two lines, typed into, and Create makes the three of them", () => {
  const { g, id } = Gr.crearNodo(Gr.nuevo("Constant"), CAT, "time-stamp-constant", 40, 40);
  const node = g.nodos.find((candidate) => candidate.id === id);
  const { ancho, alto } = D.caja(node, CTX);
  // The width of a text is only estimated without a browser: never less than the 71 measured.
  assert.ok(ancho >= 71 && alto === 36);
  const typing = ED.editar({ ...ED.inicial(), g }, CTX, id);
  const done = ED.confirmar({ ...typing, edicion: { ...typing.edicion, texto: "06:16:03,5 2026-12-25" } }, CTX);
  assert.deepEqual(done.g.nodos.find((candidate) => candidate.id === id).config.value, MOMENT);
  assert.equal(blockForTerminal("timestamp", "constant").tipo, "time-stamp-constant");
  assert.equal(blockForTerminal("timestamp", "control").tipo, "time-stamp-control");
  assert.equal(blockForTerminal("timestamp", "indicator").tipo, "time-stamp-indicator");
});

test("the terminal of a time stamp is of its colour, with its two lines", () => {
  const { p, id } = panelWith("time-stamp-control");
  const html = D.contenido({ ...ED.inicial(), g: p.g }, CTX, Gr.tipos(p.g, CAT));
  assert.match(html, new RegExp(`data-nodo="${id}"`));
  assert.match(html, /#990000/);
  assert.match(html, /12:00/);
});

test("the menu of a time stamp turns it into the other kind, sets its default and makes its constant", () => {
  const MENU = "context.time-stamp-control";
  assert.deepEqual(INV.hijos(MENU).map((entry) => entry.etiqueta), ["Visible Items", "Find Terminal", "Change to Indicator", "Change to Array", "Make Type Def.", "Description and Tip...", "Create", "Replace",
    "Data Operations", "Advanced", "Fit Control to Pane", "Scale Object with Pane", "Data Entry...", "Display Format...", "Properties"]);
  const { p, id } = panelWith("time-stamp-control");
  const start = { ...p, g: CV.setCurrentValue(p.g, id, MOMENT) };
  const pick = (panel, row) => ED.orden(ED.abrirMenu(panel, P.menuDe(panel.g.nodos[0]), id, 0, 0), `${MENU}.${row}`, CTX);
  const kept = pick(start, "data-operations.make-current-value-default");
  assert.deepEqual(CV.defaultValue(kept.g.nodos[0]), MOMENT);
  assert.deepEqual(leer(aTexto(kept.g, CAT), CAT).nodos[0].config.value, MOMENT, "the file keeps every digit");
  const flipped = pick(start, "change-to-indicator");
  assert.equal(flipped.g.nodos[0].tipo, "time-stamp-indicator");
  const { rotulos } = ED.variantes(ED.abrirMenu(flipped, P.menuDe(flipped.g.nodos[0]), id, 0, 0), CTX, INV);
  assert.equal(rotulos.get(`${MENU}.change-to-indicator`), "Change to Control");
  assert.equal(pick(flipped, "change-to-indicator").g.nodos[0].tipo, "time-stamp-control");
});

test("a running program takes the time stamp typed on its panel, also as the text a page sends it in", () => {
  const { p, id } = panelWith("time-stamp-control");
  const target = { tipo: "casilla", id };
  const { panel } = PO.pressWhileRunning(p, CTX, target, { x: 0, y: 0 });
  const after = P.confirmar({ ...panel, edicion: { ...panel.edicion, texto: "06:16:03,5 2026-12-25" } });
  const value = CV.currentValue(after.g.nodos[0]);
  assert.deepEqual(value, MOMENT);
  const stepped = PO.pressWhileRunning(after, CTX, { tipo: "paso", id, paso: 1 }, { x: 0, y: 0 }).panel;
  assert.equal(CV.currentValue(stepped.g.nodos[0]).seconds, MOMENT.seconds + 1n, "the arrows move its seconds");
  const compiled = compilar(buildOVI(CAT, (b) => { b.node("clock", "time-stamp-control"); b.node("shown", "time-stamp-indicator"); b.wire("clock.result", "shown.value"); }).g, CAT);
  const [control] = compiled.controles;
  const block = (sent) => valuesBlock([control], { [control.nodo]: sent });
  assert.ok(block(value).length > 8, "its bytes are there");
  assert.deepEqual(block(JSON.parse(JSON.stringify(value))), block(value));
});
