// The Listbox, the Multicolumn Listbox and the Table on the Front Panel (DT-186): where their cells, headers and bars are, what
// each cell shows, and what its operator selects. Measured in LabVIEW 2026 Q3 for Linux:
// labview-captures/reports/2026-12-31-panel-lists.md.
//
// A cell is `{ row, column }`: the items from 0, the header row -1 and the row headers' column -1, as LabVIEW counts them.
// Pure functions over the node: no DOM.

import { currentValue } from "../../../core/model/control-values.ts";
import type { DiagramNode, Value } from "../../../core/model/graph-shapes.ts";
import { NO_ROW, isListPanelObject, listClassOf, listProperties, listPropertyValue } from "../../../core/model/list-controls.ts";
import type { ListState } from "../../../core/model/list-controls.ts";
import { disabledRows, firstTreeCell, insertedAfterRow, rowsOfTags, tagsOfRows, topItemAt, toggledRow, treeMargin, treeRows, typedInRow, unselectableRows } from "./tree-panel.ts";
import type { TreeMargin } from "./tree-panel.ts";

export { isListPanelObject } from "../../../core/model/list-controls.ts";

export interface Cell { row: number; column: number }
export interface Box { x: number; y: number; width: number; height: number }
export interface PanelBox { x: number; y: number; ancho: number; alto: number }
type ShownValues = Readonly<Record<string, Value>> | undefined;

// ——— Sizes ———

const FRAME = 4;
export const BAR_THICKNESS = 16;
const LISTBOX_SIZE = { ancho: 175, alto: 151 };
const TABLE_SIZE = { ancho: 250, alto: 150 };
/** A Listbox's rows have no lines and a strip under them; the others' rows and columns end in a line. */
const LISTBOX_ROW = 17;
const LISTBOX_BOTTOM_STRIP = 2;
const TABLE_ROW = 19;
export const LINE = 1;
const COLUMN_WIDTH = 50;
/** A Tree's rows have no line until Horizontal Lines draws it, and its first column is the widest (2026-12-31-tree-look.md §1). */
const TREE_ROW = 17;
const TREE_COLUMN_WIDTHS = { first: 69, others: 34 };
/** The second line that parts a Table's headers from its cells, and the space before it. */
const HEADER_GAP = 2;
const SMALLEST_COLUMN = 5;

const isListbox = (node: DiagramNode) => listClassOf(node.tipo) === "ListBox";
export const isTree = (node: DiagramNode) => listClassOf(node.tipo) === "TreeControl";
const isTable = (node: DiagramNode) => listClassOf(node.tipo) === "Table";

/** The size a new one has. */
export const listSize = (tipo: string) => (listClassOf(tipo) === "ListBox" ? LISTBOX_SIZE : TABLE_SIZE);

const stateOf = (node: DiagramNode): ListState => (node.config?.list ?? {}) as ListState;

/** The value of the property `name` that the list `node` shows. */
function shown<T>(node: DiagramNode, name: string): T {
  const property = listProperties(listClassOf(node.tipo)!).find((candidate) => candidate.name === name)!;
  return listPropertyValue(property, stateOf(node)) as T;
}

const HEADERS_VISIBLE = { ListBox: "Visible Items:Column Header Visible", MulticolumnListbox: "Visible Items:Column Headers Visible", Table: "Visible Items:Column Headers Visible", TreeControl: "Visible Items:Column Headers Visible" };

/** Which parts of the list show. A Listbox has neither row headers, nor a horizontal bar, nor lines between columns. */
export function visibleParts(node: DiagramNode) {
  const listbox = isListbox(node);
  const isShown = (part: string) => shown<boolean>(node, `Visible Items:${part} Visible`);
  return {
    columnHeaders: shown<boolean>(node, HEADERS_VISIBLE[listClassOf(node.tipo)!]),
    rowHeaders: !listbox && isShown("Row Headers"),
    verticalBar: isShown("Vertical Scrollbar"),
    horizontalBar: !listbox && isShown("Horizontal Scrollbar"),
    horizontalLines: isShown("Horizontal Lines"),
    verticalLines: !listbox && isShown("Vertical Lines"),
  };
}

// ——— What it holds ———

