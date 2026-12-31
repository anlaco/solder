// Editing a Context Region (DT-131) on the Block Diagram: placing it with a rectangle, deciding what belongs to it after a
// drop, stretching it, its size menu and renaming it. Pure functions over the diagram state of diagram-editing.mjs, which
// calls them from the few places where a gesture ends. The model (membership, fitting, sizes) is core/model/context-region.ts;
// what is here is only what the editor adds: the boxes as drawn, the warnings and the undo of a refused gesture.

import { cambiarNodo, meter } from "../../../core/model/graph.ts";
import { overlaps, withRoomFor } from "../../../core/model/make-room.ts";
import {
  REGION_MINIMUM, SIZE_MODE, fitRegions, fitToSize, isContextRegion, joinRegions, membersOf, sameScope, setRegionLabel, setSizeMode, sizeModeOf, stretchedRect,
} from "../../../core/model/context-region.ts";
import { wrapInRegion } from "../../../core/model/region-from-selection.ts";
import { caja, cajaEtiqueta, esBorde, grosorBorde, insideOfStructure, isHeldByStructure } from "./diagram-view.mjs";
import { labelShown } from "../front-panel/graph-state.mjs";
import { CONTEXT_REGION_PALETTE_ID } from "../common/solder-extensions.mjs";
import { MENU_ROOT, TITLE_BAR_HEIGHT } from "./context-region-view.mjs";

export { MENU_ROOT };

const nodeOf = (g, id) => g.nodos.find((node) => node.id === id);

/** The box of a node as the diagram draws it, which is what a region is fitted around. */
const boxOfNode = (ctx) => (node, graph) => caja(node, ctx, undefined, graph);

// ——— Placing ———

/**
 * The rectangle two corners make, no smaller than `minimum`: a smaller one grows about its centre, so a click leaves a
 * `minimum` square centred on it (as a structure placed with one click, structures/minimo-while.png). Whole pixels.
 */
export function rectangleFromCorners(first, second, minimum) {
  let [x, y] = [Math.min(first.x, second.x), Math.min(first.y, second.y)];
  let [ancho, alto] = [Math.abs(second.x - first.x), Math.abs(second.y - first.y)];
  if (ancho < minimum) [x, ancho] = [x + ancho / 2 - minimum / 2, minimum];
  if (alto < minimum) [y, alto] = [y + alto / 2 - minimum / 2, minimum];
  return { x: Math.round(x), y: Math.round(y), ancho: Math.round(ancho), alto: Math.round(alto) };
}

const holdsBox = (rect, box) => box.x >= rect.x && box.y >= rect.y && box.x + box.ancho <= rect.x + rect.ancho && box.y + box.alto <= rect.y + rect.alto;

/** Is the object `node` one a region can hold? Not the objects of a structure's border, nor a free label of the panel. */
const canBeMember = (node) => !esBorde(node) && !node.panel;

/**
 * The objects of the new region's scope that its rectangle fully encloses: they become its members, however they belonged
 * before, as what a structure surrounds enters it. What is inside a structure belongs to the structure's scope instead.
 */
export function enclosedIds(g, ctx, regionId) {
  const region = nodeOf(g, regionId);
  const rect = { x: region.x, y: region.y, ancho: region.tam.ancho, alto: region.tam.alto };
  const box = boxOfNode(ctx);
  return g.nodos
    .filter((node) => node.id !== regionId && node.dentro === region.dentro && node.marco === region.marco && canBeMember(node) && holdsBox(rect, box(node, g)))
    .map((node) => node.id);
}

/** `g` with the objects `ids` made members of the region `regionId`. */
const withMembers = (g, ids, regionId) => ids.reduce((graph, id) => cambiarNodo(graph, id, (node) => ({ ...node, region: regionId })), g);

/**
 * The region `regionId`, just created and put in its scope, takes what it encloses and takes its own place among the regions
 * (inside another, if its centre is in one); then every region is fitted. Returns `{ g }` (or `{ g, refused }`, never in
 * practice: a new region is free).
 */
export function claimEnclosed(g, ctx, regionId) {
  return joinRegions(withMembers(g, enclosedIds(g, ctx, regionId), regionId), [regionId], boxOfNode(ctx)).g;
}

// ——— A new structure ———

/** The space between the border of a structure that grew and what it grew for: about what was measured, 82,69 to 426,300 round nodes from 100 to 400 (DT-164). */
const STRUCTURE_PADDING = 6;

/**
 * `g` with what the rectangle of the new structure `id` touches in it, and the structure as large as it takes to hold it whole (measured, DT-164). A Context Region goes in only if it is all in the rectangle: one that is touched gives what was
 * touched of it, and stays (Solder's own: LabVIEW has no regions).
 */
