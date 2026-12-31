// Copy, cut, paste and Select All on the Front Panel (Edit menu, Ctrl+C, Ctrl+X,
// Ctrl+V and Ctrl+A), as measured in labview-captures/create-paste/ (REPORT.md §C).
// Pure functions over the panel state of front-panel.mjs.
//
// The fragment is the same plain data the diagram uses (core/model/clipboard.ts),
// so a control copied on the panel can be pasted on a diagram and the other way
// round. Pasted on the panel it is centred on the pointer with a numbered label
// and gets its diagram terminal, unwired.

import { ALTO_LINEA } from "../common/labels.mjs";
import { copyFragment } from "../../../core/model/clipboard.ts";
import { MEDIDAS_PANEL, borrarSeleccion, caja, elementFragment, objetos, selectedElementArray } from "./front-panel.mjs";
import { notOnTheirPages, settledOnPages, shownObjects } from "./tab-panel.ts";
import { REPEATED_PASTE_STEP, remember, repeatCount } from "../common/paste-memory.mjs";
import { selectsLockedElement } from "./cluster-panel.mjs";
import { clusterForPaste, fragmentOf, pastedFragment, withoutObjects } from "./cluster-element-clipboard.mjs";

const LABEL_SUFFIX = "#etiqueta";
/** The panel objects selected, without their labels. */
export const selectedObjects = (p) => p.seleccion.filter((id) => !id.endsWith(LABEL_SUFFIX) && p.g.nodos.some((n) => n.id === id && n.panel));

/** Is there something Copy, Cut and Delete can act on? The element of an array, selected alone, too (measured enabled); an element of a cluster that follows a type definition, never (measured greyed). */
export const hasSelection = (p) => !selectsLockedElement(p.g, p.seleccion) && (selectedObjects(p).length > 0 || !!selectedElementArray(p));

/** Is the selection one the Edit menu greys Cut and Delete for: an element of a linked cluster? */
export const selectionIsLocked = (p) => selectsLockedElement(p.g, p.seleccion);


/**
 * Ctrl+C on the panel: the selected objects, without wires (a wire is not part of the panel). A selected element of an
 * array is copied as the loose control it would become; `ctx` is needed for it.
 */
export function copySelection(p, ctx) {
  if (selectedElementArray(p)) return elementFragment(p, ctx, (graph, ids) => ({ ...copyFragment(graph, ids), wires: [] }));
  const ids = selectedObjects(p);
  return ids.length ? fragmentOf(p.g, ctx.cat, ids) : null;
}

/**
 * Ctrl+X on the panel: the fragment, and the panel without those objects (their terminals go with them, as Delete
 * does). A selected element leaves its array empty, its wires kept (2026-10-23-array-remove-element.md §2).
 */
export function cutSelection(p, ctx) {
  const fragment = copySelection(p, ctx);
  if (!fragment) return null;
  if (selectedElementArray(p)) return { fragment, p: borrarSeleccion(p) };
  return { fragment, p: { ...p, g: withoutObjects(p.g, selectedObjects(p)), seleccion: [] } };
}

/** Ctrl+A on the panel: every object. */
export const selectAll = (p) => ({ ...p, seleccion: shownObjects(p.g, p.valores).map((n) => n.id), accion: null, menu: null });

/** The middle of the boxes of the panel objects of a fragment, each with the label above it. */
function fragmentCentre(nodes) {
  const boxes = nodes.map((n) => caja(n));
  const room = ALTO_LINEA + MEDIDAS_PANEL.separacion;
  const [left, right] = [Math.min(...boxes.map((b) => b.x)), Math.max(...boxes.map((b) => b.x + b.ancho))];
  const [top, bottom] = [Math.min(...boxes.map((b) => b.y - room)), Math.max(...boxes.map((b) => b.y + b.alto))];
  return { x: (left + right) / 2, y: (top + bottom) / 2 };
}

/**
 * Ctrl+V on the panel: the controls and indicators of the fragment, centred on
 * `pointer`, with the labels numbered and their terminals made on the diagram,
 * unwired, a little down and to the right of where they were (where LabVIEW puts
 * them is unverified). Pasting again with no click in between shifts the copy
 * by 8 px more each time. Returns `{ p, memory }`, or `{ p }` untouched when
 * the fragment has no panel object.
 */
export function pasteAt(p, ctx, fragment, pointer, memory) {
  const nodes = fragment.nodes.filter((n) => n.panel);
  if (!nodes.length) return { p, memory };
  const count = repeatCount(memory, pointer);
  const centre = fragmentCentre(nodes);
  const [panelDx, panelDy] = [Math.round(pointer.x + count * REPEATED_PASTE_STEP - centre.x), Math.round(pointer.y + count * REPEATED_PASTE_STEP - centre.y)];
  const diagramShift = REPEATED_PASTE_STEP * (count + 1);
  const cluster = clusterForPaste(p.g, { nodes }, pointer);
  const pasted = pastedFragment(p.g, { nodes, wires: [] }, { dx: diagramShift, dy: diagramShift, panelDx, panelDy }, cluster);
  // Over the page of a Tab Control, what is pasted is on it, but for what comes on a page of its own (DT-188).
  const own = notOnTheirPages(pasted.g, pasted.ids);
  return { p: { ...p, g: settledOnPages(pasted.g, own, pointer, p.valores), seleccion: own, accion: null, edicion: null, menu: null }, memory: remember(pointer, count) };
}