/** The texts of the list by rows: a Listbox's items are rows of one, a Table's its value. */
export function rowsOf(node: DiagramNode, values?: ShownValues): string[][] {
  if (isTable(node)) return ((values?.[node.id] ?? currentValue(node) ?? []) as string[][]);
  if (isTree(node)) return treeRows(node).map(({ item }) => [item.text, ...item.cells]);
  const items = shown<(string | string[])[]>(node, "Item Names");
  return items.map((item) => (Array.isArray(item) ? item : [item]));
}

const columnHeadersOf = (node: DiagramNode): string[] => (isListbox(node) ? [shown<string>(node, "Column Header String")] : shown<string[]>(node, "Column Header Strings[]"));
const rowHeadersOf = (node: DiagramNode): string[] => (isListbox(node) ? [] : shown<string[]>(node, "Row Header Strings[]"));

/** The text of a cell, a header's too: empty where there is none. */
export function cellText(node: DiagramNode, { row, column }: Cell, values?: ShownValues): string {
  if (row === NO_ROW) return column === NO_ROW ? "" : columnHeadersOf(node)[column] ?? "";
  if (column === NO_ROW) return rowHeadersOf(node)[row] ?? "";
  return rowsOf(node, values)[row]?.[column] ?? "";
}

/** The rows selected, in the order of the value; none of a Table, whose selection is its operator's (not built). */
export function selectedRows(node: DiagramNode, values?: ShownValues): number[] {
  if (isTable(node)) return [];
  if (isTree(node)) return rowsOfTags(node, values?.[node.id] ?? currentValue(node));
  const held = values?.[node.id] ?? currentValue(node) ?? (hasArrayValue(node) ? [] : 0);
  return (Array.isArray(held) ? held : [held]).map(Number);
}

/** The value that says that `rows` are selected: their numbers, or a Tree's tags. */
export function valueOfRows(node: DiagramNode, rows: number[]): Value {
  if (isTree(node)) return tagsOfRows(node, rows, hasArrayValue(node));
  return hasArrayValue(node) ? rows : rows[0] ?? NO_ROW;
}

/** A Tree with the item in `row` open if it was closed, or closed. */
export const withRowToggled = (node: DiagramNode, row: number): DiagramNode => withListState(node, toggledRow(node, row));

/** Whether the value is every row selected and not only one. */
export const hasArrayValue = (node: DiagramNode): boolean => typeof node.config?.type === "object";
export const selectionModeOf = (node: DiagramNode): number => shown<number>(node, "Selection Mode");
export const disabledItemsOf = (node: DiagramNode): number[] => (isTable(node) ? [] : isTree(node) ? disabledRows(node) : shown<number[]>(node, "Disabled Items"));
/** The rows its operator cannot select. */
export const unselectableRowsOf = (node: DiagramNode): number[] => (isTree(node) ? unselectableRows(node) : disabledItemsOf(node));

/** The first row and column shown. */
export function firstCell(node: DiagramNode): Cell {
  if (isTree(node)) return firstTreeCell(node);
  if (isListbox(node)) return { row: shown<number>(node, "Top Row"), column: 0 };
  const [row, column] = shown<[number, number]>(node, isTable(node) ? "Index Values" : "Top Left Visible Cell");
  return { row, column };
}

// ——— Where everything is ———

/** Where the cells of a list are inside its box: the lengths are pixels. */
export interface ListGeometry {
  content: Box;
  rowHeight: number;
  /** The headers', 0 when they do not show. */
  headerHeight: number;
  rowHeaderWidth: number;
  first: Cell;
  /** How many rows and columns show, the ones cut by the edge too. */
  rows: number;
  columns: number;
}

const widthsOf = (node: DiagramNode) => (stateOf(node)["column-widths"] ?? []) as (number | null)[];
/** The width of a column, its line apart. The row headers' is the column -1. */
export const columnWidth = (node: DiagramNode, column: number): number => widthsOf(node)[column + 1] ?? defaultColumnWidth(node, column);

function defaultColumnWidth(node: DiagramNode, column: number): number {
  if (!isTree(node) || column === NO_ROW) return COLUMN_WIDTH;
  return column === 0 ? TREE_COLUMN_WIDTHS.first : TREE_COLUMN_WIDTHS.others;
}

