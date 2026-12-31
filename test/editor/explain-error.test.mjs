// The Explain Error window (DT-159, DT-163), as measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-25-explain-error-window.md).

import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";

import { createExplainErrorWindow } from "../../editor/electron/explain-error-window.ts";
import { errorOfRing } from "../../editor/src/block-diagram/error-ring-node.mjs";
import { codeFromDecimal, codeFromHex, errorFromValue, hexDigits } from "../../editor/src/explain-error/explained-error.ts";
import { explainErrorWindow, explanationOf } from "../../editor/src/explain-error/explain-error-view.ts";
import { EXPLAIN_ROW, errorOnPanel, explainVariants, menuRootWithError } from "../../editor/src/front-panel/explain-error-menus.mjs";
import { ERROR } from "../../core/model/types.ts";
import { INV } from "../helpers.mjs";

const SEVEN = { status: true, code: 7, source: "" };

test("a code is explained in decimal or in hexadecimal, and a text that is no code is none", () => {
  assert.equal(explanationOf({ status: true, code: 0, source: "" }), "", "there is nothing to explain yet");
  assert.match(explanationOf(SEVEN), /^Error 7 occurred at an unidentified location\n\nPossible reason\(s\):\n\nLabVIEW: \(Hex 0x7\)/);
  assert.match(explanationOf({ ...SEVEN, status: false }), /^Warning 7/);
  assert.match(explanationOf({ ...SEVEN, source: "Here" }), /^Error 7 occurred at Here/);
  assert.deepEqual(["-1", " 7 ", "7a", "", "99999999999"].map(codeFromDecimal), [-1, 7, null, null, null]);
  assert.deepEqual(["FFFFFFFF", "0x7", "g", "123456789"].map(codeFromHex), [-1, 7, null, null]);
  assert.equal(hexDigits(-5), "FFFFFFFB");
  assert.ok(!explainErrorWindow({ ...SEVEN, source: "<i></textarea>" }).includes("<i>"));
});

test("one window explains one error at a time, and Help brings the open one forward as it is", () => {
  const [windows, listeners, handlers] = [[], new Map(), new Map()];
  class Window extends EventEmitter {
    constructor(options) {
      super();
      Object.assign(this, { options, title: options.title, heard: [], shown: 0 });
      this.webContents = { send: (...message) => this.heard.push(message) };
      windows.push(this);
    }
    setMenuBarVisibility() {}
    loadURL() {}
    setTitle(title) { this.title = title; }
    show() { this.shown++; }
    focus() {}
    close() { this.emit("closed"); }
  }
  createExplainErrorWindow({ BrowserWindow: Window, ipcMain: { on: (name, listener) => listeners.set(name, listener), handle: (name, handler) => handlers.set(name, handler) } }).registerRequests();
  const open = (error) => listeners.get("explain-error:open")({}, error);
  const current = () => handlers.get("explain-error:current")();
  open(SEVEN);
  assert.deepEqual([windows.length, windows[0].title, current()], [1, "Explain Error", SEVEN]);
  const warning = { status: false, code: 1055, source: "x" };
  open(warning);
  assert.deepEqual([windows.length, windows[0].title, windows[0].heard], [1, "Explain Warning", [["explain-error:changed", warning]]]);
  open(null);
  assert.deepEqual([windows.length, windows[0].heard.length, windows[0].shown], [1, 1, 2], "nothing of it is reset");
  windows[0].close();
  open(null);
  assert.deepEqual([windows.length, windows[1].title, current()], [2, "Explain Error", { status: true, code: 0, source: "" }], "closed, it keeps nothing");
  assert.ok(!windows[1].options.alwaysOnTop && !windows[1].options.modal, "other windows can cover it, and one goes on working in them");
});

test("the menu of an error cluster of the panel begins with the row that explains it", () => {
  const cluster = (value, type = ERROR) => ({ id: "e", tipo: "cluster-control", config: { type, value } });
  const code = { id: "c", tipo: "control", inside: "e" };
  // As the panel is edited: the value is that of the elements, objects of their own.
  const elementsOf = (value) => ["status", "code", "source"].map((name) => ({ id: name === "code" ? "c" : name, tipo: "control", inside: "e", currentValue: value[name] }));
  const menu = (value, nodo = "e", type) => explainVariants({ g: { nodos: [cluster(undefined, type), ...elementsOf(value)] }, menu: { raiz: "context.cluster-control", nodo } }, INV);
  const shown = menu({ status: true, code: 7, source: "" }, "c");
  assert.equal(shown.submenus.get("context.cluster-control")[0].id, EXPLAIN_ROW, "of an element too");
  assert.equal(shown.rotulos.get(EXPLAIN_ROW), "Explain Error");
  assert.equal(shown.desactivados.size, 0);
  const warning = menu({ status: false, code: 1055, source: "" });
  assert.deepEqual([warning.rotulos.get(EXPLAIN_ROW), warning.desactivados.size], ["Explain Warning", 0]);
  assert.deepEqual([...menu({ status: false, code: 0, source: "" }).desactivados], [EXPLAIN_ROW]);
  assert.deepEqual(menu([1], "e", { cluster: [{ name: "a", type: "number" }] }), {});
  assert.deepEqual(errorOnPanel({ nodos: [cluster([true, 5, "s"])] }, "e"), { status: true, code: 5, source: "s" });
  const elements = [true, 9, "typed"].map((currentValue, index) => ({ id: `e.elements.${index}`, tipo: "control", inside: "e", currentValue }));
  assert.deepEqual(errorOnPanel({ nodos: [cluster([false, 0, ""]), ...elements] }, "e"), { status: true, code: 9, source: "typed" }, "what its elements hold now, and not what the cluster was opened with");
  assert.equal(menuRootWithError({ nodos: [cluster(undefined), code] }, "c", undefined), "context.error-cluster");
  assert.equal(menuRootWithError({ nodos: [cluster(undefined), code] }, "e", "context.cluster-control"), "context.cluster-control");
  assert.equal(menuRootWithError({ nodos: [{ id: "n", tipo: "indicator" }] }, "n", undefined), undefined);
  const ofPalette = explainVariants({ g: { nodos: [cluster(undefined)] }, menu: { raiz: "context.error-cluster", nodo: "e" } }, INV).submenus.get("context.error-cluster");
  assert.equal(ofPalette.filter(({ id }) => id === EXPLAIN_ROW).length, 1);
  assert.deepEqual(errorFromValue(undefined), { status: false, code: 0, source: "" });
});

test("an Error Ring gives the window its own error", () => {
  const { status, code, source } = errorOfRing({ config: { code: 5000, description: "mine" } });
  assert.equal(code, 5000);
  assert.match(explanationOf({ status, code, source }), /^Error 5000 occurred at an unidentified location\n\nPossible reason\(s\):\n\nmine$/);
});
