// The panel of a built application (DT-145 §4) without a window: what it draws from the Run's messages and what it says
// when the user operates it, over the document the builder writes.

import assert from "node:assert/strict";
import { test } from "node:test";

import { applicationFiles } from "../../application/build/application-files.ts";
import { pageFiles } from "../../application/build/page-files.ts";
import { dialogKey } from "../../application/panel/dialog-stack.ts";
import { createApplicationPanel } from "../../application/panel/application-panel.ts";
import { encodeFlatValue } from "../../core/runtime/flat-value-codec.mjs";
import { TO_RUN, TO_SCREEN, jsonBody, messageBytes, readMessage } from "../../core/runtime/panel-link.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const HOSTILE = `<img src=x onerror="run()"><script>run()</script>"'\`<svg onload=run()>`;
const HOW_IT_DRAWS = { separador: ".", medir: (text) => 6 * text.length, pathRules: "posix" };

/** The document of the application of `vi`, as its page reads it. */
function documentOf(vi) {
  const { files, errors } = applicationFiles({ graph: vi.g, catalog: CAT, oviName: "Test.ovi", title: HOSTILE });
  assert.ok(files, JSON.stringify(errors));
  return JSON.parse(new TextDecoder().decode(files.get("panel/panel.json")));
}

/** A string control, a number, a latch, an array and a chart, each with an indicator of its value. */
const everything = () => placed(
  buildOVI(CAT, (b) => {
    b.node("text", "str-control", { value: HOSTILE });
    b.node("textShown", "str-indicator");
    b.wire("text.result", "textShown.value");
    b.node("number", "control", { type: "i32", value: 3 });
    b.node("chart", "waveform-chart", { historyLength: 4 });
    b.wire("number.result", "chart.value");
    b.node("button", "bool-control", { style: "ok-button", mechanical: "latch-when-released" });
    b.node("lamp", "bool-indicator");
    b.wire("button.result", "lamp.value");
  }));

/** Every object of `vi` in its place on the panel, one under another. */
const placed = (vi) => ({ ...vi, g: { ...vi.g, nodos: vi.g.nodos.map((node, index) => ({ ...node, panel: { x: 20, y: 20 + 250 * index } })) } });

const concat = (...parts) => new Uint8Array(parts.flatMap((part) => [...part]));
const word = (value) => encodeFlatValue("i32", value);
/** The outbox's record of values of the object at `index`. */
const record = (index, type, ...values) => concat(word(index), word(values.length), ...values.map((value) => encodeFlatValue(type, value)));

test("the document has the panel and nothing of the diagram, and it opens with the values saved in the OVI", () => {
  const vi = everything();
  const document = documentOf(vi);
  assert.deepEqual(Object.keys(document.graphTypes), [vi.id.chart]);
  assert.ok(document.nodes.every((node) => node.x === undefined && node.y === undefined));
  assert.ok(!JSON.stringify(document).includes('"cables"'));
  assert.match(createApplicationPanel(document, HOW_IT_DRAWS).html(), />3</);
});

test("no text of the OVI or of the Run becomes HTML", () => {
  const vi = everything();
  const panel = createApplicationPanel(documentOf(vi), HOW_IT_DRAWS);
  const { indicators } = documentOf(vi);
  const index = indicators.findIndex(({ nodo }) => nodo === vi.id.textShown);
  assert.deepEqual(panel.receive(messageBytes(TO_SCREEN.PANEL, record(index, "string", HOSTILE))), { paint: "whole" });
  const whole = panel.html();
  panel.receive(messageBytes(TO_SCREEN.PANEL, record(index, "string", `${HOSTILE}${HOSTILE}`)));
  const [[, changed]] = panel.changedHtml();
  for (const html of [whole, changed]) {
    assert.ok(html.includes("&lt;img src=x"), "the text is shown");
    assert.doesNotMatch(html, /<(img|script|svg onload)/);
  }
});

