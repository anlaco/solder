// The requests of the error dialogs computed inside the module (DT-141): `io.dialog_request(record)` reads which dialog
// the node's record asks for (native/solder-library/src/error_dialogs.rs), shows the panel's last state, and asks the
// Run's caller to show it: `alErrorAutomatico` for automatic error handling (DT-043), which answers "continuar" or
// "parar", and `alDialogoError` for the Simple and the General Error Handler, which answers when the user presses a button: Stop
// ends the Run too. The error, its message and the handler's outputs are the module's.
//
// With no caller to ask (the command line), an automatic error stops the Run with the error, and the Simple Error
// Handler does not wait, as before DT-141.

import { memoryAccess } from "./memory-access.mjs";
import { bytesToText } from "../model/string-bytes.ts";
import { askAboutError } from "./user-questions.ts";

/** The record's fields, in bytes (error_dialogs.rs). */
const RECORD = Object.freeze({ kind: 0, dialogType: 4, status: 8, code: 12, sourceCell: 16, messageCell: 20, node: 24 });

/** Automatic error handling's dialog, numbered as error_dialogs.rs `Dialog`; the other is an error handler's. */
const DIALOG = Object.freeze({ AUTOMATIC: 1 });

/** What the import answers its clump with once the dialog is closed. */
const ANSWERED = 0;

/**
 * The dialog requests of a Run over `memory`: `dialog_request(record)` → ANSWERED, or a promise of it while the dialog
 * is open. `compilado` is the compiled OVI, `options` the Run's (`alErrorAutomatico`, `alDialogoError`),
 * `showPanel()` walks the panel before a dialog, and `aborted()` makes the error that ends the Run on Stop.
 */
export function createDialogRequests({ compilado, memory, options, showPanel, aborted }) {
  const access = memoryAccess(memory);
  const word = (record, field) => access.view().getInt32(record + field, true);
  const text = (record, field) => bytesToText(access.handleBytes(record + field));
  return {
    dialog_request: (record) => {
      const node = compilado.automaticos?.[word(record, RECORD.node)];
      showPanel();
      const goesOn = askAboutError(
        { automatic: word(record, RECORD.kind) === DIALOG.AUTOMATIC, dialogType: word(record, RECORD.dialogType), status: word(record, RECORD.status) !== 0, code: word(record, RECORD.code), source: text(record, RECORD.sourceCell), message: text(record, RECORD.messageCell), nodo: node },
        options,
      );
      return typeof goesOn === "boolean" ? ended(goesOn, aborted) : goesOn.then((button) => ended(button, aborted));
    },
  };
}

/** What the import answers when the dialog is closed; Stop ends the Run. */
function ended(goesOn, aborted) {
  if (!goesOn) throw aborted();
  return ANSWERED;
}

/** The name of the import, the one a pool thread hands to the coordinator. */
export const DIALOG_FUNCTION_NAMES = ["dialog_request"];
