// The window's side of what a Run's Property Nodes change (DT-072 §6, DT-143).

import assert from "node:assert/strict";
import { test } from "node:test";

// front-panel.mjs and terminal-creation.mjs import each other; entered from diagram-view.mjs, as the editor enters it,
// the cycle resolves.
import "../../editor/src/block-diagram/diagram-view.mjs";
import { caja } from "../../editor/src/front-panel/front-panel.mjs";
import * as PP from "../../editor/src/front-panel/panel-properties.mjs";
import { applyPanelChange } from "../../editor/src/window/panel-changes.mjs";

/** A panel with one indicator whose run state the test reads back. */
function fakePanel() {
  const graph = { nodos: [{ id: "shown", tipo: "indicator", panel: { x: 10, y: 20 } }], cables: [] };
  let runState;
  return { graph: () => graph, runState: () => runState, setGraph: () => {}, setRunState: (state) => (runState = state) };
}

test("a property the Run changed is shown by the window and handed to the next Run, with the object's Bounds", () => {
  const panel = fakePanel();
  applyPanelChange({ nodo: "shown", property: "Visible", value: false }, panel);
  assert.equal(PP.isVisible(panel.runState(), "shown"), false);
  const { ancho, alto } = caja(panel.graph().nodos[0]);
  const start = PP.runStartState(panel.graph(), panel.runState(), ["shown"]);
  assert.deepEqual(start.objects.shown, { visible: false, bounds: { Width: ancho, Height: alto } });
});

test("a Run started before any Property Node changed the panel still gets the Bounds", () => {
  const start = PP.runStartState(fakePanel().graph(), undefined, ["shown"]);
  assert.ok(start.objects.shown.bounds.Width > 0);
  assert.equal(start.keyFocus, null);
});