test("a chart keeps the points of every message, as many as its history, and only what changed is drawn again", () => {
  const vi = everything();
  const document = documentOf(vi);
  const panel = createApplicationPanel(document, HOW_IT_DRAWS);
  panel.html();
  const index = document.indicators.findIndex(({ nodo }) => nodo === vi.id.chart);
  const { tipo } = document.indicators[index];
  assert.deepEqual(panel.receive(messageBytes(TO_SCREEN.PANEL, record(index, tipo, 1, 2, 3))), { paint: "changed" });
  panel.receive(messageBytes(TO_SCREEN.PANEL, record(index, tipo, 4, 5)));
  const drawn = panel.changedHtml();
  assert.deepEqual(drawn.map(([nodo]) => nodo), [vi.id.chart]);
  assert.deepEqual(panel.changedHtml(), [], "and then nothing waits");
});

test("what the user does goes to the Run as an inbox block, once, and a latch goes back when the Run read it", () => {
  const vi = everything();
  const document = documentOf(vi);
  const panel = createApplicationPanel(document, HOW_IT_DRAWS);
  const at = { x: 0, y: 0 };
  assert.deepEqual(panel.press({ tipo: "casilla", id: vi.id.number }, at), [], "typing says nothing yet");
  for (const key of ["Backspace", "4", "2"]) assert.deepEqual(panel.type({ key }), []);
  const [typed, ...others] = panel.type({ key: "Enter" });
  assert.deepEqual(others, []);
  const control = document.controls.findIndex(({ nodo }) => nodo === vi.id.number);
  assert.deepEqual(readMessage(typed), { kind: TO_RUN.WRITE, body: concat(word(control), word(4), word(42)) });
  assert.equal(panel.type({ key: "5" }), null, "nothing is being typed now");

  const button = { tipo: "objeto", id: vi.id.button };
  assert.deepEqual(panel.press(button, at), []);
  assert.equal(panel.release().length, 1, "when released");
  const read = document.indicators.length + document.controls.findIndex(({ nodo }) => nodo === vi.id.button);
  panel.receive(messageBytes(TO_SCREEN.PANEL, record(read, "boolean", false)));
  assert.deepEqual(panel.press(button, at), []);
  assert.equal(panel.release().length, 1, "it can be pressed again");
});

test("a value typed again is written again, and a control whose event locks the panel says so", () => {
  const vi = everything();
  const document = documentOf(vi);
  const locked = [];
  const locking = { ...document, controls: document.controls.map((control) => (control.nodo === vi.id.number ? { ...control, locksPanel: true } : control)) };
  const panel = createApplicationPanel(locking, HOW_IT_DRAWS, { onLocked: (on) => locked.push(on) });
  const type = (text) => {
    panel.press({ tipo: "casilla", id: vi.id.number }, { x: 0, y: 0 });
    for (const key of ["End", "Backspace", "Backspace", "Backspace", ...text]) panel.type({ key });
    return panel.type({ key: "Enter" });
  };
  assert.equal(type("4").length, 1);
  assert.equal(panel.tookLock(), true);
  assert.equal(type("4").length, 1, "the same value is a change too");
  panel.press({ tipo: "objeto", id: vi.id.button }, { x: 0, y: 0 });
  panel.release();
  assert.equal(panel.tookLock(), false);
  const lockIndex = document.indicators.length + document.controls.length + document.linkedObjects.length;
  for (const held of [1, 0]) panel.receive(messageBytes(TO_SCREEN.PANEL, concat(word(lockIndex), word(held))));
  assert.deepEqual(locked, [true, false]);
});

