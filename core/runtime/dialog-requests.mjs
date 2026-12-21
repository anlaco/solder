// The requests of the error dialogs computed inside the module (DT-141): `io.dialog_request(record)` reads which dialog
// the node's record asks for (native/solder-library/src/error_dialogs.rs), shows the panel's last state, and asks the
// Run's caller to show it: `alErrorAutomatico` for automatic error handling (DT-043), which answers "continuar" or
// "parar", and `alDialogoError` for the Simple Error Handler, which answers when the user presses OK. The error, its
// message and the Simple Error Handler's outputs are the module's.
//
// With no caller to ask (the command line), an automatic error stops the Run with the error, and the Simple Error
// Handler does not wait, as before DT-141.

import { memoryAccess } from "./memory-access.mjs";
import { bytesToText } from "../model/string-bytes.ts";

/** The record's fields, in bytes (error_dialogs.rs). */
const RECORD = Object.freeze({ kind: 0, dialogType: 4, status: 8, code: 12, sourceCell: 16, messageCell: 20, node: 24 });

/** The dialogs, numbered as error_dialogs.rs `Dialog`. */
const DIALOG = Object.freeze({ AUTOMATIC: 1, SIMPLE_ERROR_HANDLER: 2 });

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
  const errorOf = (record) => ({ status: word(record, RECORD.status) !== 0, code: word(record, RECORD.code), source: text(record, RECORD.sourceCell) });

  const automatic = (record) => {
    const error = errorOf(record);
    const nodo = compilado.automaticos?.[word(record, RECORD.node)];
    showPanel();
    if (!options.alErrorAutomatico) throw Object.assign(new Error(`Error ${error.code} occurred at ${error.source}`), { error, nodo });
    return whenAnswered(options.alErrorAutomatico({ ...error, nodo }), (answer) => {
      if (answer === "parar") throw aborted();
      return ANSWERED;
    });
  };

  const simpleErrorHandler = (record) => {
    showPanel();
    return whenAnswered(options.alDialogoError?.({ ...errorOf(record), mensaje: text(record, RECORD.messageCell) }), () => ANSWERED);
  };

  return {
    dialog_request: (record) => (word(record, RECORD.kind) === DIALOG.AUTOMATIC ? automatic(record) : simpleErrorHandler(record)),
  };
}

/** `then(answer)` now, or when `answer` settles if it is a promise. */
const whenAnswered = (answer, then) => (answer && typeof answer.then === "function" ? answer.then(then) : then(answer));

/** The name of the import, the one a pool thread hands to the coordinator. */
export const DIALOG_FUNCTION_NAMES = ["dialog_request"];