export function takeTouched(g, ctx, id) {
  const box = boxOfNode(ctx);
  const structure = nodeOf(g, id);
  const rect = box(structure, g);
  const isTouched = (node) => (isContextRegion(node) ? holdsBox(rect, box(node, g)) : overlaps(rect, box(node, g)) && !holdsBox(box(node, g), rect));
  const touched = g.nodos.filter((node) => node.id !== id && node.dentro === structure.dentro && node.marco === structure.marco && node.x !== undefined && !isHeldByStructure(node) && isTouched(node));
  if (!touched.length) return g;
  const taken = meter(g, ctx.cat, touched.map((node) => node.id), id);
  const { boxWithLabelOf } = drawnBoxes(ctx);
  const outside = touched.map((node) => boxWithLabelOf(node, g)).filter((one) => !holdsBox(rect, one));
  if (!outside.length) return taken;
  const room = STRUCTURE_PADDING + grosorBorde(structure);
  const left = Math.min(rect.x, ...outside.map((one) => one.x - room));
  const top = Math.min(rect.y, ...outside.map((one) => one.y - room));
  const right = Math.max(rect.x + rect.ancho, ...outside.map((one) => one.x + one.ancho + room));
  const bottom = Math.max(rect.y + rect.alto, ...outside.map((one) => one.y + one.alto + room));
  return cambiarNodo(taken, id, (node) => ({ ...node, x: Math.round(left), y: Math.round(top), tam: { ancho: Math.round(right - left), alto: Math.round(bottom - top) } }));
}

/** The new structure `id` in the region its centre is in, and what is under it and not in it moved out of its way (measured, DT-164). */
export function settleNewStructure(g, ctx, id) {
  const { boxOf, boxWithLabelOf, isHeld, insideOf } = drawnBoxes(ctx);
  const joined = joinRegions(g, [id], boxOf);
  const settled = joined.refused ? g : joined.g;
  const { dentro, marco } = nodeOf(settled, id);
  return withRoomFor(settled, id, boxOf, { boxWithLabelOf, within: dentro && insideOf(nodeOf(settled, dentro), marco), isHeld });
}

// ——— After a drop ———

/** The warning for a drop that does not fit a fixed region. */
const refusalText = (g, regionId) => `The Context Region "${nodeOf(g, regionId)?.label?.text ?? ""}" has a fixed size and cannot hold it.`;

/**
 * Of the objects just dropped, placed or pasted, those whose region is decided on their own: not what moved along with a
 * structure, nor the members of a region that moved with it (they keep it).
 */
function regionRoots(g, ids) {
  const chosen = new Set(ids);
  const carried = (id) => {
    for (let node = nodeOf(g, id); node; node = nodeOf(g, node.dentro)) if (node.id !== id && chosen.has(node.id)) return true;
    for (let parent = nodeOf(g, id)?.region; parent; parent = nodeOf(g, parent)?.region) if (chosen.has(parent)) return true;
    return false;
  };
  return ids.filter((id) => nodeOf(g, id) && !esBorde(nodeOf(g, id)) && !carried(id));
}

/**
 * The state `d`, whose graph has just had `ids` dropped, placed or pasted in their scope, with their regions decided and
 * every region fitted. A fixed region that cannot hold them refuses: the graph `before` the gesture stays (so it is no step of
 * undo) and `d.aviso` says why, at `at`. With `pointer` the region is the one under it (dropRule). Without `before` the objects stay where they are, outside any new region.
 */
export function settleInRegions(d, ctx, ids, before, at, pointer) {
  const joined = joinRegions(d.g, regionRoots(d.g, ids), boxOfNode(ctx), pointer);
  if (!joined.refused) return { ...d, g: joined.g };
  const restored = before ?? d.g;
  const still = (id) => !!nodeOf(restored, id);
  return { ...d, g: restored, seleccion: d.seleccion.filter(still), accion: null, edicion: null, aviso: { texto: refusalText(d.g, joined.refused), x: at.x, y: at.y } };
}

/**
 * Where the pointer is, when it decides what the objects `ids`, just let go, belong to; undefined when their own centres do. LabVIEW goes by the pointer (measured with one object, DT-164). Several that were not all of one
 * place go by their centres: one pointer would bring together what was apart (not measured).
 */
export function decidingPointer(g, ids, pointer) {
  const roots = regionRoots(g, ids).map((id) => nodeOf(g, id));
  const [first] = roots;
  return roots.every((node) => sameScope(node, first) && node.region === first.region) ? pointer : undefined;
}

// ——— From a selection ———

