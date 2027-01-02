// A Run's error dialogs as windows of their own (DT-137), with fake windows: what LabVIEW raises, what the dialog is
// modal over, where it is placed, and how its answer reaches the Run (reports/2026-12-19-error-dialog-window.md).

import assert from "node:assert/strict";
import { test } from "node:test";
import { centredIn, createRunErrorDialogs, windowToRaise } from "../../editor/electron/run-error-dialogs.ts";

const WORK_AREA = { x: 0, y: 0, width: 1280, height: 752 };
const AUTOMATIC = { id: 1, pregunta: "error-automatico", status: true, code: 7, source: "Delete in A.ovi" };
const SIMPLE_ERROR_HANDLER = { id: 2, pregunta: "dialogo-error", status: true, code: 7, source: "Delete in A.ovi" };

/** A host window of the fake screen: focused or not, enabled or not. */
function fakeHost(name, { focused = false } = {}) {
  return { name, focused, enabled: true, isDestroyed: () => false, isFocused() { return this.focused; }, getBounds: () => ({ x: 0, y: 0, width: 600, height: 400 }), setEnabled(enabled) { this.enabled = enabled; } };
}

/** One of an OVI's windows: `log` records what was raised or focused. */
function fakeOVIWindow(name, host, log, { shown = true, minimized = false } = {}) {
  return { name, host, isDestroyed: () => false, isShown: () => shown, isMinimized: () => minimized, show: () => log.push(`show ${name}`), focus: () => log.push(`focus ${name}`) };
}

/** A fake screen: the windows created, by order, with their page's contents id. */
function fakeScreen() {
  const log = [];
  const created = [];
  let lastContents = 100;
  const host = {
    createWindow({ parent, url }) {
      const listeners = {};
      const window = {
        parent, url, shown: false, closed: false, bounds: { x: 0, y: 0, width: 340, height: 200 },
        webContents: { id: ++lastContents },
        isDestroyed: () => window.closed,
        setContentSize(width, height) { window.bounds = { ...window.bounds, width, height }; },
        getBounds: () => window.bounds,
        setPosition(x, y) { window.bounds = { ...window.bounds, x, y }; },
        show() { window.shown = true; log.push("show dialog"); },
        // Electron closes a window later and says so with "closed".
        close() { window.closed = true; setImmediate(() => listeners.closed?.()); },
        on(event, listener) { listeners[event] = listener; },
        loadURL() {},
        moveTop() {},
        focus() {},
      };
      created.push(window);
      return window;
    },
    hostOf: (window) => window.host,
    workAreaOf: () => WORK_AREA,
  };
  return { host, log, created };
}

