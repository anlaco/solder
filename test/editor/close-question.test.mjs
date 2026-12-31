// The window's closing while its OVI runs (DT-146), as measured in LabVIEW
// (labview-captures/reports/2026-12-22-event-structure-panel-close.md).

import assert from "node:assert/strict";
import { test } from "node:test";

import { waitsForRun } from "../../editor/electron/close-flow.mjs";
import { createCloseQuestion } from "../../editor/src/front-panel/close-question.mjs";
import { createPanelLock } from "../../editor/src/front-panel/panel-lock.mjs";

/** A window whose panel's lock says nothing by itself: what it did, in order. */
function windowThatAsks({ isHandled = true } = {}) {
  const did = [];
  const lock = createPanelLock({ setTimer: () => () => {} });
  const question = createCloseQuestion({ lock, ask: () => (did.push("asked"), isHandled), close: () => did.push("closed") });
  return { did, lock, question };
}

test("the window closes when the Run lets it, once, and never without having been asked", () => {
  const { did, question } = windowThatAsks();
  question.allowed();
  assert.deepEqual(did, []);
  question.asked();
  assert.deepEqual(did, ["asked"]);
  question.allowed();
  question.allowed();
  assert.deepEqual(did, ["asked", "closed"]);
});

test("a window asked to close while an event locks the panel waits its turn, after what was done before", () => {
  const { did, lock, question } = windowThatAsks();
  lock.said(true);
  lock.act(() => (did.push("click"), false));
  question.asked();
  question.asked();
  assert.deepEqual(did, []);
  lock.said(false);
  assert.deepEqual(did, ["click", "asked"], "the second one waits for the lock of the first");
  lock.said(false);
  assert.deepEqual(did, ["click", "asked", "asked"]);
});

test("the end of the Run forgets the question: the window stays, and is closed by asking again", () => {
  const { did, lock, question } = windowThatAsks();
  question.asked();
  lock.end();
  question.end();
  question.allowed();
  assert.deepEqual(did, ["asked"]);
});

test("the main process waits for a Run only while it goes on, its page lives and it has not answered", () => {
  const asking = { isRunning: true, asks: true, isAllowed: false, isPageAlive: true };
  assert.equal(waitsForRun(asking), true);
  for (const change of [{ isRunning: false }, { asks: undefined }, { isAllowed: true }, { isPageAlive: false }]) assert.equal(waitsForRun({ ...asking, ...change }), false, JSON.stringify(change));
});
