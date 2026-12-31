// The save questions of every operation that takes several OVIs out of memory at once: File ▸ Close All, Close Project
// and File ▸ Exit. LabVIEW asks about the first item with unsaved changes in a dialog that can answer for the rest:
// a box "Apply same action to the remaining N affected items", checked by default, the buttons "Save - All" /
// "Don't Save - All" while it is checked, and the list of the affected items. Unchecked, every item is asked about on
// its own, the later dialogs without the box or the list. A Cancel at any of them cancels the whole operation.
// Measured: labview-captures/reports/2026-10-15-file-close.md §6 (Close All), 2026-11-18-project-explorer-s3.md
// (Close Project), 2026-12-18-window-close-labview-3.md Q3 (Exit).
//
// Pure: the dialog and the disk are given by the main process, so the flow is tested without Electron.

/** The answers of the dialogs. */
export const SAVE_ANSWERS = { save: "save", dontSave: "dont-save", cancel: "cancel" };

/** The buttons in LabVIEW's order, Save the default, with the answer each gives. */
export const SAVE_BUTTONS = ["Save", "Don't Save", "Cancel"];
/** The buttons while the "Apply same action" box is checked. */
export const SAVE_ALL_BUTTONS = ["Save - All", "Don't Save - All", "Cancel"];
export const SAVE_BUTTON_ANSWERS = [SAVE_ANSWERS.save, SAVE_ANSWERS.dontSave, SAVE_ANSWERS.cancel];

/** What every one of these dialogs says of the item called `name`. */
export const leavingMemoryText = (name) => ({
  message: `${name} has unsaved changes.`,
  detail: `${name} is about to leave memory. Its unsaved changes will be lost.`,
});

/**
 * The texts of the dialog for the item called `name`, titled `title`. `affected` names every item with unsaved
 * changes when this is the first of several, and is empty otherwise: only then are there the box and the list. N
 * counts every affected item, the one asked about included (measured: two items read "the remaining 2", three
 * "the remaining 3"). The list is written under the detail, since a system message box has no collapsible list.
 */
export function saveQuestionText(title, name, affected = []) {
  const { message, detail } = leavingMemoryText(name);
  if (affected.length < 2) return { title, message, detail, checkboxLabel: null };
  return {
    title,
    message,
    detail: `${detail}\n\nAffected items:\n${affected.map((item) => `    ${item}`).join("\n")}`,
    checkboxLabel: `Apply same action to the remaining ${affected.length} affected items`,
  };
}

/** The options of Electron's `dialog.showMessageBox` for the texts of `saveQuestionText`. */
export function saveQuestionBox({ title, message, detail, checkboxLabel }) {
  const buttons = checkboxLabel ? SAVE_ALL_BUTTONS : SAVE_BUTTONS;
  return {
    type: "question", title, message, detail, buttons, defaultId: 0, cancelId: buttons.length - 1,
    ...(checkboxLabel && { checkboxLabel, checkboxChecked: true }),
  };
}

/** What `showMessageBox` gave back for `saveQuestionBox(text)`, as `askAboutEach`'s `ask` returns it. */
export const saveQuestionReply = (text, { response, checkboxChecked }) => ({
  answer: SAVE_BUTTON_ANSWERS[response] ?? SAVE_ANSWERS.cancel,
  applyToRemaining: !!text.checkboxLabel && !!checkboxChecked,
});

/**
 * Asks about each of `items` with unsaved changes, in that order. `ask(item, affected)` gives `{ answer,
 * applyToRemaining }`, `answer` one of `SAVE_ANSWERS`, `affected` as `saveQuestionText` takes it (the names of every
 * affected item for the first of several, empty otherwise; `nameOf(item)` names one). `save(item)` saves it and says
 * whether it was: a cancelled Save As cancels the whole operation. Returns whether every item may leave memory.
 */
export async function askAboutEach(items, { isDirty, nameOf, ask, save }) {
  const affected = items.filter(isDirty);
  let answerForTheRest = null;
  for (const [position, item] of affected.entries()) {
    let answer = answerForTheRest;
    if (!answer) {
      const reply = await ask(item, position === 0 ? affected.map(nameOf) : []);
      if (reply.answer === SAVE_ANSWERS.cancel) return false;
      answer = reply.answer;
      if (reply.applyToRemaining) answerForTheRest = answer;
    }
    if (answer === SAVE_ANSWERS.save && !(await save(item))) return false;
  }
  return true;
}