test("the mouse and the keys go to the Run as events, before what the same press does to a control", () => {
  const vi = everything();
  const document = documentOf(vi);
  const operatorEvents = [{ event: "mouse-down", scope: "pane", kind: 38, handlers: 0 }, { event: "key-down", scope: "control", nodo: vi.id.number, kind: 28, handlers: 0, locksPanel: true }];
  const panel = createApplicationPanel({ ...document, operatorEvents }, HOW_IT_DRAWS);
  const box = { tipo: "casilla", id: vi.id.number };
  const mouse = { button: 0, detail: 1 };
  const indexOf = (message) => new DataView(Uint8Array.from(readMessage(message).body).buffer).getInt32(0, true);
  assert.deepEqual(panel.press(box, { x: 5, y: 6 }, mouse).map(indexOf), [document.controls.length]);
  assert.equal(panel.tookLock(), false);
  assert.deepEqual(panel.type({ key: "7" }, { type: "keydown", key: "7", code: "Digit7" }).map(indexOf), [document.controls.length + 1], "the text is not taken yet");
  assert.equal(panel.tookLock(), true);
  const control = document.controls.findIndex(({ nodo }) => nodo === vi.id.number);
  assert.deepEqual(panel.type({ key: "Enter" }, { type: "keydown", key: "Enter", code: "Enter" }).map(indexOf), [document.controls.length + 1, control]);
  assert.deepEqual(panel.mouse("release", { tipo: "fondo" }, { x: 0, y: 0 }, mouse), [], "nobody handles it");
  const releases = createApplicationPanel({ ...document, operatorEvents: [{ event: "mouse-up", scope: "pane", kind: 43, handlers: 0 }] }, HOW_IT_DRAWS);
  const button = { tipo: "objeto", id: vi.id.button };
  releases.press(button, { x: 0, y: 0 }, mouse);
  const pressed = document.controls.findIndex(({ nodo }) => nodo === vi.id.button);
  assert.deepEqual(releases.release(button, { x: 0, y: 0 }, mouse).map(indexOf), [document.controls.length, pressed], "the release goes before what it does to the button");
});

test("the window asked to close is a question to the Run, whose answer comes with the panel", () => {
  const document = documentOf(everything());
  let closes = 0;
  const question = { event: "panel-close?", scope: "this-ovi", kind: 48, handlers: 0, asks: true };
  const panelWith = (entry) => createApplicationPanel({ ...document, operatorEvents: [entry] }, HOW_IT_DRAWS, { onMayClose: () => closes++ });
  assert.equal(panelWith(question).answersForWindow, false, "nobody handles it: it only waits for the panel to open");
  const panel = panelWith({ ...question, locksPanel: true });
  assert.deepEqual([panel.answersForWindow, panel.hearsOperator], [true, false], "it is not an event of the mouse");
  assert.equal(panel.receive(messageBytes(TO_SCREEN.CLOSE_ASKED)), "close-asked");
  const [asked] = panel.askToClose();
  assert.equal(new DataView(Uint8Array.from(readMessage(asked).body).buffer).getInt32(0, true), document.controls.length);
  const lockIndex = document.indicators.length + document.controls.length + document.linkedObjects.length;
  const MAY_CLOSE = 0x8000;
  for (const said of [1, 0, MAY_CLOSE]) panel.receive(messageBytes(TO_SCREEN.PANEL, concat(word(lockIndex), word(said))));
  assert.equal(closes, 1);
});

test("the Run's questions and its end are read, and a message it does not know is passed over", () => {
  const panel = createApplicationPanel(documentOf(everything()), HOW_IT_DRAWS);
  const hex = (text) => Buffer.from(text).toString("hex");
  const error = { automatic: true, status: true, code: 7, source: hex("Open\xe9"), message: hex("m") };
  assert.deepEqual(panel.receive(messageBytes(TO_SCREEN.QUESTION, { question: 1, error })).question.error, { ...error, source: "Open\xe9", message: "m" });
  const buttons = { message: hex("Go on?"), buttons: [hex("S\xed"), hex("No")] };
  assert.deepEqual(panel.receive(messageBytes(TO_SCREEN.QUESTION, { question: 2, buttons })), { question: { question: 2, buttons: { message: "Go on?", buttons: ["S\xed", "No"] } } });
  assert.deepEqual(panel.receive(messageBytes(TO_SCREEN.QUESTION_CLOSED, { question: 2 })), { questionClosed: 2 }, "taken back (DT-189)");
  assert.deepEqual(panel.receive(messageBytes(TO_SCREEN.ENDED, { how: "done" })), { ended: { how: "done" } });
  assert.equal(panel.receive(messageBytes(200, new Uint8Array(9))), null);
  assert.deepEqual(panel.greeting({ protocol: 1 }).map((message) => readMessage(message).kind), [TO_RUN.HELLO, TO_RUN.WANT]);
  assert.deepEqual(jsonBody(readMessage(panel.greeting({ protocol: 1 })[0]).body), { protocol: 1 });
});

