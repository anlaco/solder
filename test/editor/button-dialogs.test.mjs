// One and Two Button Dialog in the editor and in a built application (DT-176): the palette and the nodes, what the dialog draws, and its
// windows. Measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-30-button-dialogs.md).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import { createRunErrorDialogs, placedAsButtonDialog } from "../../editor/electron/run-error-dialogs.ts";
import * as D from "../../editor/src/block-diagram/diagram-view.mjs";
import { esHueco } from "../../editor/src/common/labview-inventory.mjs";
import { BUTTON_DIALOG, buttonAnswer, buttonDialogHtml, messageLines, messageWidth } from "../../editor/src/run-error-dialog/button-dialog-view.ts";
import { CAT, INV } from "../helpers.mjs";

const CTX = D.contexto(CAT, D.glifosPorBloque(INV), ".");
const PALETTE = "palette.functions.programming.dialog-and-user-interface";

test("the two dialogs are in the palette, with the size and the terminals LabVIEW gives them", () => {
  const measured = {
    "one-button-dialog": [["message", "in", 0], ["button-name", "in", 16], ["true", "out", 0]],
    "two-button-dialog": [["message", "in", 0], ["t-button-name", "in", 11], ["f-button-name", "in", 21], ["t-button", "out", 0]],
  };
  for (const [name, terminals] of Object.entries(measured)) {
    const entry = INV.entrada(`${PALETTE}.${name}`);
    assert.ok(!esHueco(entry));
    const { g } = Gr.crearNodo(Gr.nuevo(), CAT, entry.bloque, 100, 100);
    const [node] = g.nodos;
    const { ancho, alto } = D.caja(node, CTX);
    assert.deepEqual([ancho, alto], [32, 32]);
    const drawn = D.terminales(node, CTX);
    assert.deepEqual(drawn.map(({ puerto, dir }) => [puerto, dir]), terminals.map(([port, direction]) => [port, direction]));
    const inputs = drawn.filter(({ dir }) => dir === "in").map(({ y }) => y - 100);
    assert.deepEqual(inputs, [...inputs].sort((one, other) => one - other), "the inputs go down the left side in order");
  }
});

test("the dialog shows its message as text, a button for each name, and the first is the default one", () => {
  const html = buttonDialogHtml({ message: "a < b\r\nc", buttons: ["<OK>", "Cancel"] });
  assert.match(html, /a &lt; b\nc/);
  assert.match(html, /class="boton-dialogo defecto" data-boton="0" autofocus>&lt;OK&gt;</);
  assert.match(html, /class="boton-dialogo" data-boton="1">Cancel</);
});

test("LF, CR and CR LF each end a line, and a tab or a NUL is a space", () => {
  assert.deepEqual(messageLines("a\nb\rc\r\nd\te\0f"), ["a", "b", "c", "d e f"]);
});

test("a message is wrapped near the widths measured, and a line of up to 400 px is left whole", () => {
  assert.equal(messageWidth([]), 0);
  assert.equal(messageWidth([397]), 397);
  assert.equal(messageWidth(Array(8).fill(240)), 240);
  // Lines of "x", 6 px each: how many, and the width of the block in LabVIEW.
  for (const [count, width] of [[80, 178], [100, 196], [150, 226], [200, 244], [300, 274], [450, 322], [600, 352], [1200, 478], [3000, 724], [6000, 994]]) {
    assert.ok(Math.abs(messageWidth([count * 6]) - width) <= 14, `${count} characters: ${messageWidth([count * 6])} for ${width}`);
  }
});

test("the padding of the message is outside the width measured for its text", () => {
  const rule = /\.button-dialog-message \{([^}]*)\}/.exec(readFileSync(new URL("../../editor/src/styles.css", import.meta.url), "utf8"))[1];
  assert.match(rule, /box-sizing: content-box/, "every element is border-box, so a short message would be wrapped");
});

test("the page answers with the place of the button, and Esc is closing it", () => {
  assert.deepEqual(["0", "1", null, undefined].map(buttonAnswer), [0, 1, -1, -1]);
});

// ——— Its windows ———

