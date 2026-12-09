// The window's answers to a Run's Property Node rows (DT-072 §6, amended 2026-12-09).

import assert from "node:assert/strict";
import { test } from "node:test";

// front-panel.mjs and terminal-creation.mjs import each other; entered from diagram-view.mjs, as the editor enters it,
// the cycle resolves.
import "../../editor/src/block-diagram/diagram-view.mjs";
import { answerPanelRequest } from "../../editor/src/window/panel-requests.mjs";

/** A panel with one indicator whose run state the test reads back. */
function fakePanel() {
  const graph = { nodos: [{ id: "shown", tipo: "indicator" }], cables: [] };
  let runState;
  return { graph: () => graph, runState: () => runState, setGraph: () => {}, setRunState: (state) => (runState = state) };
}

test("a Value write's draw is answered at once, never at the next frame of the display", () => {
  // Waiting for requestAnimationFrame made 10 000 writes take ~170 s in the editor; LabVIEW takes ≈ 277 µs a write.
  const frames = [];
  globalThis.requestAnimationFrame = (callback) => frames.push(callback);
  try {
    const answers = [];
    answerPanelRequest({ kind: "draw", request: null }, fakePanel(), (value) => answers.push(value));
    assert.deepEqual(answers, [null], "answered before any frame");
    assert.equal(frames.length, 0, "no frame asked for");
  } finally {
    delete globalThis.requestAnimationFrame;
  }
});

test("a row written is read back over the panel's run state", () => {
  const panel = fakePanel();
  const answers = [];
  answerPanelRequest({ kind: "set", request: { nodo: "shown", property: "Visible", value: false } }, panel, (value) => answers.push(value));
  answerPanelRequest({ kind: "get", request: { nodo: "shown", property: "Visible" } }, panel, (value) => answers.push(value));
  assert.equal(answers.length, 2, "each request answered once");
  assert.equal(answers[1], false);
});
