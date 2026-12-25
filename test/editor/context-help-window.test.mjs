// The Context Help window (DT-162): the main process's part, with a window of the test's own, and when a page sends what the pointer is over.
// What it follows was measured in LabVIEW 2026 Q3 on 2026-12-25 (labview-captures/reports/2026-12-25-context-help.md §1 to §3 and §6).

import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { test } from "node:test";

import { createContextHelpWindow, fittedBounds } from "../../editor/electron/context-help-window.ts";
import { HELP_DELAY_MS, createHelpSender } from "../../editor/src/context-help/help-sender.ts";
import { helpWindow } from "../../editor/src/context-help/help-view.ts";

const SCREEN = { x: 0, y: 0, width: 1920, height: 1080 };
const HELP = { title: "Add", description: ["The sum."] };

/** The main process's part over a window that only remembers. */
function application(saved = {}) {
  const [listeners, handlers, windows, told] = [new Map(), new Map(), [], []];
  class Window extends EventEmitter {
    constructor(options) {
      super();
      Object.assign(this, { options, bounds: { x: options.x ?? 0, y: options.y ?? 0, width: options.width, height: options.height }, sent: [] });
      this.webContents = { id: 1000 + windows.length, send: (...message) => this.sent.push(message) };
      windows.push(this);
    }
    setMenuBarVisibility() {}
    loadURL() {}
    getBounds() { return this.bounds; }
    getContentBounds() { return this.bounds; }
    setContentBounds(bounds) { this.bounds = bounds; }
    setAlwaysOnTop(isOnTop) { this.isOnTop = isOnTop; }
    close() { this.emit("close"); this.emit("closed"); }
  }
  const preferences = { kept: saved, values: () => preferences.kept, update: (keys) => (preferences.kept = { ...preferences.kept, ...keys }) };
  const help = createContextHelpWindow({ BrowserWindow: Window, ipcMain: { handle: (name, handler) => handlers.set(name, handler), on: (name, listener) => listeners.set(name, listener) }, screenAreaOf: () => SCREEN, broadcast: (...message) => told.push(message), preferences });
  help.registerRequests();
  const page = (id) => ({ id, heard: [], isDestroyed: () => false, send(...message) { this.heard.push(message); } });
  return { help, windows, told, preferences, page, ask: (name) => handlers.get(`context-help:${name}`)(), say: (name, sender, ...values) => listeners.get(`context-help:${name}`)({ sender }, ...values) };
}

test("the menu, the toolbar and Ctrl+H open and close one window, and it keeps what it showed", () => {
  const app = application();
  const page = app.page(1);
  app.say("toggle", page);
  assert.equal(app.ask("state").isOpen, true);
  app.say("show", page, HELP);
  app.windows[0].bounds = { ...app.windows[0].bounds, x: 300, y: 200 };
  app.say("toggle", page);
  assert.equal(app.ask("state").isOpen, false);
  assert.deepEqual(app.told.at(-1), ["context-help:state-changed", { isOpen: false, isLocked: false, isFull: false }], "every page hears it, for its menu and its button");
  app.say("toggle", page);
  assert.equal(app.windows.length, 2);
  assert.deepEqual([app.windows[1].options.x, app.windows[1].options.y], [300, 200], "it opens where it was");
  assert.deepEqual(app.ask("content"), HELP);
});

test("a locked window lets nothing change it, and closing it lets go of the lock", () => {
  const app = application();
  const page = app.page(1);
  app.say("toggle-lock", page);
  assert.equal(app.ask("state").isLocked, false, "closed, there is nothing to lock");
  app.say("toggle", page);
  app.say("show", page, HELP);
  app.say("toggle-lock", page);
  app.say("show", page, { title: "Subtract" });
  assert.deepEqual(app.ask("content"), HELP);
  app.say("toggle", page);
  app.say("toggle", page);
  assert.equal(app.ask("state").isLocked, false);
});