const WORK_AREA = { x: 0, y: 0, width: 1920, height: 1080 };
const settle = () => new Promise((resolve) => setImmediate(resolve));

/** An OVI's two windows and the dialogs opened over them, all fake; `log` has what was raised or focused. */
function screenOfAnOVI() {
  const [log, created] = [[], []];
  const frame = (focused) => ({ enabled: true, isDestroyed: () => false, isFocused: () => focused, getBounds: () => WORK_AREA, setEnabled(enabled) { this.enabled = enabled; } });
  const oviWindow = (name, host) => ({ host, isDestroyed: () => false, isShown: () => true, isMinimized: () => false, show: () => log.push(`show ${name}`), focus: () => log.push(`focus ${name}`) });
  const windows = { panel: oviWindow("panel", frame(true)), diagram: oviWindow("diagram", frame(false)) };
  const createWindow = () => {
    const window = {
      closed: false, bounds: { x: 0, y: 0, width: 0, height: 0 }, webContents: { id: created.length + 1 },
      isDestroyed: () => window.closed, getBounds: () => window.bounds, show() {}, loadURL() {}, moveTop: () => log.push(`raise dialog ${window.webContents.id}`), focus: () => log.push(`focus dialog ${window.webContents.id}`),
      setContentSize: (width, height) => void (window.bounds = { ...window.bounds, width, height }), setPosition: (x, y) => void (window.bounds = { ...window.bounds, x, y }),
      // Electron closes a window and then says so with "closed", its only event here.
      on: (_event, listener) => void (window.told = listener),
      close() { window.closed = true; setImmediate(() => window.told()); },
    };
    created.push(window);
    return window;
  };
  return { log, created, windows, dialogs: createRunErrorDialogs({ createWindow, hostOf: (window) => window.host, workAreaOf: () => WORK_AREA }) };
}
const question = (id, message = "Hello") => ({ id, pregunta: BUTTON_DIALOG, message, buttons: ["OK", "Cancel"] });

test("a dialog of buttons raises nothing and leaves a third of the free height above it", async () => {
  const { log, created, windows, dialogs } = screenOfAnOVI();
  const answer = dialogs.ask("ovi", question(1), windows);
  dialogs.shown(1, { width: 190, height: 76 });
  assert.deepEqual(created[0].bounds, { x: 865, y: 335, width: 190, height: 76 });
  assert.deepEqual(log, []);
  dialogs.answer(1, 1);
  assert.equal(await answer, 1);
  assert.deepEqual(placedAsButtonDialog({ x: 100, y: 30, width: 800, height: 600 }, { width: 200, height: 300 }), { x: 400, y: 130 });
});

test("closing its window, or Esc, answers that no button was pressed", async () => {
  const { created, windows, dialogs } = screenOfAnOVI();
  const [byWindow, byKey] = [dialogs.ask("ovi", question(1), windows), dialogs.ask("ovi", question(2), windows)];
  created[0].close();
  dialogs.answer(2, null);
  assert.deepEqual([await byWindow, await byKey], [-1, -1]);
  const unanswered = dialogs.ask("ovi", question(3), windows);
  dialogs.closeFor("ovi");
  assert.equal(await unanswered, null, "a Run that ended is answered nothing");
});

test("those of parallel branches are open at once, and the OVI's windows take no clicks until the last one closes", async () => {
  const { log, created, windows, dialogs } = screenOfAnOVI();
  const [one, other] = [dialogs.ask("ovi", question(1), windows), dialogs.ask("ovi", question(2), windows)];
  assert.equal(created.length, 2);
  assert.equal(windows.diagram.host.enabled, false);
  dialogs.answer(1, 0);
  assert.equal(await one, 0);
  assert.equal(windows.diagram.host.enabled, false, "the other is still open");
  await settle();
  assert.deepEqual(log.splice(0), ["raise dialog 2", "focus dialog 2"], "and takes the front and the keyboard");
  dialogs.answer(2, 1);
  assert.equal(await other, 1);
  await settle();
  assert.equal(windows.diagram.host.enabled, true);
  assert.deepEqual(log, ["focus panel"]);
});