/** How tall a row and the header are, and the line that each ends in. */
function rowMetrics(node: DiagramNode): { row: number; rowLine: number; header: number; headerLine: number } {
  if (isListbox(node)) return { row: LISTBOX_ROW, rowLine: 0, header: TABLE_ROW, headerLine: 0 };
  if (!isTree(node)) return { row: TABLE_ROW, rowLine: LINE, header: TABLE_ROW, headerLine: LINE };
  return visibleParts(node).horizontalLines ? { row: TABLE_ROW, rowLine: LINE, header: TREE_ROW, headerLine: LINE } : { row: TREE_ROW, rowLine: 0, header: TREE_ROW, headerLine: LINE };
}

export function geometryOf(node: DiagramNode, box: PanelBox): ListGeometry {
  const parts = visibleParts(node);
  const listbox = isListbox(node);
  const content = {
    x: FRAME, y: FRAME,
    width: Math.max(1, box.ancho - 2 * FRAME - (parts.verticalBar ? BAR_THICKNESS : 0)),
    height: Math.max(1, box.alto - 2 * FRAME - (listbox ? LISTBOX_BOTTOM_STRIP : parts.horizontalBar ? BAR_THICKNESS : 0)),
  };
  const { row: rowHeight, header } = rowMetrics(node);
  const gap = isTable(node) ? HEADER_GAP : 0;
  const headerHeight = parts.columnHeaders ? header + gap : 0;
  const rowHeaderWidth = parts.rowHeaders ? columnWidth(node, NO_ROW) + LINE + gap : 0;
  const first = firstCell(node);
  const rows = Math.max(1, Math.ceil((content.height - headerHeight) / rowHeight));
  return { content, rowHeight, headerHeight, rowHeaderWidth, first, rows, columns: listbox ? 1 : columnsShown(node, first.column, content.width - rowHeaderWidth) };
}

function columnsShown(node: DiagramNode, first: number, width: number): number {
  let count = 0;
  for (let taken = 0; taken < width; count++) taken += columnWidth(node, first + count) + LINE;
  return Math.max(1, count);
}

/** The height or the width that shows `count` rows or columns, for the property that says how many. */
function sizeShowing(node: DiagramNode, box: PanelBox, { rows, columns }: { rows?: number; columns?: number }): { w?: number; h?: number } {
  if (isTree(node)) return rows !== undefined ? { h: rows * rowMetrics(node).row + TREE_ROW + 2 * FRAME + BAR_THICKNESS } : { w: TREE_COLUMN_WIDTHS.first + LINE + (columns! - 1) * (TREE_COLUMN_WIDTHS.others + LINE) + 2 * FRAME + BAR_THICKNESS };
  // LabVIEW gives a table two pixels more than its lines take, and counts its headers among its rows (measured).
  if (rows !== undefined) return { h: isListbox(node) ? rows * LISTBOX_ROW + 2 * FRAME + LISTBOX_BOTTOM_STRIP : rows * TABLE_ROW + 2 * FRAME + BAR_THICKNESS + 2 };
  if (columns !== undefined) return { w: columns * (COLUMN_WIDTH + LINE) + 2 * FRAME + BAR_THICKNESS + 2 };
  return { w: box.ancho, h: box.alto };
}

/** The box of a cell inside the content, or null when it does not show. */
function cellBox(node: DiagramNode, geometry: ListGeometry, { row, column }: Cell): Box | null {
  const { content, rowHeight, headerHeight, rowHeaderWidth, first } = geometry;
  const metrics = rowMetrics(node);
  const y = row === NO_ROW ? 0 : headerHeight + (row - first.row) * rowHeight;
  const height = row === NO_ROW ? metrics.header - metrics.headerLine : rowHeight - metrics.rowLine;
  if ((row === NO_ROW ? !headerHeight : row < first.row) || y >= content.height) return null;
  if (isListbox(node)) return { x: 0, y, width: content.width, height };
  if (column === NO_ROW) return rowHeaderWidth ? { x: 0, y, width: columnWidth(node, NO_ROW), height } : null;
  if (column < first.column) return null;
  let x = rowHeaderWidth;
  for (let before = first.column; before < column; before++) x += columnWidth(node, before) + LINE;
  return x >= content.width ? null : { x, y, width: columnWidth(node, column), height };
}

// ——— What is drawn ———

