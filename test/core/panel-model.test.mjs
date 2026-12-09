// The Run's panel model (DT-127 §1, §2): it answers the rows itself and tells the viewers only what changed.

import assert from "node:assert/strict";
import { test } from "node:test";

import { createPanelModel } from "../../core/runtime/panel-model.mjs";

const link = { nodo: "n1", label: "Numeric", position: { Left: 10, Top: 20 } };

test("a write of what the object already shows is no change: a loop rewriting Visible tells the viewers nothing", () => {
  const changes = [];
  const model = createPanelModel({ panelOpen: true, onChange: (change) => changes.push(change) });
  for (let turn = 0; turn < 100; turn++) model.set(link, "Visible", turn % 50 < 25);
  assert.deepEqual(changes.map((change) => change.value), [false, true, false], "only the flips (the first write hides it, from visible)");
  model.set(link, "Disabled", 0);
  model.set(link, "Position", { Left: 10, Top: 20 });
  model.set(link, "Label:Text", "Numeric");
  model.set(link, "Key Focus", false);
  assert.equal(changes.length, 3, "rewriting the start state of Disabled, Position, Label.Text and Key Focus changes nothing");
});

test("it starts from the window's state, answers Key Focus only while a window shows the panel, and leaves Bounds to the window", () => {
  const drawn = { get: (_link, property) => (property === "Bounds" ? { Width: 50, Height: 18 } : undefined), set: () => undefined };
  const shown = createPanelModel({ initial: { objects: { n1: { visible: false, disabled: 2 } }, keyFocus: null }, panelOpen: true, drawn });
  assert.equal(shown.get(link, "Visible"), false);
  assert.equal(shown.get(link, "Disabled"), 2);
  assert.deepEqual(shown.get(link, "Bounds"), { Width: 50, Height: 18 });
  shown.set(link, "Key Focus", true);
  assert.equal(shown.get(link, "Key Focus"), true);
  const closed = createPanelModel();
  closed.set(link, "Key Focus", true);
  assert.equal(closed.get(link, "Key Focus"), false, "with no panel open Key Focus reads FALSE (measured)");
  assert.deepEqual(closed.get(link, "Position"), { Left: 10, Top: 20 });
  assert.deepEqual(closed.get(link, "Caption:Text"), { error: 1320 });
});
