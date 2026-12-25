// The modal dialogs of the OVI window — Edit Items… and Select Item… of an enum, Chart History Length…, the configuration of an Express OVI and the Properties of a Feedback Node —:
// which one is open and what a key or a click means for it.
//
// It exists because of the review of the enum commit (#32, 2026-10-14): the routing used to live
// in `editor-window.mjs`, where nothing can be tested without a browser, and two defects got
// through with every test green. The window shell now only applies the intent this module
// returns, so a new dialog adds one row to `DIALOGS` and nothing else.
//
// Each dialog's module answers with one intent: `{ dialog }` a new state for it, `{ accept }`
// write it into the OVI and close, `{ cancel }` close it as it was, `{ explain }` say why the part
// is not done (DT-035), or `null` for a key or a part the dialog ignores. `{ dialog, accept }` changes the
// dialog and then accepts it (a double click that picks a row).

import * as CH from "../front-panel/chart-history-dialog.mjs";
import * as TSD from "../front-panel/time-stamp-dialog.mjs";
import * as EED from "../run-error-dialog/explain-error-dialog.mjs";
import * as CLD from "../block-diagram/call-library-dialog.mjs";
import * as CD from "../block-diagram/configure-condition-dialog.mjs";
import * as CS from "../block-diagram/cluster-size-dialog.mjs";
import * as ERD from "../block-diagram/error-ring-dialog.mjs";
import * as FD from "../block-diagram/feedback-node-dialog.mjs";
import * as EE from "../block-diagram/edit-events-dialog.mjs";
import * as EI from "../block-diagram/edit-items-dialog.mjs";
import * as RI from "../block-diagram/ring-items-dialog.mjs";
import * as XD from "../block-diagram/express-dialog.mjs";
import * as SI from "../block-diagram/select-item-dialog.mjs";

/**
 * The dialogs, by the field their state lives in and the side of the OVI they belong to. The
 * fields are distinct on purpose: while the items dialog shared `dialogo` with the chart one,
 * a digit typed into Chart History Length reached the items dialog's view and threw.
 */
export const DIALOGS = [
  { field: "itemsDialog", side: "diagram", mod: EI },
  { field: "editEventsDialog", side: "diagram", mod: EE },
  { field: "itemsDialog", side: "panel", mod: EI },
  { field: "graphDialog", side: "panel", mod: CH },
  { field: "timeStampDialog", side: "panel", mod: TSD },
  { field: "expressDialog", side: "diagram", mod: XD },
  { field: "callLibraryDialog", side: "diagram", mod: CLD },
  { field: "explainErrorDialog", side: "diagram", mod: EED },
  { field: "explainErrorDialog", side: "panel", mod: EED },
  { field: "errorRingDialog", side: "diagram", mod: ERD },
  { field: "conditionDialog", side: "diagram", mod: CD },
  { field: "clusterSizeDialog", side: "diagram", mod: CS },
  { field: "feedbackDialog", side: "diagram", mod: FD },
  { field: "selectItemDialog", side: "diagram", mod: SI },
  { field: "selectItemDialog", side: "panel", mod: SI },
];

/**
 * The dialog open over the window, or `null`: the module that drives it, its state, the field it
 * lives in and the side whose state holds it. `diagram` and `panel` are the two editing states,
 * or `null` for a window that does not show that side.
 */
export function openDialog(diagram, panel) {
  const stateOf = { diagram, panel };
  for (const { field, side, mod } of DIALOGS) {
    const state = stateOf[side];
    // A ring's Edit Items is the enum's dialog with a Values column of its own: the state says which module drives it.
    if (state?.[field]) return { side, field, mod: state[field].ring ? RI : mod, dialog: state[field] };
  }
  return null;
}

/** What a key means for the open dialog; `null` when no dialog is open or it ignores the key. */
export const keyIntent = (open, event) => (open ? open.mod.key(open.dialog, event) : null);

/** What a click on the part `id` means for the open dialog (`clicks`: 2 for a double click); `null` when it ignores it. */
export const clickIntent = (open, id, clicks = 1) => (open && id ? open.mod.click(open.dialog, id, clicks) : null);

/** The dialog after the wheel turned `deltaY` over its list; `null` when the open dialog has no list that scrolls. */
export const wheelIntent = (open, deltaY) => (open?.mod.wheel ? { dialog: open.mod.wheel(open.dialog, deltaY) } : null);

/** The OVI that accepting the open dialog gives, from the graph `g` it was opened on. */
export const accepted = (open, g) => open.mod.apply(g, open.dialog);
