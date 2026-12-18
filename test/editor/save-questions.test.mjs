// The save questions of Close All, Close Project and Exit: one dialog that can answer for the rest, or one per item
// (labview-captures/reports/2026-10-15-file-close.md §6, 2026-11-22-typedef-from-constants.md Q5,
// 2026-12-18-window-close-labview-3.md Q3).

import assert from "node:assert/strict";
import { test } from "node:test";

import {
  SAVE_ALL_BUTTONS, SAVE_ANSWERS, SAVE_BUTTONS, SAVE_BUTTON_ANSWERS, saveQuestionBox, saveQuestionReply, saveQuestionText,
} from "../../editor/electron/save-questions.mjs";
import { clean, dirty, saveScenario } from "./save-scenario.mjs";

test("the buttons are LabVIEW's, with Save - All and Don't Save - All while the box is checked", () => {
  assert.deepEqual(SAVE_BUTTONS, ["Save", "Don't Save", "Cancel"]);
  assert.deepEqual(SAVE_ALL_BUTTONS, ["Save - All", "Don't Save - All", "Cancel"]);
  assert.deepEqual(SAVE_BUTTON_ANSWERS, [SAVE_ANSWERS.save, SAVE_ANSWERS.dontSave, SAVE_ANSWERS.cancel]);
});

test("the box counts every affected item, the one asked about included, and lists them", () => {
  // Measured: "Control 2", "Control 1", "Untitled 1" read "the remaining 3"; two items read "the remaining 2".
  const text = saveQuestionText("Save changes? (Close All)", "Control 2", ["Control 2", "Control 1", "Untitled 1"]);
  assert.equal(text.checkboxLabel, "Apply same action to the remaining 3 affected items");
  assert.equal(text.message, "Control 2 has unsaved changes.");
  assert.match(text.detail, /^Control 2 is about to leave memory\. Its unsaved changes will be lost\.\n\nAffected items:\n {4}Control 2\n {4}Control 1\n {4}Untitled 1$/);
  const alone = saveQuestionText("Save changes? (Exit)", "Loop.ovi", ["Loop.ovi"]);
  assert.equal(alone.checkboxLabel, null, "a single item has no box");
  assert.equal(alone.detail, "Loop.ovi is about to leave memory. Its unsaved changes will be lost.");
});

test("the message box is checked by default and its reply says whether the answer serves the rest", () => {
  const several = saveQuestionText("Save changes? (Exit)", "a", ["a", "b"]);
  const box = saveQuestionBox(several);
  assert.deepEqual([box.buttons, box.checkboxChecked, box.defaultId, box.cancelId], [SAVE_ALL_BUTTONS, true, 0, 2]);
  assert.deepEqual(saveQuestionReply(several, { response: 1, checkboxChecked: true }), { answer: SAVE_ANSWERS.dontSave, applyToRemaining: true });
  assert.deepEqual(saveQuestionReply(several, { response: 1, checkboxChecked: false }), { answer: SAVE_ANSWERS.dontSave, applyToRemaining: false });
  const one = saveQuestionText("Save changes? (Exit)", "a");
  assert.deepEqual([saveQuestionBox(one).buttons, "checkboxLabel" in saveQuestionBox(one)], [SAVE_BUTTONS, false]);
  assert.deepEqual(saveQuestionReply(one, { response: 5 }), { answer: SAVE_ANSWERS.cancel, applyToRemaining: false }, "Escape cancels");
});

test("Don't Save - All answers once for every item with changes and skips the ones without", async () => {
  const flow = saveScenario([dirty("Untitled 3"), clean("Untitled 4"), dirty("Untitled 2")], {
    "Untitled 3": { answer: SAVE_ANSWERS.dontSave, applyToRemaining: true },
  });
  assert.equal(await flow.run(), true);
  assert.deepEqual(flow.asked, [["Untitled 3", ["Untitled 3", "Untitled 2"]]]);
  assert.deepEqual(flow.saved, []);
});

test("with the box unchecked each item is asked about on its own, the later ones without box or list", async () => {
  const flow = saveScenario([dirty("Untitled 7"), dirty("Untitled 6"), dirty("Untitled 5")], {
    "Untitled 7": { answer: SAVE_ANSWERS.dontSave, applyToRemaining: false },
    "Untitled 6": { answer: SAVE_ANSWERS.save, applyToRemaining: false },
    "Untitled 5": { answer: SAVE_ANSWERS.dontSave, applyToRemaining: false },
  });
  assert.equal(await flow.run(), true);
  assert.deepEqual(flow.asked, [["Untitled 7", ["Untitled 7", "Untitled 6", "Untitled 5"]], ["Untitled 6", []], ["Untitled 5", []]]);
  assert.deepEqual(flow.saved, ["Untitled 6"]);
});

test("Save - All saves every item with changes; a cancelled Save As cancels the whole operation", async () => {
  const replies = { a: { answer: SAVE_ANSWERS.save, applyToRemaining: true } };
  const saving = saveScenario([dirty("a"), dirty("b")], replies);
  assert.equal(await saving.run(), true);
  assert.deepEqual(saving.saved, ["a", "b"]);
  const cancelled = saveScenario([dirty("a"), dirty("b")], replies, { saveWorks: false });
  assert.equal(await cancelled.run(), false);
  assert.deepEqual(cancelled.saved, ["a"]);
});

test("Cancel at any question stops asking and lets nothing go", async () => {
  const first = saveScenario([dirty("a"), dirty("b")], { a: { answer: SAVE_ANSWERS.cancel, applyToRemaining: true } });
  assert.equal(await first.run(), false);
  assert.deepEqual(first.asked.map(([name]) => name), ["a"]);
  // Measured on Exit (Q3): Don't Save on Sub.vi unchecked, then Cancel on Loop.vi cancels the whole Exit.
  const later = saveScenario([dirty("Sub"), dirty("Loop")], {
    Sub: { answer: SAVE_ANSWERS.dontSave, applyToRemaining: false },
    Loop: { answer: SAVE_ANSWERS.cancel, applyToRemaining: false },
  });
  assert.equal(await later.run(), false);
});
