// The mouse and the keyboard as events of an Event Structure (DT-146): who gets each, in which order and with what, as measured
// in LabVIEW 2026 Q3 (labview-captures/reports/2026-12-22-event-structure-mouse-key.md).

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import { compilar } from "../../core/compiler/compiler.ts";
import { EVENTS, caseNames, handledOperatorEvents, offeredItems } from "../../core/model/event-structure.ts";
import { VIRTUAL_KEYS } from "../../core/model/operator-events.ts";
import { withCases } from "../../core/model/event-structure-edits.ts";
import * as D from "../../editor/src/block-diagram/edit-events-dialog.mjs";
import { createOperatorEvents, pointerPlace } from "../../editor/src/front-panel/operator-events.mjs";
import { createPanelLock } from "../../editor/src/front-panel/panel-lock.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const OPERATOR_EVENTS = EVENTS.filter((event) => event.operator);
const scopesOf = ({ name, scopes }) => scopes.flatMap((scope) => (scope === "control" ? ["a", "b"].map((nodo) => ({ event: name, scope, nodo })) : [{ event: name, scope }]));
/** Every event of the pane, the OVI and the controls a and b. */
const everything = () => createOperatorEvents(OPERATOR_EVENTS.flatMap(scopesOf));

const ON = (object) => ({ inPane: true, object });
const OUT = { inPane: false, object: null };
const AT = { x: 78.4, y: 70 };
const mouse = (event = {}) => ({ button: 0, buttons: 0, detail: 1, ...event });
const key = (name, event = {}) => ({ type: "keydown", key: name, code: "", location: 0, repeat: false, ...event });
/** Each event as `source event`. */
const said = (events) => events.map(({ event, scope, nodo }) => `${nodo ?? scope} ${event}`);

test("the pane gets the presses and the releases on a control too, and before it; the wheel, after it", () => {
  const operator = everything();
  assert.deepEqual(said(operator.press(ON("a"), AT, mouse())), ["pane mouse-down", "a mouse-down"]);
  assert.deepEqual(said(operator.press(ON(null), AT, mouse())), ["pane mouse-down"]);
  assert.deepEqual(said(operator.release(ON("b"), AT, mouse())), ["pane mouse-up", "b mouse-up"], "to who is under the pointer now");
  assert.deepEqual(said(operator.release(OUT, AT, mouse())), [], "outside the window, to nobody");
  assert.deepEqual(said(operator.wheel(ON("a"), AT, mouse({ wheelDeltaY: 120 }))), ["a mouse-wheel", "pane mouse-wheel"]);
});

test("Enter, Move and Leave come in LabVIEW's order as the pointer crosses the panel", () => {
  const operator = everything();
  assert.deepEqual(said(operator.move(ON(null), AT)), ["this-ovi mouse-enter", "pane mouse-enter", "pane mouse-move"]);
  assert.deepEqual(said(operator.move(ON("a"), AT)), ["pane mouse-move", "a mouse-enter", "a mouse-move"]);
  assert.deepEqual(said(operator.move(ON("a"), AT)), ["pane mouse-move", "a mouse-move"], "between its parts nothing is entered");
  assert.deepEqual(said(operator.move(ON("b"), AT)), ["a mouse-leave", "pane mouse-move", "b mouse-enter", "b mouse-move"]);
  assert.deepEqual(said(operator.move(OUT, AT)), ["b mouse-leave", "pane mouse-leave"], "onto the toolbar");
  assert.deepEqual(said(operator.leave()), ["this-ovi mouse-leave"]);
  assert.deepEqual(operator.leave(), []);
});