export interface DrawnCell extends Cell { box: Box; text: string; kind: "cell" | "column-header" | "row-header" | "corner"; isSelected: boolean; isDisabled: boolean; hasCursor: boolean; tree?: TreeMargin }

export interface BarState { box: Box; isVertical: boolean; track: number; thumb: { at: number; length: number } | null; canGoBack: boolean; canGoOn: boolean }

export interface DrawnList { content: Box; cells: DrawnCell[]; dividers: { column: number; x: number; height: number }[]; bars: BarState[]; parts: ReturnType<typeof visibleParts>; entireRows: boolean }

/** All that is drawn of the list; `cursor` is the row its operator's keys are at, if they are in it. */
export function drawnList(node: DiagramNode, box: PanelBox, values?: ShownValues, cursor?: number): DrawnList {
  const geometry = geometryOf(node, box);
  const parts = visibleParts(node);
  const selected = new Set(selectedRows(node, values));
  const disabled = new Set(disabledItemsOf(node));
  const count = rowsOf(node, values).length;
  const entireRows = !!stateOf(node)["entire-rows"];
  const rowsOfTree = isTree(node) ? treeRows(node) : null;
  const cells = cellsShown(geometry, parts).flatMap(({ row, column }): DrawnCell[] => {
    const place = cellBox(node, geometry, { row, column });
    if (!place) return [];
    const kind = row === NO_ROW ? (column === NO_ROW ? "corner" : "column-header") : column === NO_ROW ? "row-header" : "cell";
    // Only the first column shows the selection, unless the whole row does (measured).
    const isSelected = kind === "cell" && row < count && selected.has(row) && (entireRows || column === 0);
    return [{ row, column, box: place, text: cellText(node, { row, column }, values), kind, isSelected, isDisabled: kind === "cell" && disabled.has(row), hasCursor: kind === "cell" && row === cursor && (entireRows || column === 0), ...(kind === "cell" && column === 0 && rowsOfTree?.[row] && { tree: treeMargin(node, rowsOfTree, row, geometry.rowHeight) }) }];
  });
  return { content: geometry.content, cells, dividers: dividersOf(node, geometry), bars: barsOf(node, box, values), parts, entireRows };
}

/** The dividers of the columns that show, at the line that ends each: a Listbox has none. */
function dividersOf(node: DiagramNode, geometry: ListGeometry): { column: number; x: number; height: number }[] {
  if (isListbox(node)) return [];
  const { first, columns, content } = geometry;
  return [NO_ROW, ...Array.from({ length: columns }, (_, place) => first.column + place)].flatMap((column) => {
    const box = cellBox(node, geometry, { row: first.row, column });
    return box && box.x + box.width < content.width ? [{ column, x: box.x + box.width, height: content.height }] : [];
  });
}

function cellsShown({ first, rows, columns }: ListGeometry, parts: ReturnType<typeof visibleParts>): Cell[] {
  const rowNumbers = [...(parts.columnHeaders ? [NO_ROW] : []), ...Array.from({ length: rows }, (_, place) => first.row + place)];
  const columnNumbers = [...(parts.rowHeaders ? [NO_ROW] : []), ...Array.from({ length: columns }, (_, place) => first.column + place)];
  return rowNumbers.flatMap((row) => columnNumbers.map((column) => ({ row, column })));
}

// ——— The bars ———

const SHORTEST_THUMB = 16;

/** How many rows and columns the list has, and how many of them show whole. */
function extent(node: DiagramNode, box: PanelBox, values?: ShownValues) {
  const { content, rowHeight, headerHeight, columns } = geometryOf(node, box);
  const rows = rowsOf(node, values);
  return {
    rows: rows.length, wholeRows: Math.max(1, Math.floor((content.height - headerHeight) / rowHeight)),
    columns: Math.max(columnHeadersOf(node).length, ...rows.map((row) => row.length), 0), wholeColumns: Math.max(1, columns - 1),
  };
}

/** How many rows of the list show whole. */
export const wholeRowsOf = (node: DiagramNode, box: PanelBox): number => extent(node, box).wholeRows;

/** The furthest first row or column: the last one ends at the edge. */
const furthest = (count: number, whole: number) => Math.max(0, count - whole);

