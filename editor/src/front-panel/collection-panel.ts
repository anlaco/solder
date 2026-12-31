// The Map and Set controls and indicators on the Front Panel (DT-179): their box, the places they show and the bar that goes through them.
// LabVIEW lets nobody type into one, so there is nothing to edit but which elements are seen, how many, and of what type they are.
//
// Measured in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-31-collections-panel.md §1, §2 and §5). Two settings of the
// presentation in `config`, as an array's (array-grid.mjs): `visibles`, how many are shown, a number for a row of them or [rows, 1] for a
// column (LabVIEW never shows a grid); and `indice`, the first one shown.
//
// Pure functions over the node: no DOM.

import { currentValue } from "../../../core/model/control-values.ts";
import { esEnum, esNumerico, isMap } from "../../../core/model/types.ts";
import type { DataType } from "../../../core/model/types.ts";
import type { DiagramNode, Value } from "../../../core/model/graph-shapes.ts";
import { handlesHtml } from "../common/free-labels.mjs";
import { typeOf } from "../common/collection-typing.ts";
import type { CollectionPlace } from "../common/collection-typing.ts";
import { valueText } from "../common/value-text.ts";

export interface Box { x: number; y: number; width: number; height: number }
interface PanelBox { x: number; y: number; ancho: number; alto: number }
interface Point { x: number; y: number }
interface Shown { rows: number; columns: number }
type ShownValues = Readonly<Record<string, Value>> | undefined;
interface TextContext { separador?: string; pathRules?: unknown; medir?: (text: string) => number }

// ——— Sizes ———

const FRAME = { side: 7, elementsTop: 26, bottom: 7 };
/** The box of "Size: N", inside the frame. */
export const COUNT_BOX = { side: 3, top: 3, height: 18 };
const BAR_THICKNESS = 16;
/** A string's place; what a number and a Boolean take is narrower. Any other type's was not measured: it takes a string's. */
const WIDE_PLACE = 100;
const NARROW_PLACE = { control: 54, indicator: 50 };
const PLACE_HEIGHT = { control: 26, indicator: 22 };
/** Between a key and its value, where the arrow is. */
export const ARROW_GAP = 10;
const PLACE_BEVEL = 4;

const roleOf = (node: DiagramNode): "control" | "indicator" => (node.tipo.endsWith("-control") ? "control" : "indicator");
const isNarrow = (type: DataType) => type === "boolean" || (esNumerico(type) && !esEnum(type));

interface PlaceOfItem { place: CollectionPlace; type: DataType; x: number; width: number }

/** The places of one element, from its left: a set's, or a map's key and value. */
function placesOfItem(node: DiagramNode): PlaceOfItem[] {
  const type = typeOf(node);
  const widthOf = (held: DataType) => (isNarrow(held) ? NARROW_PLACE[roleOf(node)] : WIDE_PLACE);
  if (!isMap(type)) return [{ place: "element", type: type.set, x: 0, width: widthOf(type.set) }];
  const keyWidth = widthOf(type.map.key);
  return [
    { place: "key", type: type.map.key, x: 0, width: keyWidth },
    { place: "value", type: type.map.value, x: keyWidth + ARROW_GAP, width: widthOf(type.map.value) },
  ];
}

/** The width and the height of one element. */
function itemSize(node: DiagramNode): { width: number; height: number } {
  const last = placesOfItem(node).at(-1)!;
  return { width: last.x + last.width, height: PLACE_HEIGHT[roleOf(node)] };
}

const atLeastOne = (count: unknown): number => Math.max(1, Math.trunc(Number(count) || 1));

/** How many elements are shown: `rows` of them one under another, or `columns` side by side, never both. */
export function shownOf(node: DiagramNode): Shown {
  const { visibles } = (node.config ?? {}) as { visibles?: number | [number, number] };
  return Array.isArray(visibles) ? { rows: atLeastOne(visibles[0]), columns: 1 } : { rows: 1, columns: atLeastOne(visibles) };
}

const isColumn = (shown: Shown) => shown.rows > 1;
const countShown = ({ rows, columns }: Shown) => rows * columns;

