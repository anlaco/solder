// The panel's state in the Run's memory (core/compiler/panel-state.ts, DT-143), as a host sees it: it writes the state a
// Run starts from, and reads in the outbox what the Property Nodes changed. The rows themselves run inside the module.
//
// Unverified: whether what a Run writes outlives it in LabVIEW; here the window hands the next Run what the last one
// left (DT-127 §1).

import { PANEL_OBJECT, PANEL_STATE, reportedProperty } from "../compiler/panel-state.ts";
import { PANEL_RECORD } from "../compiler/panel-memory.ts";

/** The size of an object whose window handed none: a panel with no window has no drawing to measure. */
const NO_BOUNDS = Object.freeze({ Width: 0, Height: 0 });

/**
 * Writes the state the Run of `compilado` starts from: `initial` is what a window hands it, `{ objects: { [nodeId]:
 * { visible, disabled, bounds: { Width, Height } } }, keyFocus }`, and `panelOpen` whether a window shows the panel.
 * What `initial` does not say starts as LabVIEW's objects do (measured, labview-captures/reports/
 * 2026-10-30-panel-property-node-behavior.md): visible, enabled, with its label. The memory is kept from one Run to the
 * next, so every field is written. `writeString(cell, text)` writes a string.
 */
export function startPanelState({ compilado, access, writeString, initial, panelOpen }) {
  const { panelState, panelObjects } = compilado;
  if (!panelState) return;
  for (const object of panelObjects) {
    const { visible = true, disabled = 0, bounds = NO_BOUNDS } = initial?.objects?.[object.nodo] ?? {};
    const store = (field, value) => access.store32(object.address + field, value);
    store(PANEL_OBJECT.changed, 0);
    store(PANEL_OBJECT.visible, visible ? 1 : 0);
    store(PANEL_OBJECT.left, object.position.Left);
    store(PANEL_OBJECT.top, object.position.Top);
    store(PANEL_OBJECT.width, bounds.Width);
    store(PANEL_OBJECT.height, bounds.Height);
    writeString(object.address + PANEL_OBJECT.label, object.label);
    access.store32(object.record + PANEL_RECORD.disabled, disabled);
  }
  const focused = panelObjects.find((object) => object.nodo === initial?.keyFocus);
  access.store32(panelState + PANEL_STATE.keyFocus, focused?.address ?? 0);
  access.store32(panelState + PANEL_STATE.panelOpen, panelOpen ? 1 : 0);
}

/** The next property of `object` in the outbox `reader` (panel-outbox-reader.mjs): `{ nodo, property, value }`. */
export function readPropertyChange(reader, object) {
  const { name, type } = reportedProperty(reader.value("i32"));
  const value = reader.value(type);
  return { nodo: object.nodo, property: name, value: name === "Position" ? { Left: value[0], Top: value[1] } : value };
}
