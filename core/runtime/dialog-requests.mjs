// The dialogs to the user computed inside the module (DT-141, DT-176): `io.dialog_request(record)` reads which dialog
// the node's record asks for (native/solder-library/src/dialog_record.rs), shows the panel's last state, and asks the
// Run's caller to show it: `onButtonDialog` for a message with buttons, whose answer goes to the record; `alErrorAutomatico` for automatic error handling (DT-043), which answers "continuar" or
// "parar", and `alDialogoError` for the Simple and the General Error Handler, which answers when the user presses a button: Stop
// ends the Run too. The error, its message and the handler's outputs are the module's.
//
// With no caller to ask (the command line), an automatic error stops the Run with the error, and the Simple Error
// Handler does not wait, as before DT-141; a dialog of buttons answers as if closed.

import { memoryAccess } from "./memory-access.mjs";
import { bytesToText } from "../model/string-bytes.ts";
import { DIALOG_CLOSED, askAboutError, askWithButtons } from "./user-questions.ts";

/** The record's fields, in bytes (dialog_record.rs); a dialog of buttons has in `dialogType` how many. */
const RECORD = Object.freeze({ kind: 0, dialogType: 4, status: 8, code: 12, sourceCell: 16, messageCell: 20, node: 24, buttonPressed: 28, buttonCells: 32 });
const CELL_BYTES = 4;

/** Automatic error handling's dialog and one of buttons, numbered as dialog_record.rs `Dialog`; the other is an error handler's. */
const DIALOG = Object.freeze({ AUTOMATIC: 1, BUTTONS: 3 });

/** What the import answers its clump with once the dialog is closed. */
const ANSWERED = 0;

/**
 * The dialog requests of a Run over `memory`: `dialog_request(record)` → ANSWERED, or a promise of it while the dialog
 * is open. `compilado` is the compiled OVI, `options` the Run's (`alErrorAutomatico`, `alDialogoError`,
 * `onButtonDialog`),
 * `questions` are the ones that wait (open-questions.ts), `showPanel()` walks the panel before a dialog, and `aborted()` makes the error that ends the Run on Stop.
 */
export function createDialogRequests({ compilado, memory, options, showPanel, aborted, questions }) {
  const access = memoryAccess(memory);
  const word = (record, field) => access.view().getInt32(record + field, true);
  const text = (record, field) => bytesToText(access.handleBytes(record + field));
  const askForButton = (record) => {
    const buttons = Array.from({ length: word(record, RECORD.dialogType) }, (_, place) => text(record, RECORD.buttonCells + place * CELL_BYTES));
    const answered = (button) => {
      access.view().setInt32(record + RECORD.buttonPressed, button, true);
      return ANSWERED;
    };
    const button = questions.ask(record, (takenBack) => askWithButtons({ message: text(record, RECORD.messageCell), buttons }, options, takenBack), DIALOG_CLOSED);
    return typeof button === "number" ? answered(button) : button.then(answered);
  };
  return {
    dialog_request: (record) => {
      showPanel();
      if (word(record, RECORD.kind) === DIALOG.BUTTONS) return askForButton(record);
      const node = compilado.automaticos?.[word(record, RECORD.node)];
      const question = { automatic: word(record, RECORD.kind) === DIALOG.AUTOMATIC, dialogType: word(record, RECORD.dialogType), status: word(record, RECORD.status) !== 0, code: word(record, RECORD.code), source: text(record, RECORD.sourceCell), message: text(record, RECORD.messageCell), nodo: node };
      // One taken back stops nothing but who asked it.
      const goesOn = questions.ask(record, (takenBack) => askAboutError(question, options, takenBack), true);
      return typeof goesOn === "boolean" ? ended(goesOn, aborted) : goesOn.then((button) => ended(button, aborted));
    },
    /** Abort OVI stopped who asked the question of `record`, of a dialog or of a file function (DT-189). */
    dialog_cancel: (record) => questions.takeBack(record),
  };
}

/** What the import answers when the dialog is closed; Stop ends the Run. */
function ended(goesOn, aborted) {
  if (!goesOn) throw aborted();
  return ANSWERED;
}

/** The name of the import that waits, which a pool thread hands to the coordinator, and of the one that takes a question back. */
export const DIALOG_FUNCTION_NAMES = ["dialog_request"];
export const TAKE_BACK_FUNCTION = "dialog_cancel";