/** The OVI's two windows in their own hosts, the Front Panel in front unless `diagramFocused`. */
function twoWindows(log, { diagramFocused = false, diagram = {} } = {}) {
  const panelHost = fakeHost("panel frame", { focused: !diagramFocused });
  const diagramHost = fakeHost("diagram frame", { focused: diagramFocused });
  return { panel: fakeOVIWindow("panel", panelHost, log), diagram: fakeOVIWindow("diagram", diagramHost, log, diagram) };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

test("the automatic error dialog raises the Block Diagram, even when Run was pressed on the Front Panel, and is modal over both", async () => {
  const screen = fakeScreen();
  const windows = twoWindows(screen.log);
  const dialogs = createRunErrorDialogs(screen.host);
  const answer = dialogs.ask("ovi-1", AUTOMATIC, windows);
  await settle();
  const [window] = screen.created;
  assert.deepEqual(screen.log, ["show diagram", "focus diagram"], "the Block Diagram comes forward, focused, before the dialog");
  assert.equal(window.parent, windows.diagram.host, "the dialog is over the Block Diagram");
  assert.equal(windows.panel.host.enabled, false, "the Front Panel takes no clicks while it is up");
  assert.equal(window.shown, false, "not shown before its page has a size");
  dialogs.shown(window.webContents.id, { width: 340, height: 214.4 });
  assert.equal(window.shown, true);
  assert.deepEqual(window.bounds, { x: 470, y: 269, width: 340, height: 215 }, "centred on the work area");
  dialogs.answer(window.webContents.id, "parar");
  assert.equal(await answer, "parar");
  assert.equal(window.closed, true);
  assert.equal(windows.panel.host.enabled, true);
  assert.equal(screen.log.at(-1), "focus diagram", "the Block Diagram stays in front after the answer");
});

test("Simple Error Handler's dialog raises nothing: it is over the window in front", async () => {
  const screen = fakeScreen();
  const windows = twoWindows(screen.log);
  const dialogs = createRunErrorDialogs(screen.host);
  const answer = dialogs.ask("ovi-1", SIMPLE_ERROR_HANDLER, windows);
  await settle();
  const [window] = screen.created;
  assert.deepEqual(screen.log, [], "nothing raised");
  assert.equal(window.parent, windows.panel.host);
  assert.equal(windows.diagram.host.enabled, false);
  dialogs.answer(window.webContents.id, "ok");
  assert.equal(await answer, "ok");
  assert.equal(screen.log.at(-1), "focus panel");
});

test("a minimized or closed Block Diagram is not raised", () => {
  const log = [];
  assert.equal(windowToRaise(AUTOMATIC, twoWindows(log, { diagram: { minimized: true } })), null);
  assert.equal(windowToRaise(AUTOMATIC, twoWindows(log, { diagram: { shown: false } })), null, "closed: hidden, as Ctrl+W leaves it");
  assert.equal(windowToRaise(AUTOMATIC, { panel: fakeOVIWindow("panel", fakeHost("p"), log) }), null, "a global has no Block Diagram");
});

test("docked, both pages share one window: the Block Diagram's tab is shown though the Front Panel's was in front", async () => {
  const screen = fakeScreen();
  const dock = fakeHost("dock", { focused: true });
  const windows = { panel: fakeOVIWindow("panel", dock, screen.log), diagram: fakeOVIWindow("diagram", dock, screen.log) };
  const dialogs = createRunErrorDialogs(screen.host);
  dialogs.ask("ovi-1", AUTOMATIC, windows);
  await settle();
  assert.equal(screen.created[0].parent, dock);
  assert.deepEqual(screen.log, ["show diagram", "focus diagram"], "a tab behind is open, as a window behind is");
  assert.equal(dock.enabled, true, "the modal parent is not disabled by hand: the modal window does it");
});

test("one dialog at a time per OVI; the same question asked again gets the dialog already open", async () => {
  const screen = fakeScreen();
  const windows = twoWindows(screen.log);
  const dialogs = createRunErrorDialogs(screen.host);
  const first = dialogs.ask("ovi-1", AUTOMATIC, windows);
  const again = dialogs.ask("ovi-1", AUTOMATIC, windows);
  const second = dialogs.ask("ovi-1", { ...AUTOMATIC, id: 3 }, windows);
  await settle();
  assert.equal(screen.created.length, 1, "the second waits for the first");
  dialogs.answer(screen.created[0].webContents.id, "continuar");
  assert.equal(await first, "continuar");
  assert.equal(await again, "continuar");
  await settle();
  assert.equal(screen.created.length, 2);
  assert.equal(dialogs.questionOf(screen.created[1].webContents.id).id, 3);
  dialogs.closeFor("ovi-1");
  assert.equal(await second, null, "the Run ended: the dialog goes unanswered");
  assert.equal(screen.created[1].closed, true);
});

test("a dialog of a Run that ended before it opened never opens", async () => {
  const screen = fakeScreen();
  const dialogs = createRunErrorDialogs(screen.host);
  const answer = dialogs.ask("ovi-1", AUTOMATIC, twoWindows(screen.log));
  dialogs.closeFor("ovi-1");
  assert.equal(await answer, null);
  await settle();
  assert.equal(screen.created.length, 0);
});

test("centred on the work area in whole pixels", () => {
  assert.deepEqual(centredIn({ x: 0, y: 0, width: 1280, height: 752 }, { width: 348, height: 245 }), { x: 466, y: 254 }, "LabVIEW's rect 466,254 (measured)");
  assert.deepEqual(centredIn({ x: 1920, y: 30, width: 1920, height: 1050 }, { width: 100, height: 100 }), { x: 2830, y: 505 });
});

test("closing the dialog (×, Esc, Alt+F4) stops the automatic one and continues Simple Error Handler's, as measured", async () => {
  const screen = fakeScreen();
  const windows = twoWindows(screen.log);
  const dialogs = createRunErrorDialogs(screen.host);
  const automatic = dialogs.ask("ovi-1", AUTOMATIC, windows);
  await settle();
  screen.created[0].close();
  assert.equal(await automatic, "parar", "the window's × answers Stop");
  const simple = dialogs.ask("ovi-1", SIMPLE_ERROR_HANDLER, windows);
  await settle();
  dialogs.answer(screen.created[1].webContents.id, null);
  assert.equal(await simple, "ok", "Esc (the page's null) answers Continue");
  assert.equal(screen.created[1].closed, true);
});

test("the next dialog of an OVI opens only once the previous window has closed, not when it was answered", async () => {
  const screen = fakeScreen();
  const windows = twoWindows(screen.log);
  const dialogs = createRunErrorDialogs(screen.host);
  dialogs.ask("ovi-1", SIMPLE_ERROR_HANDLER, windows);
  await settle();
  dialogs.answer(screen.created[0].webContents.id, "ok");
  dialogs.ask("ovi-1", AUTOMATIC, windows);
  for (let i = 0; i < 5; i++) await Promise.resolve();
  assert.equal(screen.created.length, 1, "not before the first window has closed");
  await settle();
  await settle();
  assert.equal(screen.created.length, 2);
  assert.deepEqual(screen.log.slice(-2), ["show diagram", "focus diagram"], "the Block Diagram raised after the panel got its focus back");
});

test("a question the Run takes back closes its dialog with no answer, and another's stays (DT-189)", async () => {
  const screen = fakeScreen();
  const windows = twoWindows(screen.log);
  const dialogs = createRunErrorDialogs(screen.host);
  const buttons = (id) => dialogs.ask("ovi-1", { id, pregunta: "button-dialog", message: "Go on?", buttons: ["OK"] }, windows);
  const [first, second] = [buttons(7), buttons(8)];
  await settle();
  dialogs.takeBack("ovi-2", 7);
  assert.deepEqual(screen.created.map(({ closed }) => closed), [false, false], "another OVI's question of the same number");
  dialogs.takeBack("ovi-1", 7);
  assert.equal(await first, null);
  assert.deepEqual(screen.created.map(({ closed }) => closed), [true, false]);
  dialogs.takeBack("ovi-1", 7);
  dialogs.answer(screen.created[1].webContents.id, 0);
  assert.equal(await second, 0);
});