/** What the core needs of the drawing to put a frame round objects and make room for it. */
export const drawnBoxes = (ctx) => ({
  boxOf: boxOfNode(ctx),
  boxWithLabelOf: (node, graph) => {
    const [box, label] = [caja(node, ctx, undefined, graph), cajaEtiqueta(node, ctx, undefined, graph)];
    if (!label || !labelShown(node)) return box;
    const [x, y] = [Math.min(box.x, label.x), Math.min(box.y, label.y)];
    return { x, y, ancho: Math.max(box.x + box.ancho, label.x + label.ancho) - x, alto: Math.max(box.y + box.alto, label.y + label.alto) - y };
  },
  isHeld: isHeldByStructure,
  insideOf: insideOfStructure,
});

/** Create Context Region (DT-164 §2): the selection wrapped, and the region selected with its name ready to be typed. `{ d }`, or `{ refused }` with the reason; the same state with nothing to wrap. */
export function wrapSelection(d, ctx) {
  const selected = d.seleccion.map((id) => id.split("#")[0]);
  const wrapped = wrapInRegion(d.g, ctx.cat, selected, drawnBoxes(ctx));
  if (wrapped.nothing) return { d };
  if (wrapped.refused) return { refused: wrapped.refused };
  return { d: editRegionLabel({ ...d, g: wrapped.g, seleccion: [wrapped.id] }, wrapped.id) };
}

// ——— Stretching ———

/** The rectangle the handle `side` asks for when dragged by (dx, dy) from `rect`, the far sides staying. */
function wantedRect(rect, side, dx, dy) {
  let { x, y, ancho, alto } = rect;
  if (side.includes("e")) ancho += dx;
  if (side.includes("w")) [x, ancho] = [x + dx, ancho - dx];
  if (side.includes("s")) alto += dy;
  if (side.includes("n")) [y, alto] = [y + dy, alto - dy];
  return { x, y, ancho, alto };
}

/** `wanted` no smaller than a region may be; when that stops a near side (west, north) the far side stays where it was. */
function clampedToMinimum(wanted, region, side) {
  const rect = { ...wanted };
  if (rect.ancho < REGION_MINIMUM) [rect.x, rect.ancho] = [side.includes("w") ? region.x + region.tam.ancho - REGION_MINIMUM : rect.x, REGION_MINIMUM];
  if (rect.alto < REGION_MINIMUM) [rect.y, rect.alto] = [side.includes("n") ? region.y + region.tam.alto - REGION_MINIMUM : rect.y, REGION_MINIMUM];
  return rect;
}

/** The smallest rectangle around the boxes of the members of `region`, or none. */
function membersExtent(g, ctx, region) {
  const box = boxOfNode(ctx);
  const boxes = membersOf(g, region.id).map((id) => box(nodeOf(g, id), g));
  if (!boxes.length) return undefined;
  const [left, top] = [Math.min(...boxes.map((b) => b.x)), Math.min(...boxes.map((b) => b.y))];
  return { x: left, y: top, ancho: Math.max(...boxes.map((b) => b.x + b.ancho)) - left, alto: Math.max(...boxes.map((b) => b.y + b.alto)) - top };
}

/**
 * The graph of a stretch of a region by `accion.lado`, from the graph it had when the stretch began (`accion.g0`), the pointer
 * being at `point`: never smaller than the minimum and its members allow, and unchanged for a fixed region.
 */
export function stretchedRegion(accion, point, ctx) {
  const region = nodeOf(accion.g0, accion.nodo);
  const [dx, dy] = [Math.round(point.x - accion.x0), Math.round(point.y - accion.y0)];
  const wanted = wantedRect({ x: region.x, y: region.y, ancho: region.tam.ancho, alto: region.tam.alto }, accion.lado, dx, dy);
  const rect = stretchedRect(region, clampedToMinimum(wanted, region, accion.lado), membersExtent(accion.g0, ctx, region));
  if (!rect) return accion.g0;
  return cambiarNodo(accion.g0, region.id, (node) => ({ ...node, x: rect.x, y: rect.y, tam: { ancho: rect.ancho, alto: rect.alto } }));
}

/**
 * A stretch ends: a region that grew beyond its parent makes the parent grow, and a parent that cannot (fixed)
 * refuses the stretch, which is undone. Anything else is left as it is.
 */
export function finishStretch(d, ctx, point) {
  const fitted = fitRegions(d.g, boxOfNode(ctx));
  if (!fitted.refused) return { ...d, g: fitted.g, accion: null };
  return { ...d, g: d.accion.g0, accion: null, aviso: { texto: refusalText(d.g, fitted.refused), x: point.x, y: point.y } };
}

// ——— The right-click menu ———

const SIZE_ROW = `${MENU_ROOT}.size`;
const FIT_ROW = `${MENU_ROOT}.fit-to-visible-area`;
const RENAME_ROW = `${MENU_ROOT}.rename`;
const CONVERT_ROW = `${MENU_ROOT}.convert-to-subovi`;
const EXPERIMENTAL_ROW = `${MENU_ROOT}.experimental`;
/** The size rows, in the order the menu shows them, and the mode each one sets (DT-131 §5). */
const SIZE_ROWS = [["free", "Free", SIZE_MODE.FREE], ["fixed", "Fixed", SIZE_MODE.FIXED]];