test("a click carries its place in the panel, its button, whether it is a double one and its keys", () => {
  const operator = everything();
  const fieldsOf = (event) => operator.press(ON(null), AT, mouse(event))[0].fields;
  assert.deepEqual(fieldsOf({}), { Coords: { Horizontal: 78, Vertical: 70 }, Button: 1, Mods: [false, false], PlatMods: { Shift: false, Ctrl: false, Alt: false, Cmd: false, Opt: false } });
  assert.deepEqual([1, 2].map((button) => fieldsOf({ button }).Button), [3, 2], "middle and right");
  assert.deepEqual(fieldsOf({ detail: 2, ctrlKey: true }).Mods, [true, true]);
  assert.deepEqual(said(operator.release(ON("a"), AT, mouse({ button: 2 }))), [], "a right click on a control has no Mouse Up");
});

test("the wheel gives an event a notch, up positive, and waits for a whole one", () => {
  const operator = everything();
  const deltas = (event) => operator.wheel(ON(null), AT, mouse(event)).map(({ fields }) => [fields.Delta, fields.Orientation]);
  assert.deepEqual(deltas({ wheelDeltaY: 120 }), [[1, 1]]);
  assert.deepEqual(deltas({ wheelDeltaY: -240 }), [[-1, 1], [-1, 1]]);
  assert.deepEqual([deltas({ wheelDeltaY: 60 }), deltas({ wheelDeltaY: 60 })], [[], [[1, 1]]]);
  assert.deepEqual(deltas({ wheelDeltaX: -120 }), [[1, 0]], "to the right");
});

test("a key goes to the OVI and then to the control being typed into, once pressed, repeated and once released", () => {
  const operator = everything();
  assert.deepEqual(said(operator.key(key("x"), null)), ["this-ovi key-down"]);
  assert.deepEqual(said(operator.key(key("x"), "a")), ["this-ovi key-down", "a key-down"]);
  assert.deepEqual(said(operator.key(key("x", { repeat: true }), "a")), ["this-ovi key-repeat", "a key-repeat"]);
  const [up] = operator.key(key("x", { type: "keyup", code: "KeyX" }), null);
  assert.deepEqual([up.event, up.fields.ScanCode, up.fields.Char], ["key-up", 53, undefined]);
});

test("Char, VKey and ScanCode are the ones LabVIEW gave for each key", () => {
  const measured = [
    ["a", "KeyA", 97, "ASCII", 38], ["A", "KeyA", 65, "ASCII", 38], ["5", "Digit5", 53, "ASCII", 14], ["Enter", "Enter", 0, "Return", 36], ["Enter", "NumpadEnter", 0, "Enter", 104],
    ["Escape", "Escape", 0, "Escape", 9], ["Tab", "Tab", 9, "ASCII", 23], ["Backspace", "Backspace", 8, "ASCII", 22], ["Delete", "Delete", 0, "Delete", 119], ["F5", "F5", 0, "F5", 71],
    ["ArrowLeft", "ArrowLeft", 0, "Left", 113], [" ", "Space", 32, "ASCII", 65], ["n", "KeyN", 110, "ASCII", 57], ["Shift", "ShiftLeft", 0, "Shift", 50], ["Control", "ControlLeft", 0, "Ctrl", 37], ["Alt", "AltLeft", 0, "Alt", 64],
  ];
  const operator = everything();
  const given = measured.map(([name, code]) => {
    const { Char, VKey, ScanCode } = operator.key(key(name, { code }), null)[0].fields;
    return [name, code, Char, VIRTUAL_KEYS[VKey], ScanCode];
  });
  assert.deepEqual(given, measured);
  assert.equal(VIRTUAL_KEYS.length, 55);
  assert.deepEqual(operator.key(key("Enter", { location: 3 }), null)[0].fields.Mods, [true, false], "Num Pad");
});

test("only what some structure handles is made, and it says whether it locks the panel", () => {
  const operator = createOperatorEvents([{ event: "mouse-down", scope: "control", nodo: "a", locksPanel: true }, { event: "mouse-up", scope: "pane" }]);
  const pressed = operator.press(ON("a"), AT, mouse());
  assert.deepEqual([said(pressed), operator.lock(pressed)], [["a mouse-down"], true]);
  assert.deepEqual([operator.press(ON("b"), AT, mouse()), operator.lock(operator.release(ON("a"), AT, mouse()))], [[], false]);
  assert.equal(createOperatorEvents().isWanted, false);
});