test("the window does not outlive the others, nor covers another application", () => {
  const app = application();
  app.say("toggle", app.page(1));
  app.help.closeWithTheLast(1);
  assert.equal(app.ask("state").isOpen, true);
  app.help.applicationHasFocus(false);
  assert.equal(app.windows[0].isOnTop, false);
  app.help.closeWithTheLast(0);
  assert.equal(app.ask("state").isOpen, false);
});

test("a page hears that another one has sent its help", () => {
  const app = application();
  const [first, second] = [app.page(1), app.page(2)];
  app.say("toggle", first);
  app.say("show", first, HELP);
  app.say("show", first, HELP);
  assert.deepEqual(first.heard, []);
  app.say("show", second, HELP);
  assert.deepEqual(first.heard, [["context-help:shown"]]);
});

test("a new size keeps the corner of the window that is by the edge of the screen", () => {
  const size = { width: 400, height: 300 };
  assert.deepEqual(fittedBounds({ x: 100, y: 100, width: 251, height: 137 }, size, SCREEN), { x: 100, y: 100, ...size });
  assert.deepEqual(fittedBounds({ x: 1660, y: 930, width: 251, height: 137 }, size, SCREEN), { x: 1511, y: 767, ...size });
});

/** A sender with a clock of the test's own, and elements that are nodes of a diagram. */
function sender({ helpOf = (subject) => ({ title: subject.id }) } = {}) {
  let timers = [];
  const sent = [];
  const page = createHelpSender({ isPanel: false, helpOf, send: (content) => sent.push(content), later: (action, wait) => { assert.equal(wait, HELP_DELAY_MS); const timer = { action }; timers.push(timer); return timer; }, cancel: (timer) => (timers = timers.filter((other) => other !== timer)) });
  page.stateChanged({ isOpen: true, isLocked: false, isFull: false });
  const element = (id, port) => ({ closest: (selector) => (selector === ".lienzo" ? {} : selector === "[data-nodo]" && id ? { dataset: { nodo: id, ...(port && { puerto: port }) } } : null) });
  return { page, sent, element, wait: () => { const due = timers; timers = []; due.forEach(({ action }) => action()); } };
}

test("the help follows the pointer once it has stayed, and an empty spot changes nothing", () => {
  const { page, sent, element, wait } = sender();
  page.pointerOver(element("a"), 0);
  page.pointerOver(element("b"), 0);
  page.pointerOver(element("b"), 0);
  wait();
  assert.deepEqual(sent, [{ title: "b" }], "only what it stayed over, once, though it moved inside");
  page.pointerOver(element("a"), 0);
  page.pointerOver(element(null), 0);
  wait();
  page.pointerOver(element("a"), 1);
  wait();
  assert.equal(sent.length, 1, "leaving before its time, or with a button held, nothing");
});

test("a terminal's type stays while the pointer is on its function, and nothing is worked out with the window closed or locked", () => {
  const asked = [];
  const { page, element, wait } = sender({ helpOf: (subject) => (asked.push([subject.id, subject.port]), { title: "x" }) });
  for (const [id, port] of [["a", "x"], ["a"], ["b"], ["a"]]) {
    page.pointerOver(element(id, port), 0);
    wait();
  }
  assert.deepEqual(asked, [["a", "x"], ["a", "x"], ["b", undefined], ["a", undefined]]);
  for (const state of [{ isOpen: true, isLocked: true }, { isOpen: false, isLocked: false }]) {
    page.stateChanged({ ...state, isFull: false });
    page.pointerOver(element("c"), 0);
    wait();
  }
  assert.equal(asked.length, 4);
});

test("the window escapes every text, and greys what Solder has no manual for", () => {
  const html = helpWindow({ title: "<b>", description: ["a < b"], types: [{ depth: 1, name: "<i>", type: "(string)", color: "#ff00ff" }], hasDetailedHelp: true }, { isOpen: true, isLocked: true, isFull: false });
  assert.ok(!/<b>|<i>|a < b/.test(html));
  assert.match(html, /ch-button is-greyed" data-button="detailed"/);
  assert.match(html, /Unlock \(Ctrl\+Shift\+L\)/);
});
