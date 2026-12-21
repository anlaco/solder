// The Local Variable in the editor's Error List and in the values a Run starts from (DT-111 §4, §7), as measured in
// LabVIEW 2026 Q3: labview-captures/reports/2026-11-28-local-variable-behavior.md Q2, Q6 and Q7.

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import * as EL from "../../editor/src/debugging/error-list.mjs";
import { compilar } from "../../core/compiler/compiler.ts";
import * as RV from "../../editor/src/window/run-values.mjs";
import { CAT, buildOVI, leer as readJson } from "../helpers.mjs";

const INVENTORY = readJson("docs/schema/inventario-labview.json");

/** The Error List's rows for `ovi`, as the editor collects them for an OVI saved as "Locals.ovi". */
const errorRows = (ovi) =>
  EL.collect({ graph: ovi.g, catalog: CAT, resolved: Gr.tipos(ovi.g, CAT), compileErrors: [], inventory: INVENTORY, oviName: "Locals.ovi" });

test("the Error List words a local's errors as LabVIEW does, with the OVI's name, and a latch under Front Panel Errors", () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("button", "bool-control", { mechanical: "latch-when-released" });
    b.node("readButton", "local-variable", { link: b.nodeName("button"), write: false });
    b.node("led", "bool-indicator");
    b.wire("readButton.value", "led.value");
    b.node("noItem", "local-variable", { link: null, write: false });
    b.node("shown", "indicator");
    b.wire("noItem.value", "shown.value");
  });
  const label = ovi.g.nodos.find((node) => node.id === ovi.id.button).label?.text ?? "";
  const localRows = errorRows(ovi).filter((row) => row.id.startsWith("local."));
  assert.deepEqual(localRows.map((row) => [row.text, row.group ?? null]), [
    [`Boolean '${label}': Boolean latch action is incompatible with local variables`, EL.PANEL_GROUP_TITLE],
    ["Local Variable 'Locals.ovi': No item with this name", null],
  ]);
  assert.ok(localRows.every((row) => row.details && row.target.node), "each row has its details and shows its object");
});

test("a local with nothing wired has the one Error List row of DT-111, not the generic unwired-terminal row too (tried in the editor)", () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("number", "control", { type: "i32" });
    b.node("alone", "local-variable", { link: b.nodeName("number"), write: true });
  });
  const rows = errorRows(ovi).filter((row) => row.target?.node === ovi.id.alone);
  assert.deepEqual(rows.map((row) => row.text), ["Local Variable 'Locals.ovi': This variable is not connected to anything."]);
});

test("a Run starts with the value each indicator a local reads is showing, not its default (Q2)", () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("control", "control", { type: "i32", value: 1 });
    b.node("readResult", "indicator", { type: "i32" });
    b.node("writtenOnly", "indicator", { type: "i32" });
    b.node("read", "local-variable", { link: b.nodeName("readResult"), write: false });
    b.node("write", "local-variable", { link: b.nodeName("writtenOnly"), write: true });
    b.wire("control.result", "write.value");
    b.node("copy", "indicator", { type: "i32" });
    b.wire("read.value", "copy.value");
  });
  const compiled = compilar(ovi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const shownAfterLastRun = { [ovi.id.readResult]: 7, [ovi.id.writtenOnly]: 9 };
  const values = RV.runStartValues(ovi.g, shownAfterLastRun, compiled);
  assert.equal(values[ovi.id.control], 1);
  assert.equal(values[ovi.id.readResult], 7, "the indicator a local reads starts at what it showed");
  assert.ok(!(ovi.id.writtenOnly in values), "an indicator only written by a local is not handed over");
  assert.equal(RV.runStartValues(ovi.g, {}, compiled)[ovi.id.readResult], 0, "with no Run yet, its own value");
});

test("a Run also starts with the value of an indicator whose Value a Property Node reads", () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("target", "indicator", { type: "i32" });
    b.node("node", "property-node", { class: "Numeric", link: b.nodeName("target"), rows: [{ property: "Value" }, { property: "Visible" }] });
    b.node("copy", "indicator", { type: "i32" });
    b.wire("node.row-0", "copy.value");
  });
  const values = RV.runStartValues(ovi.g, { [ovi.id.target]: 7, [ovi.id.copy]: 9 }, compilar(ovi.g, CAT));
  assert.deepEqual(values, { [ovi.id.target]: 7 });
});