/** The box of the elements inside the object. */
function elementsBox(node: DiagramNode, shown = shownOf(node)): Box {
  const { width, height } = itemSize(node);
  return { x: FRAME.side, y: FRAME.elementsTop, width: width * shown.columns, height: height * shown.rows };
}

/** The size of the object: its elements, the bar under them or, when they are one under another, at their right, and the frame. */
export function collectionSize(node: DiagramNode, shown = shownOf(node)): { ancho: number; alto: number } {
  const elements = elementsBox(node, shown);
  return {
    ancho: elements.width + 2 * FRAME.side + (isColumn(shown) ? BAR_THICKNESS : 0),
    alto: FRAME.elementsTop + elements.height + FRAME.bottom + (isColumn(shown) ? 0 : BAR_THICKNESS),
  };
}

// ——— What is shown ———

/** The elements of the object now: what a Run left in it, or its own value. A set's are its elements, and a map's its pairs. */
function itemsOf(node: DiagramNode, values: ShownValues): Value[] {
  const held = values?.[node.id] ?? currentValue(node);
  return Array.isArray(held) ? held : [];
}

/** The first element shown. The bar goes until all the places are past the last one, and no further (measured). */
function firstShownOf(node: DiagramNode, count: number): number {
  return Math.min(Math.max(0, Number(node.config?.indice) || 0), count);
}

/** Where the bar is and what it can do: `length` of its track, its thumb's place and size in it, and which arrows move. */
interface BarState { box: Box; isVertical: boolean; track: number; thumb: { at: number; length: number } | null; canGoBack: boolean; canGoOn: boolean }

/** The shortest thumb of a bar (measured on one of three elements, where a proportional one would be shorter). */
const SHORTEST_THUMB = 16;

function barOf(node: DiagramNode, count: number): BarState {
  const shown = shownOf(node);
  const elements = elementsBox(node, shown);
  const isVertical = isColumn(shown);
  const box = isVertical
    ? { x: elements.x + elements.width, y: elements.y, width: BAR_THICKNESS, height: elements.height }
    : { x: elements.x, y: elements.y + elements.height, width: elements.width, height: BAR_THICKNESS };
  const track = Math.max(0, (isVertical ? box.height : box.width) - 2 * BAR_THICKNESS);
  const first = firstShownOf(node, count);
  const overflows = count > countShown(shown);
  const length = Math.max(SHORTEST_THUMB, Math.round((track * countShown(shown)) / (count + countShown(shown))));
  const thumb = overflows && track > length ? { at: Math.round(((track - length) * first) / count), length } : null;
  return { box, isVertical, track, thumb, canGoBack: first > 0, canGoOn: overflows && first < count };
}

/** One place as it is drawn: its box inside the elements', its text, and whether an element is there. */
export interface DrawnPlace { place: CollectionPlace; box: Box; text: string; isDefined: boolean; isCut: boolean; isText: boolean }

/** The space a text has not, of its place: the bevel at both sides and the margin before it. */
const TEXT_MARGIN = 2 * PLACE_BEVEL + 3;

/** The value in `place` of the element `item`. */
const valueIn = (item: Value, place: CollectionPlace): Value => (place === "element" ? item : (item as Value[] | undefined)?.[place === "key" ? 0 : 1]);

function drawnPlaces(node: DiagramNode, items: Value[], ctx: TextContext): DrawnPlace[] {
  const shown = shownOf(node);
  const first = firstShownOf(node, items.length);
  const { width, height } = itemSize(node);
  const places = placesOfItem(node);
  return Array.from({ length: countShown(shown) }, (_, position) => {
    const [row, column] = isColumn(shown) ? [position, 0] : [0, position];
    const isDefined = first + position < items.length;
    return places.map(({ place, type, x, width: placeWidth }): DrawnPlace => {
      const text = valueText(type, isDefined ? valueIn(items[first + position], place) : undefined, ctx);
      const box = { x: column * width + x, y: row * height, width: placeWidth, height };
      return { place, box, text, isDefined, isCut: (ctx.medir?.(text) ?? 0) > placeWidth - TEXT_MARGIN, isText: type === "string" };
    });
  }).flat();
}