test("the keys of a dialog over the panel, Shift+Tab by its place on the keyboard too", () => {
  const does = (key, code = key, shiftKey = false) => dialogKey({ key, code, shiftKey });
  assert.deepEqual([does("Escape"), does("Enter"), does(" ", "Space"), does("a", "KeyA")], ["close", "press", "press", null]);
  assert.deepEqual([does("Tab"), does("Tab", "Tab", true), does("Unidentified", "Tab", true)], ["next", "previous", "previous"], "WebKitGTK gives Shift+Tab another name");
});

test("the page is JavaScript a web engine runs, complete, with nothing of the compiler or the diagram", () => {
  const files = pageFiles("solder");
  const code = [...files].filter(([name]) => /\.(ts|mjs)$/.test(name));
  for (const [name, bytes] of code) {
    const text = new TextDecoder().decode(bytes);
    for (const [, imported] of text.matchAll(/^(?:import|export)\s[^;]*?from\s+"(\.[^"]+)"/gms)) {
      assert.ok(files.has(new URL(imported, `file:///${name}`).pathname.slice(1)), `${name} imports ${imported}`);
    }
  }
  const names = code.map(([name]) => name);
  assert.deepEqual(names.filter((name) => /runtime-library|compiler\/compiler|diagram-view|diagram-editing/.test(name)), []);
  const page = new TextDecoder().decode(files.get("panel/index.html"));
  assert.match(page, /default-src 'none'; script-src 'self'; /);
  assert.match(page, /class="lienzo lienzo-front-panel sd-panel sd-style-solder"/, "the panel is dressed in its style");
  for (const [, named] of page.matchAll(/(?:href|src)="([^"]+)"/g)) assert.ok(files.has(`panel/${named}`), named);
});

test("a Tab Control shows what is on its page alone, and what the Run writes on another page is there when it is shown (DT-188)", () => {
  const vi = buildOVI(CAT, (b) => {
    b.node("tab", "tab-indicator");
    b.node("page", "control", { type: "u16" });
    b.wire("page.result", "tab.value");
    b.node("first", "str-indicator");
    b.node("text", "str-control", { value: "a" });
    b.wire("text.result", "first.value");
  });
  const page = (index) => ({ page: { tab: vi.id.tab, index } });
  const onPages = { [vi.id.tab]: { x: 20, y: 20 }, [vi.id.page]: { x: 400, y: 20 }, [vi.id.first]: { x: 40, y: 80, ...page(0) }, [vi.id.text]: { x: 40, y: 80, ...page(1) } };
  const document = documentOf({ ...vi, g: { ...vi.g, nodos: vi.g.nodos.map((node) => ({ ...node, panel: onPages[node.id] })) } });
  const panel = createApplicationPanel(document, HOW_IT_DRAWS);
  const isDrawn = (html, id) => html.includes(`data-nodo="${id}"`);
  const start = panel.html();
  assert.deepEqual([vi.id.first, vi.id.text].map((id) => isDrawn(start, id)), [true, false]);
  const indexOf = (id) => document.indicators.findIndex(({ nodo }) => nodo === id);
  panel.receive(messageBytes(TO_SCREEN.PANEL, record(indexOf(vi.id.tab), document.indicators[indexOf(vi.id.tab)].tipo, 1)));
  assert.equal(panel.changedHtml(), null, "another page is shown, so all of it is painted");
  assert.deepEqual([vi.id.first, vi.id.text].map((id) => isDrawn(panel.html(), id)), [false, true]);
  panel.receive(messageBytes(TO_SCREEN.PANEL, record(indexOf(vi.id.first), "string", "hidden")));
  assert.deepEqual(panel.changedHtml(), []);
  panel.receive(messageBytes(TO_SCREEN.PANEL, record(indexOf(vi.id.tab), document.indicators[indexOf(vi.id.tab)].tipo, 0)));
  assert.match(panel.html(), /hidden/);
});
