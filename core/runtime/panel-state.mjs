// The panel's state in the Run's memory (core/compiler/panel-state.ts, DT-143), as a host sees it: it writes the state a
// Run starts from, and reads in the outbox what the Property Nodes changed. The rows themselves run inside the module.
//
// Unverified: whether what a Run writes outlives it in LabVIEW; here the window hands the next Run what the last one
// left (DT-127 §1).

import { LIST_SLOT, PANEL_OBJECT, PANEL_STATE } from "../compiler/panel-layout.ts";
import { encodeFlatValue } from "./flat-value-codec.mjs";
import { textToBytes } from "../model/string-bytes.ts";

/** The size of an object whose window handed none: a panel with no window has no drawing to measure. */
const NO_BOUNDS = Object.freeze({ Width: 0, Height: 0 });

/**
 * The state the Run of `compilado` starts from, as `{ words, strings }` for its memory (run-start.ts): `initial` is what
 * a window hands it, `{ objects: { [nodeId]: { visible, disabled, bounds: { Width, Height }, list } }, keyFocus }`, and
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
  const lists = panelObjects.map((object) => listStart(object, initial?.objects?.[object.nodo]?.list));
  words.push(...lists.flatMap((list) => list.words));
  const labels = panelObjects.map((object) => [object.address + PANEL_OBJECT.label, textToBytes(object.label)]);
  return { words, strings: [...labels, ...lists.flatMap((list) => list.strings)] };
}

/** What a list (DT-186) starts with: each property as the window shows it (`shown`, by name), or else as the OVI saves it. */
function listStart({ slots = [] }, shown = {}) {
  return {
    words: slots.map(({ address }) => [address + LIST_SLOT.changed, 0]),
    strings: slots.map(({ property, type, cell, value }) => [cell, encodeFlatValue(type, shown[property] ?? value)]),
  };
}
