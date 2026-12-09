// The window's side of a Run's panel properties (DT-072 §6, DT-127 §1): the Run owns them and hands the window each
// change, which is applied here ("set"); the window answers only the rows that depend on its drawing (Bounds).

import * as PP from "../front-panel/panel-properties.mjs";

/**
 * Answers one request of the worker that runs. "draw" is answered as soon as the window has the values sent before
 * it, which arrive first because messages keep their order: LabVIEW's Value write waits for its UI thread, ≈ 277 µs
 * with the panel open (DT-063 §6), not for a frame of the display, which took 16.7 ms a write here
 * (DT-072 §6, amended 2026-12-09). The frame painter draws them at the display's pace, as it draws any indicator.
 *
 * `panel` gives the graph and the run state and takes their changes: { graph(), runState(), setGraph(g), setRunState(s) }.
 */
export function answerPanelRequest({ kind, request }, panel, answer) {
  if (kind === "draw") return answer(null);
  const runState = panel.runState() ?? PP.emptyRunState();
  if (kind === "get") return answer(PP.readProperty(panel.graph(), runState, request.nodo, request.property));
  const written = PP.writeProperty(panel.graph(), runState, request.nodo, request.property, request.value);
  if (written.graph !== panel.graph()) panel.setGraph(written.graph);
  panel.setRunState(written.runState);
  answer(written.answer);
}