test("an element of a cluster is its cluster, which is what the dialog offers as a source", () => {
  const nodes = [{ id: "c" }, { id: "inner", inside: "c" }, { id: "deep", inside: "inner" }];
  assert.deepEqual(pointerPlace({ tipo: "casilla", id: "deep" }, nodes), ON("c"));
  assert.deepEqual([pointerPlace({ tipo: "fondo" }, nodes), pointerPlace(null, nodes)], [ON(null), OUT]);
});

test("of the moves made while a locking Mouse Move is handled only the newest stays, and anything else keeps its place", () => {
  const done = [];
  const lock = createPanelLock({ setTimer: () => () => {} });
  const act = (name, options) => lock.act(() => (done.push(name), name.startsWith("move")), options);
  const MOVE = { replaces: "move" };
  act("move 1", MOVE);
  ["move 2", "move 3"].forEach((name) => act(name, MOVE));
  act("click");
  ["move 4", "move 5"].forEach((name) => act(name, MOVE));
  for (let round = 0; round < 3; round++) {
    lock.said(true);
    lock.said(false);
  }
  assert.deepEqual(done, ["move 1", "move 3", "click", "move 5"]);
});

// ——— On the diagram ———

const frameOf = (...events) => ({ eventos: events });
const PANE = { scope: "pane" };
const THIS_OVI = { scope: "this-ovi" };

test("a case of events that carry other things offers the rows they share", () => {
  const down = { event: "mouse-down", source: PANE };
  const keyDown = { event: "key-down", source: THIS_OVI };
  assert.deepEqual(offeredItems(frameOf(down)), ["Source", "Type", "Time", "Coords", "Button", "Mods", "PlatMods"]);
  assert.deepEqual(offeredItems(frameOf(down, keyDown)), ["Source", "Type", "Time", "PlatMods"], "measured: their Mods are not the same");
  assert.deepEqual(offeredItems(frameOf({ event: "mouse-down", source: "a" }, { event: "value-change", source: "a" })), ["Source", "Type", "Time", "CtlRef"]);
  assert.deepEqual(caseNames(Gr.nuevo(), [frameOf(down, keyDown)]), ['Key Down;  "Pane": Mouse Down']);
});

test("Edit Events writes every event of the mouse and the keyboard and the module knows them", () => {
  const { g, id } = buildOVI(CAT, (b) => {
    b.node("a", "control");
    b.loop("es", "event-structure");
  });
  const press = (dialog, part) => D.click(dialog, `${D.DIALOG_ID}.${part}`).dialog;
  const structureIn = (graph) => graph.nodos.find((node) => node.id === id.es);
  const start = D.open(g, CAT, structureIn(g), "new");
  const chosen = ["group-panes", "source-pane", "group-events-mouse", "event.mouse-down"].reduce(press, start);
  const edited = D.apply(g, press(press(press(chosen, "add"), "source-this-ovi"), "group-events-key"));
  assert.deepEqual(handledOperatorEvents(edited), [{ event: "mouse-down", scope: "pane", locksPanel: true }]);
  const onEach = OPERATOR_EVENTS.flatMap(({ name, scopes }) => scopes.map((scope) => ({ eventos: [{ event: name, source: scope === "control" ? structureIn(g) && g.nodos.find((node) => node.id === id.a).name : { scope } }] })));
  const all = withCases(g, CAT, id.es, [{ de: 0, eventos: [{ event: "timeout" }] }, ...onEach], 0);
  const compiled = compilar(all, CAT);
  assert.deepEqual(compiled.errores ?? [], []);
  assert.deepEqual(compiled.operatorEvents.map(({ event, scope, nodo }) => [event, scope, nodo]), handledOperatorEvents(all).map(({ event, scope, nodo }) => [event, scope, nodo]));
});