function barOf(place: Box, isVertical: boolean, { count, whole, first }: { count: number; whole: number; first: number }): BarState {
  const track = Math.max(0, (isVertical ? place.height : place.width) - 2 * BAR_THICKNESS);
  const last = furthest(count, whole);
  const length = Math.max(SHORTEST_THUMB, Math.round((track * whole) / Math.max(1, count)));
  const thumb = last > 0 && track > length ? { at: Math.round(((track - length) * Math.min(first, last)) / last), length } : null;
  return { box: place, isVertical, track, thumb, canGoBack: first > 0, canGoOn: first < last };
}

export function barsOf(node: DiagramNode, box: PanelBox, values?: ShownValues): BarState[] {
  const { content, first } = geometryOf(node, box);
  const parts = visibleParts(node);
  const sizes = extent(node, box, values);
  const vertical = { x: content.x + content.width, y: content.y, width: BAR_THICKNESS, height: content.height + (isListbox(node) ? LISTBOX_BOTTOM_STRIP : 0) };
  const horizontal = { x: content.x, y: content.y + content.height, width: content.width, height: BAR_THICKNESS };
  return [
    ...(parts.verticalBar ? [barOf(vertical, true, { count: sizes.rows, whole: sizes.wholeRows, first: first.row })] : []),
    ...(parts.horizontalBar ? [barOf(horizontal, false, { count: sizes.columns, whole: sizes.wholeColumns, first: first.column })] : []),
  ];
}

/** Where a press on a bar takes the list: an arrow (`step`) one row or column, the track a page towards the press. */
export function scrolledTo(node: DiagramNode, box: PanelBox, values: ShownValues, isVertical: boolean, move: { step: number } | { along: number }): Cell {
  const first = firstCell(node);
  const bar = barsOf(node, box, values).find((candidate) => candidate.isVertical === isVertical);
  if (!bar) return first;
  const sizes = extent(node, box, values);
  const [count, whole, now] = isVertical ? [sizes.rows, sizes.wholeRows, first.row] : [sizes.columns, sizes.wholeColumns, first.column];
  const target = now + ("step" in move ? move.step : pageTowards(bar, move.along, whole));
  const place = Math.max(0, Math.min(target, Math.max(now, furthest(count, whole))));
  return isVertical ? { ...first, row: place } : { ...first, column: place };
}

/** How far a press on the track goes: down a row less than what shows, and up a row more (measured with 8 rows: 7 and 9). */
function pageTowards({ thumb }: BarState, along: number, whole: number): number {
  if (!thumb) return 0;
  const inTrack = along - BAR_THICKNESS;
  return inTrack < thumb.at ? -(whole + 1) : inTrack >= thumb.at + thumb.length ? Math.max(1, whole - 1) : 0;
}

/** The node showing `cell` first; at the start, nothing is kept. */
export function showingFirst(node: DiagramNode, { row, column }: Cell): DiagramNode {
  if (isTree(node)) return withListState(node, { "top-item": topItemAt(node, row, column) });
  return withListState(node, isListbox(node) ? { "top-row": row || undefined } : { "top-left": row || column ? [row, column] : undefined });
}

/** The first cell that shows `row` whole, moving as little as it can. */
export function revealing(node: DiagramNode, box: PanelBox, values: ShownValues, row: number): Cell {
  const first = firstCell(node);
  const { wholeRows } = extent(node, box, values);
  return { ...first, row: Math.max(0, Math.min(Math.max(first.row, row - wholeRows + 1), row)) };
}

// ——— What changes it ———

/** The node with `changes` of its `config.list`; undefined takes a key out, and an empty list is not kept. */
export function withListState(node: DiagramNode, changes: Record<string, Value>): DiagramNode {
  const list = Object.fromEntries(Object.entries({ ...stateOf(node), ...changes }).filter(([, value]) => value !== undefined));
  const { list: _before, ...config } = node.config ?? {};
  return { ...node, config: Object.keys(list).length ? { ...config, list } : config };
}

/** `rows` with `text` in `cell`, and as many empty ones as it takes to be there (measured). */
function withCell(rows: string[][], { row, column }: Cell, text: string): string[][] {
  const width = Math.max(column + 1, ...rows.map((texts) => texts.length));
  const height = Math.max(row + 1, rows.length);
  return Array.from({ length: height }, (_, r) => Array.from({ length: width }, (_, c) => (r === row && c === column ? text : rows[r]?.[c] ?? "")));
}