/** All that is drawn of the object `node`, with the values `values` of a Run. */
export function drawnCollection(node: DiagramNode, values: ShownValues, ctx: TextContext) {
  const items = itemsOf(node, values);
  return { count: items.length, elements: elementsBox(node), places: drawnPlaces(node, items, ctx), bar: barOf(node, items.length) };
}

/** The place of the object `node` at `point` of the panel, or undefined. */
export function placeAt(node: DiagramNode, corner: Point, point: Point): CollectionPlace | undefined {
  const elements = elementsBox(node);
  const [x, y] = [point.x - corner.x - elements.x, point.y - corner.y - elements.y];
  if (x < 0 || y < 0 || x >= elements.width || y >= elements.height) return undefined;
  const inItem = x % itemSize(node).width;
  return placesOfItem(node).find((place) => inItem >= place.x && inItem < place.x + place.width)?.place;
}

// ——— The bar ———

/** The `indice` that an arrow of the bar gives: one element back or on (measured). */
export function steppedFirst(node: DiagramNode, values: ShownValues, step: number): number {
  const count = itemsOf(node, values).length;
  const bar = barOf(node, count);
  const first = firstShownOf(node, count);
  return (step < 0 ? bar.canGoBack : bar.canGoOn) ? first + Math.sign(step) : first;
}

/** The `indice` that a press on the track of the bar gives: the thumb goes to the press, its middle there; one on the thumb itself moves nothing. What LabVIEW does is not measured. */
export function pressedFirst(node: DiagramNode, values: ShownValues, corner: Point, point: Point): number {
  const count = itemsOf(node, values).length;
  const { box, isVertical, track, thumb } = barOf(node, count);
  if (!thumb) return firstShownOf(node, count);
  const along = (isVertical ? point.y - corner.y - box.y : point.x - corner.x - box.x) - BAR_THICKNESS;
  if (along >= thumb.at && along < thumb.at + thumb.length) return firstShownOf(node, count);
  const share = (along - thumb.length / 2) / (track - thumb.length);
  return Math.round(Math.min(1, Math.max(0, share)) * count);
}

// ——— Showing more elements ———

const BOTH_AXES = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

/** The sides a selected object has handles on, round its elements: both ways while it shows one, and then only the way it grew (measured). */
function handleSides(shown: Shown): string[] {
  if (isColumn(shown)) return ["n", "s"];
  return shown.columns > 1 ? ["w", "e"] : BOTH_AXES;
}

export function collectionHandles(node: DiagramNode): string {
  const { x, y, width, height } = elementsBox(node);
  const handles = handlesHtml(node, { ancho: width, alto: height }, { shown: true, attribute: "data-asa-control", sides: handleSides(shownOf(node)) });
  return `<span class="sd-collection-handles" style="position:absolute;left:${x}px;top:${y}px">${handles}</span>`;
}

/**
 * The object after its handle on `side` is dragged by (dx, dy) from `box`, where it was with what `node` shows: as many more elements as fit
 * in the drag, side by side or, when none does, one under another. The opposite edge stays where it is.
 */
export function stretchedCollection(node: DiagramNode, box: PanelBox, side: string, dx: number, dy: number): DiagramNode {
  const before = shownOf(node);
  const { width, height } = itemSize(node);
  const outwards = { x: side.includes("e") ? dx : side.includes("w") ? -dx : 0, y: side.includes("s") ? dy : side.includes("n") ? -dy : 0 };
  const columns = isColumn(before) ? 1 : Math.max(1, before.columns + Math.round(outwards.x / width));
  const rows = columns > 1 ? 1 : Math.max(1, before.rows + Math.round(outwards.y / height));
  const size = collectionSize(node, { rows, columns });
  const x = side.includes("w") ? box.x + box.ancho - size.ancho : box.x;
  const y = side.includes("n") ? box.y + box.alto - size.alto : box.y;
  const { visibles: _before, ...config } = (node.config ?? {}) as Record<string, unknown>;
  const visibles = rows > 1 ? [rows, 1] : columns > 1 ? columns : undefined;
  return { ...node, panel: { ...node.panel, x, y }, config: { ...config, ...(visibles !== undefined && { visibles }) } } as DiagramNode;
}
