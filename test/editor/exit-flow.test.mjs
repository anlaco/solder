// File ▸ Exit (Ctrl+Q): "Abort Running VIs" first, then the save questions, and nothing is let go until every one is
// answered (labview-captures/reports/2026-12-18-window-close-labview-2.md and -3.md, DT-134 §4).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { ABORT_BUTTONS, abortRunningDialogText, confirmExit, exitDialogText } from "../../editor/electron/exit-flow.mjs";
import { SAVE_ANSWERS } from "../../editor/electron/save-questions.mjs";
import { clean, dirty, saveScenario } from "./save-scenario.mjs";

/** An Exit with the OVIs `runningNames` running and `items` in memory; `quitAnswer` is what "Abort Running VIs" answers. */
function exitScenario({ runningNames = [], items = [], replies = {}, quitAnswer = true }) {
  const questions = saveScenario(items, replies);
  const shown = [];
  const confirmAbort = async (names) => {
    shown.push(["abort", names]);
    return quitAnswer;
  };
  const ask = async (item, affected) => {
    shown.push(["save", item.name]);
    return questions.hooks.ask(item, affected);
  };
  return { run: () => confirmExit({ runningNames, items }, { ...questions.hooks, ask, confirmAbort }), shown, saved: questions.saved };
}

test("the Abort Running dialog lists the top-level running OVIs and has Quit and Cancel", () => {
  const text = abortRunningDialogText(["Loop.ovi", "Untitled 2"]);
  assert.equal(text.title, "Abort Running OVIs");
  assert.match(text.message, /Quitting aborts/);
  assert.match(text.detail, /\n\nTop-Level Running OVIs:\n {4}Loop\.ovi\n {4}Untitled 2$/);
  assert.deepEqual(ABORT_BUTTONS, ["Quit", "Cancel"]);
});

test("the Exit dialog has LabVIEW's texts", () => {
  assert.deepEqual(exitDialogText("Untitled 3"), {
    title: "Save changes? (Exit)",
    message: "Untitled 3 has unsaved changes.",
    detail: "Untitled 3 is about to leave memory. Its unsaved changes will be lost.",
    checkboxLabel: null,
  });
  // Measured (Q3): Sub.vi and Loop.vi modified, "Apply same action to the remaining 2 affected items".
  assert.equal(exitDialogText("Sub.ovi", ["Sub.ovi", "Loop.ovi"]).checkboxLabel, "Apply same action to the remaining 2 affected items");
});

test("Exit with nothing running and every OVI saved quits at once, without a question", async () => {
  const exit = exitScenario({ items: [clean("add2.ovi")] });
  assert.equal(await exit.run(), true);
  assert.deepEqual(exit.shown, []);
});

test("with OVIs running, Abort Running comes first and Cancel ends the Exit before any save question", async () => {
  const exit = exitScenario({ runningNames: ["Loop.ovi"], items: [dirty("Loop.ovi")], quitAnswer: false });
  assert.equal(await exit.run(), false);
  assert.deepEqual(exit.shown, [["abort", ["Loop.ovi"]]]);
});

test("Quit is only a step: the save questions follow, and their Cancel ends the Exit", async () => {
  const cancelled = exitScenario({ runningNames: ["Loop.ovi"], items: [dirty("Loop.ovi")], replies: { "Loop.ovi": { answer: SAVE_ANSWERS.cancel } } });
  assert.equal(await cancelled.run(), false);
  assert.deepEqual(cancelled.shown, [["abort", ["Loop.ovi"]], ["save", "Loop.ovi"]]);
  const quits = exitScenario({ runningNames: ["Loop.ovi"], items: [dirty("Loop.ovi")], replies: { "Loop.ovi": { answer: SAVE_ANSWERS.dontSave } } });
  assert.equal(await quits.run(), true);
});

test("without OVIs running there is no Abort Running question", async () => {
  const exit = exitScenario({ items: [dirty("Untitled 3"), clean("add2.ovi")], replies: { "Untitled 3": { answer: SAVE_ANSWERS.dontSave } } });
  assert.equal(await exit.run(), true);
  assert.deepEqual(exit.shown, [["save", "Untitled 3"]]);
});

test("several modified items: one question for all with the box checked; Don't Save - All quits", async () => {
  const exit = exitScenario({
    runningNames: ["Loop.ovi"],
    items: [dirty("Sub.ovi"), dirty("Loop.ovi"), dirty("P1.sdproj")],
    replies: { "Sub.ovi": { answer: SAVE_ANSWERS.dontSave, applyToRemaining: true } },
  });
  assert.equal(await exit.run(), true);
  assert.deepEqual(exit.shown, [["abort", ["Loop.ovi"]], ["save", "Sub.ovi"]]);
  assert.deepEqual(exit.saved, []);
});

test("the main process asks with the Runs the run service reports, and quits only after every answer", () => {
  const main = readFileSync(new URL("../../editor/electron/main.mjs", import.meta.url), "utf8");
  const exit = main.slice(main.indexOf("async function exitApplication()"));
  assert.match(exit, /const runningNames = runHolds\.running\(\)/, "the list comes from the run service's { running }");
  assert.match(exit, /if \(!\(await confirmExit\(exitState\(owner\), exitQuestions\(owner\)\)\)\) return;[\s\S]*?app\.quit\(\);/);
  assert.match(exit, /if \(exitAsking\) return;/, "a second Ctrl+Q while it asks does nothing");
});
