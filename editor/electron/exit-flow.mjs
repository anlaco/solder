// File ▸ Exit (Ctrl+Q): what LabVIEW asks and does, in this order
// (labview-captures/reports/2026-12-18-window-close-labview-2.md and -3.md, DT-134 §4):
//
// 1. With OVIs running, "Abort Running VIs" lists the top-level ones, with Quit / Cancel. Cancel ends the Exit and the
//    Runs go on. Quit is only a step: nothing is aborted yet.
// 2. With unsaved changes, "Save changes? (Exit)" for every item that has them (save-questions.mjs: one dialog that can
//    answer for the rest, or one per item). A Cancel at any of them ends the Exit, every Run still alive.
// 3. Only then the application quits, which aborts every Run; there is no new blank OVI afterwards.
//
// Unverified (never pressed in LabVIEW): whether Save writes at once or after the last answer, so a later Cancel may
// leave an item saved here; whether the Runs go on behind the save questions (here they do, nothing stops them).
//
// Pure: the dialogs and the disk are given by the main process, so the flow is tested without Electron.

import { askAboutEach, saveQuestionText } from "./save-questions.mjs";

/** The buttons of "Abort Running VIs" in LabVIEW's order; Quit is the default. */
export const ABORT_BUTTONS = ["Quit", "Cancel"];

/**
 * The texts of "Abort Running VIs" (DT-071: OVIs) for the top-level OVIs called `runningNames`. The title and the
 * name of the list are LabVIEW's; the sentences are written anew (CLAUDE.md rule 3).
 */
export const abortRunningDialogText = (runningNames) => ({
  title: "Abort Running OVIs",
  message: "Quitting aborts every OVI that is running.",
  detail: "An OVI aborted in the middle of its work may leave instruments, files and other outside resources as it "
    + `had them at that moment.\n\nTop-Level Running OVIs:\n${runningNames.map((name) => `    ${name}`).join("\n")}`,
});

/** The texts of "Save changes? (Exit)" for the item called `name`; `affected` as `saveQuestionText` takes it. */
export const exitDialogText = (name, affected = []) => saveQuestionText("Save changes? (Exit)", name, affected);

/**
 * Whether the application may quit. `runningNames` are the top-level OVIs that run; `confirmAbort(runningNames)` asks
 * "Abort Running VIs" and says whether Quit was chosen. `items` are what leaves memory, in the order they are asked
 * about; `isDirty`, `nameOf`, `ask` and `save` as `askAboutEach` takes them.
 */
export async function confirmExit({ runningNames, items }, { confirmAbort, ...questions }) {
  if (runningNames.length > 0 && !(await confirmAbort(runningNames))) return false;
  return askAboutEach(items, questions);
}
