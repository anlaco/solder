// File ▸ Close and File ▸ Close All: what LabVIEW asks and in which order
// (labview-captures/reports/2026-10-15-file-close.md). The questions themselves are save-questions.test.mjs's.

import assert from "node:assert/strict";
import { test } from "node:test";

import { closeAllDialogText, closeAllOrder, closeDialogText } from "../../editor/electron/close-flow.mjs";

test("the Close dialog has LabVIEW's title and texts, without «(Close)» in the title", () => {
  assert.deepEqual(closeDialogText("Untitled 3"), {
    title: "Save changes before closing?",
    message: "Untitled 3 has unsaved changes.",
    detail: "Untitled 3 is about to leave memory. Its unsaved changes will be lost.",
  });
});

test("the Close All dialog offers to apply the answer to the rest, and has no box for a later one", () => {
  // Measured (§6): Untitled 3 and Untitled 2 modified, "Apply same action to the remaining 2 affected items".
  const first = closeAllDialogText("Untitled 3", ["Untitled 3", "Untitled 2"]);
  assert.equal(first.title, "Save changes? (Close All)");
  assert.equal(first.message, "Untitled 3 has unsaved changes.");
  assert.equal(first.checkboxLabel, "Apply same action to the remaining 2 affected items");
  assert.equal(closeAllDialogText("Untitled 2", []).checkboxLabel, null);
});

test("Close All asks about the VI created last first", () => {
  const ovis = [{ id: 2 }, { id: 4 }, { id: 3 }];
  assert.deepEqual(closeAllOrder(ovis, (vi) => vi.id).map((vi) => vi.id), [4, 3, 2]);
});
