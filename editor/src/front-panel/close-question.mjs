// The operator closes the window of an OVI that runs, and the window waits for the OVI's answer (DT-146): a case of an Event
// Structure may handle Panel Close? and discard it, and while another event locks the panel the window waits too. Measured
// in LabVIEW (labview-captures/reports/2026-12-22-event-structure-panel-close.md). Used by the editor's window and by the
// screen of a built application.
//
// An OVI that never answers keeps its window, as in LabVIEW; once the Run is over nothing is asked.

import { PANEL_CLOSE_QUESTION } from "../../../core/model/event-structure.ts";

/** The question as the panel's inbox takes it (core/runtime/panel-inbox-writer.mjs). */
export const CLOSE_OPERATION = Object.freeze({ event: PANEL_CLOSE_QUESTION, scope: "this-ovi" });

/**
 * The closing of one window: `lock` is its panel-lock.mjs, behind which the question waits its turn; `ask()` sends it to the
 * Run and says whether a case handles it, which locks the panel; `close()` closes the window.
 */
export function createCloseQuestion({ lock, ask, close }) {
  let isWaiting = false;
  return {
    /** The operator asked the window to close. */
    asked: () => lock.act(() => {
      isWaiting = true;
      return ask();
    }),
    /** The Run says that the window may close: only after it was asked, since a window that came later hears it too. */
    allowed() {
      if (!isWaiting) return;
      isWaiting = false;
      close();
    },
    /** The Run is over: what it was asked is forgotten (measured: the window stays). */
    end: () => void (isWaiting = false),
  };
}
