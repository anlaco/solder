// How a Context Region (DT-131) is drawn on the Block Diagram: a frame with a very light tint and a thin border, a title bar
// with its name and, when the size is not free, a badge with the size mode. Solder's own look, deliberately unlike the
// structures' frames. Like a structure it takes the mouse only on its title bar and its border bands, so a click inside
// is a click on the background. Pure: the diagram view decides the layer and the selection.

import { FORMULA_NODE } from "../../../core/model/formula/formula-node.ts";
import { CONTEXT_REGION, REGION_TITLE_HEIGHT, SIZE_MODE, isContextRegion, sizeModeOf } from "../../../core/model/context-region.ts";
import { esc, px } from "../common/free-labels.mjs";

export { isContextRegion };

export { REGION_TITLE_HEIGHT as TITLE_BAR_HEIGHT };
/** The thickness of the border bands that take the mouse, in px. */
const BORDER_BAND = 4;
/** The side of a stretch handle, as a structure's (MEDIDAS_ESTRUCTURA.asa). */
const HANDLE_SIDE = 6;
const HANDLE_SIDES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/** The right-click menu of a region (its rows are generated, see context-region-editing.mjs). */
export const MENU_ROOT = "context.context-region";

/** Does a block of the palette place a frame by dragging a rectangle? Structures and the Context Region do. */
export const isPlacedByRectangle = (cat, block) => block === CONTEXT_REGION || block === FORMULA_NODE || !!cat.bloque(block).estructura;

/** The inside of a region, its title too: what is dropped there is of the region, and what only covers it has its shadow. */
export const insideOfRegion = ({ x, y, tam }) => ({ x: x + 1, y: y + 1, ancho: tam.ancho - 2, alto: tam.alto - 2 });

/** The text of a mode's badge, or none for the free mode that needs no badge. */
function badgeText(region) {
  const { mode } = sizeModeOf(region);
  return mode === SIZE_MODE.FREE ? "" : mode;
}

/** How many regions hold `node` through `region`: the order inner regions are drawn after the outer ones. */
export function regionDepth(g, node) {
  let depth = 0;
  for (let parent = node.region; parent; parent = g.nodos.find((other) => other.id === parent)?.region) depth++;
  return depth;
}

/** The title and, when the region is being renamed, the typed text with its caret or its selection. */
function titleHtml(region, typing) {
  const text = typing ? typing.texto : (region.label?.text ?? "");
  const shown = esc(text) || (typing ? "&nbsp;" : "");
  if (!typing) return shown;
  return typing.todo ? `<span class="texto-elegido">${shown}</span>` : `${shown}<span class="caret"></span>`;
}

const handleHtml = (side, region, hidden) => {
  const { ancho, alto } = region.tam;
  const x = side.includes("w") ? 0 : side.includes("e") ? ancho - HANDLE_SIDE : ancho / 2 - HANDLE_SIDE / 2;
  const y = side.includes("n") ? 0 : side.includes("s") ? alto - HANDLE_SIDE : alto / 2 - HANDLE_SIDE / 2;
  return `<div class="asa asa-estructura${hidden ? " oculta" : ""}" data-nodo="${esc(region.id)}" data-asa="${side}" style="left:${px(x)};top:${px(y)}"></div>`;
};

/** A fixed region has no handles at all: they would invite a stretch that is refused. */
const canBeStretched = (region) => sizeModeOf(region).mode !== SIZE_MODE.FIXED;

/**
 * The region as HTML. `selected`: it is selected; `handlesShown`: selected or hovered; `typing`: the editing state when
 * its name is being typed.
 */
export function regionHtml(region, { selected, handlesShown, typing }) {
  const { ancho, alto } = region.tam;
  const band = (name, x, y, width, height) => `<div class="banda-region ${name}" style="left:${px(x)};top:${px(y)};width:${px(width)};height:${px(height)}"></div>`;
  const badge = badgeText(region);
  const title = `<div class="banda-region titulo-region" style="left:0;top:0;width:${px(ancho)};height:${px(REGION_TITLE_HEIGHT)}"><span class="texto-region">${titleHtml(region, typing)}</span>${badge ? `<span class="insignia-region">${esc(badge)}</span>` : ""}</div>`;
  const bands = band("b-s", 0, alto - BORDER_BAND, ancho, BORDER_BAND) + band("b-w", 0, REGION_TITLE_HEIGHT, BORDER_BAND, alto - REGION_TITLE_HEIGHT) + band("b-e", ancho - BORDER_BAND, REGION_TITLE_HEIGHT, BORDER_BAND, alto - REGION_TITLE_HEIGHT);
  // Hidden handles are still drawn, to catch the mouse: dragging one stretches a region that is not selected (as a structure's).
  const handles = canBeStretched(region) ? HANDLE_SIDES.map((side) => handleHtml(side, region, !handlesShown)).join("") : "";
  return `<div class="nodo region-contexto${selected ? " seleccionado" : ""}" data-nodo="${esc(region.id)}" style="left:${px(region.x)};top:${px(region.y)};width:${px(ancho)};height:${px(alto)}"><div class="fondo-region"></div>${title}${bands}${handles}</div>`;
}
