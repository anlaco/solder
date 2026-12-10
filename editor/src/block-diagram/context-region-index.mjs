// The Context Region index (DT-131 §6): a panel docked at the right edge of the Block Diagram's canvas that lists the
// regions of the OVI as a tree. A click on a row selects the region and scrolls the canvas to it. Solder's own, behind
// Experimental (common/solder-extensions.mjs), and it lives in the window, not in the file: whether it is open and which
// branches are collapsed are `state`, never saved. Pure: the window draws the HTML and applies the scroll.

import { regionTree } from "../../../core/model/context-region.mjs";
import { esc, px } from "../common/free-labels.mjs";
import { mostrarMarco } from "./diagram-editing.mjs";
import { esApilada, esCase } from "./diagram-view.mjs";
import { originCentring } from "./context-region-editing.mjs";

/** The width the panel opens with, and the least and most a splitter drag gives it, in px. */
export const DEFAULT_WIDTH = 220;
const MINIMUM_WIDTH = 120;
const MAXIMUM_WIDTH = 600;
/** How far each level of the tree is indented, in px. */
const INDENT_STEP = 14;
const COLLAPSED_MARK = "▸";
const EXPANDED_MARK = "▾";
/** What the title of a region without a name is shown as. */
const UNNAMED = "(unnamed)";

export const initialState = () => ({ open: false, collapsed: new Set(), width: DEFAULT_WIDTH });
/** The panel dragged to `width` by its splitter, kept between its least and most. */
export const resized = (state, width) => ({ ...state, width: Math.round(Math.min(MAXIMUM_WIDTH, Math.max(MINIMUM_WIDTH, width))) });
export const toggleOpen = (state) => ({ ...state, open: !state.open });
export const toggleBranch = (state, id) => {
  const collapsed = new Set(state.collapsed);
  if (!collapsed.delete(id)) collapsed.add(id);
  return { ...state, collapsed };
};

/** The rows the tree shows, in order, with the branches that are collapsed left out: `{ id, label, depth, hasChildren, collapsed }`. */
export function visibleRows(g, state) {
  const rows = [];
  const walk = (nodes, depth) => {
    for (const { id, label, children } of nodes) {
      const collapsed = state.collapsed.has(id);
      rows.push({ id, label: label || UNNAMED, depth, hasChildren: children.length > 0, collapsed });
      if (!collapsed) walk(children, depth + 1);
    }
  };
  walk(regionTree(g), 0);
  return rows;
}

function rowHtml(row, selected) {
  const mark = row.hasChildren ? `<span class="alternar-indice" data-region-index-toggle="${esc(row.id)}">${row.collapsed ? COLLAPSED_MARK : EXPANDED_MARK}</span>` : `<span class="alternar-indice"></span>`;
  return `<div class="fila-indice${selected ? " seleccionada" : ""}" data-region-index-row="${esc(row.id)}" style="padding-left:${px(4 + row.depth * INDENT_STEP)}">${mark}<span class="texto-indice">${esc(row.label)}</span></div>`;
}

/**
 * The panel, a tile of the canvas area at the right of the canvas (window-view.mjs puts it in the row): `state.width` wide,
 * with a splitter on its left edge. `selection`: the ids selected on the diagram.
 */
export function indexHtml(g, state, selection) {
  const rows = visibleRows(g, state);
  const body = rows.length ? rows.map((row) => rowHtml(row, selection.includes(row.id))).join("") : `<div class="vacio-indice">There are no Context Regions in this diagram.</div>`;
  const header = `<div class="cabecera-indice"><span>Context Regions</span><span class="etiqueta-experimental">Experimental</span><span class="cerrar-indice" data-region-index-close>×</span></div>`;
  return `<div class="indice-regiones" style="width:${px(state.width)}"><div class="divisor-indice" data-region-index-splitter></div>${header}<div class="cuerpo-indice">${body}</div></div>`;
}

/** The origin that shows `rect`: centred, or, when it does not fit in `visible`, with its top left corner at the corner so that its title shows. */
export function revealOrigin(rect, visible) {
  if (rect.ancho > visible.ancho || rect.alto > visible.alto) return { x: Math.round(rect.x), y: Math.round(rect.y) };
  return originCentring(rect, visible);
}

/** Makes visible the frame of every Case or Stacked Sequence that holds `region`, from the inside out, as a click on its tab would. */
function withFramesShown(d, regionId) {
  let shown = d;
  for (let node = shown.g.nodos.find((n) => n.id === regionId); node?.dentro; ) {
    const parent = shown.g.nodos.find((n) => n.id === node.dentro);
    if (parent && node.marco !== undefined && (esCase(parent) || esApilada(parent))) shown = mostrarMarco(shown, parent.id, node.marco);
    node = parent;
  }
  return shown;
}

/**
 * A click on a row: the region is selected, the frames that hide it are shown, and the canvas origin that brings it into
 * view is given. `visible` is what the canvas shows. Returns `{ d, origin }`, or the same `d` without
 * an origin when the region is no longer there.
 */
export function reveal(d, regionId, visible) {
  const region = d.g.nodos.find((n) => n.id === regionId);
  if (!region) return { d };
  const shown = withFramesShown(d, regionId);
  const rect = { x: region.x, y: region.y, ancho: region.tam.ancho, alto: region.tam.alto };
  return { d: { ...shown, seleccion: [regionId], menu: null }, origin: revealOrigin(rect, visible) };
}
