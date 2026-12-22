// The panel's state in the Run's memory (core/compiler/panel-state.ts, DT-143), as a host sees it: it writes the state a
// Run starts from, and reads in the outbox what the Property Nodes changed. The rows themselves run inside the module.
//
// Unverified: whether what a Run writes outlives it in LabVIEW; here the window hands the next Run what the last one
// left (DT-127 §1).

import { PANEL_OBJECT, PANEL_STATE, reportedProperty } from "../compiler/panel-state.ts";
import { textToBytes } from "../model/string-bytes.ts";

/** The size of an object whose window handed none: a panel with no window has no drawing to measure. */
const NO_BOUNDS = Object.freeze({ Width: 0, Height: 0 });

/**
 * The state the Run of `compilado` starts from, as `{ words, strings }` for its memory (run-start.ts): `initial` is what
 * a window hands it, `{ objects: { [nodeId]: { visible, disabled, bounds: { Width, Height } } }, keyFocus }`, and
 * `panelOpen` whether a window shows the panel. What `initial` does not say starts as LabVIEW's objects do (measured,
 * labview-captures/reports/2026-10-30-panel-property-node-behavior.md): visible, enabled, with its label. The memory is
 * kept from one Run to the next, so every field is given; Disabled is in each object's record (run-start.ts).
 */
export function panelStateStart({ panelState, panelObjects }, initial, panelOpen) {
  if (!panelState) return { words: [], strings: [] };
  const words = panelObjects.flatMap((object) => {
    const { visible = true, bounds = NO_BOUNDS } = initial?.objects?.[object.nodo] ?? {};
    const fields = { changed: 0, visible: visible ? 1 : 0, left: object.position.Left, top: object.position.Top, width: bounds.Width, height: bounds.Height };
    return Object.entries(fields).map(([field, value]) => [object.address + PANEL_OBJECT[field], value]);
  });
  const focused = panelObjects.find((object) => object.nodo === initial?.keyFocus);
  words.push([panelState + PANEL_STATE.keyFocus, focused?.address ?? 0], [panelState + PANEL_STATE.panelOpen, panelOpen ? 1 : 0]);
  return { words, strings: panelObjects.map((object) => [object.address + PANEL_OBJECT.label, textToBytes(object.label)]) };
}

/** The next property of `object` in the outbox `reader` (panel-outbox-reader.mjs): `{ nodo, property, value }`. */
export function readPropertyChange(reader, object) {
  const { name, type } = reportedProperty(reader.value("i32"));
  const value = reader.value(type);
  return { nodo: object.nodo, property: name, value: name === "Position" ? { Left: value[0], Top: value[1] } : value };
}