export const isRegionMenu = (d) => d.menu?.raiz === MENU_ROOT;

/** Is what makes something new of Solder's own offered? Only with the Experimental switch on (DT-131 §1). */
const offersNew = (inv) => !!inv?.entrada(CONTEXT_REGION_PALETTE_ID);

/** The rows of a region's menu: they are Solder's own, so the first one says so (greyed) and they are not in LabVIEW's inventory. */
export function menuVariants(d, inv) {
  if (!isRegionMenu(d)) return {};
  const row = (id, etiqueta, extra = {}) => ({ id, etiqueta, estado: "built", ...extra });
  return {
    desactivados: new Set([EXPERIMENTAL_ROW]),
    submenus: new Map([
      [MENU_ROOT, [row(EXPERIMENTAL_ROW, "Experimental: Solder's own, not LabVIEW's"), row(SIZE_ROW, "Size", { separado: true }), row(FIT_ROW, "Fit to Visible Area"), row(RENAME_ROW, "Rename..."), ...(offersNew(inv) ? [row(CONVERT_ROW, "Convert to SubOVI", { separado: true })] : [])]],
      [SIZE_ROW, SIZE_ROWS.map(([name, etiqueta]) => row(`${SIZE_ROW}.${name}`, etiqueta))],
    ]),
  };
}

/** The size row of the open menu that is ticked: the region's current mode. */
export function menuMarks(region) {
  const current = sizeModeOf(region).mode;
  const [name] = SIZE_ROWS.find(([, , mode]) => mode === current) ?? [];
  return new Set(name ? [`${SIZE_ROW}.${name}`] : []);
}

const refusalAt = (d, region, text) => ({ ...d, menu: null, aviso: { texto: text, x: region.x, y: region.y + TITLE_BAR_HEIGHT } });

/** Sets a size mode: free always; fixed keeps the size the region has, which holds its members. */
function chooseSize(d, mode) {
  return { ...d, g: setSizeMode(d.g, d.menu.nodo, { mode }), menu: null, aviso: null };
}

/**
 * Fit to Visible Area: the region takes, once, the size of what the canvas shows now (`ctx.visibleCanvas`, with the index
 * open if it is), keeping its corner and its mode. Refused, with a warning, when its members would not fit in it.
 */
function fitToVisibleArea(d, ctx) {
  const region = nodeOf(d.g, d.menu.nodo);
  if (!ctx.visibleCanvas) return { ...d, menu: null };
  const fitted = fitToSize(d.g, region.id, ctx.visibleCanvas, boxOfNode(ctx));
  if (fitted.refused) return refusalAt(d, region, `The Context Region "${region.label?.text ?? ""}" holds more than fits in the visible area.`);
  return { ...d, g: fitted.g, menu: null, aviso: null };
}

/** The result of picking the row `id` of a region's menu, or nothing when it is not one of its rows. */
export function menuCommand(d, id, ctx) {
  if (!isRegionMenu(d)) return undefined;
  if (id === RENAME_ROW) return editRegionLabel(d, d.menu.nodo);
  if (id === FIT_ROW) return fitToVisibleArea(d, ctx);
  const [, , mode] = SIZE_ROWS.find(([name]) => id === `${SIZE_ROW}.${name}`) ?? [];
  return mode ? chooseSize(d, mode) : { ...d, menu: null };
}

// ——— The name ———

/** A double click on the title bar, or Rename...: the name is typed into with all of it selected (as a free label's text). */
export function editRegionLabel(d, id) {
  const region = nodeOf(d.g, id);
  if (!isContextRegion(region)) return d;
  return { ...d, menu: null, accion: null, seleccion: [], edicion: { nodo: id, etiqueta: true, libre: true, region: true, texto: region.label?.text ?? "", todo: true } };
}

/** What confirming the typing leaves: the text on one line; nothing typed keeps the name it had. */
export function commitRegionLabel(d, typing) {
  const text = typing.texto.replace(/\s*\n\s*/g, " ").trim();
  return { ...d, g: text ? setRegionLabel(d.g, typing.nodo, text) : d.g, edicion: null };
}

// ——— Scrolling, for the index (stage 2) ———

/** The origin that shows `rect` at the centre of a canvas whose visible area is `visible`: what an index click scrolls to. */
export const originCentring = (rect, visible) => ({ x: Math.round(rect.x + rect.ancho / 2 - visible.ancho / 2), y: Math.round(rect.y + rect.alto / 2 - visible.alto / 2) });
