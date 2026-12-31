// File ▸ Close (Ctrl+W) and File ▸ Close All: what LabVIEW asks and does
// (labview-captures/reports/2026-10-15-file-close.md).
//
// Close on the Front Panel takes the whole OVI out of memory, asking first only
// when it has unsaved changes; on the Block Diagram it only hides that window.
// Close All asks once for the OVI created last, with "Apply same action to the
// remaining N affected items" checked; unchecked, each OVI is asked about on its
// own (save-questions.mjs). The OVIs without changes are not asked about but
// close all the same.

import { leavingMemoryText, saveQuestionText } from "./save-questions.mjs";

/** The texts of LabVIEW's Close dialog for the VI called `name`. */
export const closeDialogText = (name) => ({ title: "Save changes before closing?", ...leavingMemoryText(name) });

/** The texts of the Close All dialog for the OVI called `name`; `affected` as `saveQuestionText` takes it. */
export const closeAllDialogText = (name, affected = []) => saveQuestionText("Save changes? (Close All)", name, affected);

/**
 * Whether an OVI's window waits for its Run before it closes (DT-146): it runs, its page said that the Run has to be asked,
 * and it has not let it close yet. A page that died asks nobody.
 */
export const waitsForRun = ({ isRunning, asks, isAllowed, isPageAlive }) => isRunning && !!asks && !isAllowed && isPageAlive;

/** Close All asks about the OVI created last first, not the one in front. */
export const closeAllOrder = (openOVIs, creationOrder) => [...openOVIs].sort((first, second) => creationOrder(second) - creationOrder(first));
