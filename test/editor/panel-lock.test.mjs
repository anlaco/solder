// The viewer's side of an Event Structure's lock on the panel, and what counts as a change of a control (DT-146), as
// measured in LabVIEW 2026 Q3 (labview-captures/reports/2026-12-22-event-structure-runtime-operator.md).

import assert from "node:assert/strict";
import { test } from "node:test";

import * as Gr from "../../core/model/graph.ts";
import { snapshotMessages } from "../../editor/src/window/run-viewer.mjs";
import { createRunRecord } from "../../core/runtime/run-record.mjs";
import * as CV from "../../core/model/control-values.ts";
import * as P from "../../editor/src/front-panel/front-panel.mjs";
import * as PO from "../../editor/src/front-panel/panel-operation.mjs";
import { createPanelLock } from "../../editor/src/front-panel/panel-lock.mjs";
import { CAT } from "../helpers.mjs";

/** A lock whose timers run by hand, and what was done, in order. */
function lockInTheHand() {
  const timers = new Set();
  const done = [];
  const lock = createPanelLock({ setTimer: (step) => (timers.add(step), () => timers.delete(step)) });
  const act = (name, locks = false) => lock.act(() => (done.push(name), locks));
  return { lock, done, act, runTimers: () => [...timers].forEach((step) => (timers.delete(step), step())) };
}

test("what is done while an event locks the panel waits, and is done in order as each lock ends", () => {
  const { lock, done, act } = lockInTheHand();
  act("a", true);
  act("b", true);
  act("c");
  assert.deepEqual(done, ["a"], "the change itself is taken as the lock, before the Run says so");
  lock.said(true);
  assert.deepEqual(done, ["a"]);
  lock.said(false);
  assert.deepEqual(done, ["a", "b"], "and the next one that locks stops the rest again");
  lock.said(true);
  lock.said(false);
  assert.deepEqual(done, ["a", "b", "c"]);
  assert.equal(lock.isHolding(), false);
});

test("a lock that the Run never confirms opens by itself, and the end of the Run drops what waited", () => {
  const { lock, done, act, runTimers } = lockInTheHand();
  act("a", true);
  act("b");
  runTimers();
  assert.deepEqual(done, ["a", "b"]);
  lock.said(true);
  act("c");
  lock.end();
  lock.said(false);
  assert.deepEqual(done, ["a", "b"]);
});

test("a window that attaches while the panel is locked is told", () => {
  const record = createRunRecord();
  record.start();
  record.note({ bloqueado: true });
  assert.ok(snapshotMessages(record.snapshot()).some((message) => message.bloqueado === true));
  record.note({ bloqueado: false });
  assert.ok(!snapshotMessages(record.snapshot()).some((message) => message.bloqueado));
});

// ——— What the operator changed ———

const DRAWING = { separador: ".", medir: (text) => text.length * 6, pathRules: "posix" };
function panelWith(block, config, value) {
  const made = Gr.crearEnPanel(Gr.nuevo(), CAT, block, 20, 20, "x", config);
  return { panel: P.inicial(CV.setCurrentValue(made.g, made.id, value)), id: made.id };
}
const type = (panel, ...keys) => keys.reduce((state, key) => PO.typeInPanel(state, { key }), panel);

test("a number typed and taken is a change, even the same one; opened and left, or escaped, it is not", () => {
  const { panel, id } = panelWith("control", undefined, 5);
  const opened = P.editarValor(panel, DRAWING, id, false);
  const typed = type(opened, "End", "Backspace", "5");
  assert.equal(PO.typedControl(typed, type(typed, "Enter")), id, "5 over 5");
  assert.equal(PO.typedControl(opened, P.confirmar(opened)), null, "nothing was typed");
  const other = type(opened, "7");
  assert.equal(PO.typedControl(other, type(other, "Enter")), id);
  assert.equal(PO.typedControl(opened, other), null, "nor while it is being typed");
});

test("a latch that nobody has read goes back to FALSE with the next click", () => {
  const { panel, id } = panelWith("bool-control", { mechanical: "latch-when-released" }, false);
  const click = (state) => {
    const { panel: down, pressed } = PO.pressWhileRunning(state, DRAWING, { tipo: "objeto", id }, { x: 0, y: 0 });
    return PO.releaseWhileRunning(down, pressed);
  };
  const valueOf = (state) => CV.currentValue(state.g.nodos.find((node) => node.id === id));
  const once = click(panel);
  assert.deepEqual([valueOf(once), valueOf(click(once))], [true, false]);
});
