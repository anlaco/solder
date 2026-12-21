// The window's side of a Run's panel properties (DT-072 §6, DT-127 §1): the Run owns them (DT-143) and hands the window
// each change, which is applied here. The window answers the Run nothing: what depends on its drawing (Bounds) goes with
// the state the Run starts from (panel-properties.mjs `runStartState`).

import * as PP from "../front-panel/panel-properties.mjs";

/**
 * Applies one property a Property Node changed, `{ nodo, property, value }`, to `panel`, which gives the graph and the
 * run state and takes their changes: { graph(), runState(), setGraph(g), setRunState(s) }.
 */
export function applyPanelChange({ nodo, property, value }, panel) {
  const written = PP.writeProperty(panel.graph(), panel.runState() ?? PP.emptyRunState(), nodo, property, value);
  if (written.graph !== panel.graph()) panel.setGraph(written.graph);
  panel.setRunState(written.runState);
}