const withText = (texts: string[], place: number, text: string) => Array.from({ length: Math.max(place + 1, texts.length) }, (_, index) => (index === place ? text : texts[index] ?? ""));

const itemsFrom = (node: DiagramNode, rows: string[][]): Value => (isListbox(node) ? rows.map(([text]) => text ?? "") : rows);

/** What typing `text` in `cell` leaves: the node with its header or its item, or a Table's new value. */
export function typedCell(node: DiagramNode, cell: Cell, text: string, values?: ShownValues): { node: DiagramNode } | { value: string[][] } {
  if (cell.row === NO_ROW) return { node: withListState(node, isListbox(node) ? { "column-header": text } : { "column-headers": withText(columnHeadersOf(node), cell.column, text) }) };
  if (cell.column === NO_ROW) return { node: withListState(node, { "row-headers": withText(rowHeadersOf(node), cell.row, text) }) };
  if (isTree(node)) return { node: withListState(node, typedInRow(node, cell.row, cell.column, text)) };
  const rows = withCell(rowsOf(node, values), cell, text);
  return isTable(node) ? { value: rows } : { node: withListState(node, { items: itemsFrom(node, rows) }) };
}

/** The items or the value with a row or a column put in before `at`, or taken away. */
export function changedRows(node: DiagramNode, change: "insert-row" | "delete-row" | "insert-column" | "delete-column" | "delete-all", at: number, values?: ShownValues): { node: DiagramNode } | { value: string[][] } {
  // Of a Tree's rows only Shift+Return asks: the menu has its own (tree-menus.ts).
  if (isTree(node)) return { node: change === "insert-row" ? withListState(node, insertedAfterRow(node, at - 1)) : node };
  const rows = rowsOf(node, values);
  const width = Math.max(1, ...rows.map((row) => row.length));
  const spliced = <T>(list: T[], ...added: T[]) => [...list.slice(0, at), ...added, ...list.slice(at + (added.length ? 0 : 1))];
  const changed = {
    "insert-row": () => (at > rows.length ? rows : spliced(rows, Array<string>(width).fill(""))),
    "delete-row": () => spliced(rows),
    "insert-column": () => rows.map((row) => spliced(row, "")),
    "delete-column": () => rows.map((row) => spliced(row)),
    "delete-all": () => [],
  }[change]();
  return isTable(node) ? { value: changed } : { node: withListState(node, { items: changed.length ? itemsFrom(node, changed) : undefined }) };
}

/** The node with its `column` as wide as the drag of its divider leaves it. */
export function withColumnWidth(node: DiagramNode, column: number, width: number): DiagramNode {
  const widths = widthsOf(node);
  const changed = Array.from({ length: Math.max(widths.length, column + 2) }, (_, index) => (index === column + 1 ? Math.max(SMALLEST_COLUMN, Math.round(width)) : widths[index] ?? null));
  return withListState(node, { "column-widths": changed });
}

// ——— Its properties, for a Run ———

const SIZE_PROPERTIES: Readonly<Record<string, "rows" | "columns">> = { "Number of Rows": "rows", "Number of Columns": "columns" };

/** What the list shows of the properties a Run keeps, by name: how many rows and columns there are is its size. */
export function shownListProperties(node: DiagramNode, box: PanelBox): Record<string, Value> {
  const geometry = geometryOf(node, box);
  const kept = listProperties(listClassOf(node.tipo)!).filter((property) => property.key !== undefined);
  const { rows, columns } = geometry;
  return { ...Object.fromEntries(kept.map((property) => [property.name, listPropertyValue(property, stateOf(node))])), "Number of Rows": rows, ...(isListbox(node) ? {} : { "Number of Columns": columns }) };
}

/** The node with the property `name` at `value`, as a program writes it; the same node when it is not kept in it. */
export function withListProperty(node: DiagramNode, name: string, value: Value, box: PanelBox): DiagramNode {
  if (Object.hasOwn(SIZE_PROPERTIES, name)) return { ...node, panel: { ...node.panel!, ...sizeShowing(node, box, { [SIZE_PROPERTIES[name]]: Number(value) }) } };
  const property = listProperties(listClassOf(node.tipo)!).find((candidate) => candidate.name === name);
  return property?.key === undefined ? node : withListState(node, { [property.key]: value });
}
