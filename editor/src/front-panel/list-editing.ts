// Typing into a Listbox, a Multicolumn Listbox and a Table on the Front Panel, going through them with their bars and widening their
// columns (DT-186). Measured in LabVIEW 2026 Q3: labview-captures/reports/2026-12-31-panel-lists.md, part 1. While editing, the items of a
// list, the headers and the cells of a table are typed into; what a list's operator selects is list-operation.ts's.
//
// Pure functions over the panel's state (front-panel.mjs); `boxOf` is its `caja`.

import { setCurrentValue } from "../../../core/model/control-values.ts";
import type { DiagramNode, Graph, NodeId, Value } from "../../../core/model/graph-shapes.ts";
import { NO_ROW, listClassOf } from "../../../core/model/list-controls.ts";
import { barsOf, cellText, changedRows, columnWidth, revealing, scrolledTo, showingFirst, typedCell, valueOfRows, withColumnWidth, withRowToggled } from "./list-panel.ts";
import type { Cell, PanelBox } from "./list-panel.ts";

export interface TypedCell { nodo: NodeId; valor: true; listCell: Cell; texto: string; shown: string; todo: boolean }

export interface PanelState {
  g: Graph;
  seleccion: string[];
  valores?: Record<NodeId, Value>;
  edicion: TypedCell | { nodo?: NodeId; listCell?: undefined } | null;
  accion: { tipo: string; [key: string]: unknown } | null;
  [key: string]: unknown;
}

export interface ListTarget { tipo: string; id: NodeId; cell?: Cell; symbol?: boolean; margin?: boolean; column?: number; paso?: number; eje?: string }
interface Point { x: number; y: number }
export type BoxOf = (node: DiagramNode) => PanelBox;

const VERTICAL_AXIS = "fila";
/** The keys that leave a cell for another: Return goes on, and with Shift it puts a new item in (measured). */
const NEXT_CELL_KEY = "Enter";
export const NEW_ITEM_KEY = "Shift+Enter";
export const TAKE_KEY = "NumpadEnter";
export const NAVIGATING_KEYS = new Set([NEXT_CELL_KEY, NEW_ITEM_KEY, TAKE_KEY]);

export const nodeOf = (p: PanelState, id: NodeId): DiagramNode => p.g.nodos.find((node) => node.id === id)!;
export const withNode = <State extends PanelState>(p: State, node: DiagramNode): State => ({ ...p, g: { ...p.g, nodos: p.g.nodos.map((candidate) => (candidate.id === node.id ? node : candidate)) } });

const sameCell = (one: Cell | undefined, other: Cell | undefined) => one !== undefined && one.row === other?.row && one.column === other.column;
export const isTypedCell = (editing: TypedCell | null, cell: Cell): boolean => sameCell(editing?.listCell, cell);
/** Whether a press on `target` is on the cell being typed. */
export const isBeingTyped = (editing: TypedCell, target: ListTarget): boolean => editing.nodo === target.id && sameCell(editing.listCell, target.cell);

/** Whether text can go in `cell`: an indicator's value is the diagram's, its headers and its items are not. */
const takesText = (node: DiagramNode, cell: Cell) => node.tipo !== "table-indicator" || cell.row === NO_ROW || cell.column === NO_ROW;

/** The panel typing in `cell` of the list `id`: with the caret at the end, or over all its text (`all`). */
export function typeInCell<State extends PanelState>(p: State, id: NodeId, cell: Cell, all: boolean): State {
  const node = nodeOf(p, id);
  if (!takesText(node, cell) || (cell.row === NO_ROW && cell.column === NO_ROW)) return p;
  const text = cellText(node, cell, p.valores);
  return { ...p, edicion: { nodo: id, valor: true, listCell: cell, texto: text, shown: text, todo: all }, seleccion: [], accion: null };
}

/** The panel with what a change of the list left: its node, or a Table's new value. */
export function withChange<State extends PanelState>(p: State, id: NodeId, change: { node: DiagramNode } | { value: string[][] }): State {
  if ("node" in change) return withNode(p, change.node);
  const { [id]: _shown, ...valores } = p.valores ?? {};
  return { ...p, g: setCurrentValue(p.g, id, change.value), valores };
}

/** The text being typed goes into its cell; one left as it was changes nothing. */
export function takeTypedCell<State extends PanelState>(p: State): State {
  const { nodo, listCell, texto, shown } = p.edicion as TypedCell;
  const taken = { ...p, edicion: null };
  return texto === shown ? taken : withChange(taken, nodo, typedCell(nodeOf(p, nodo), listCell, texto, p.valores));
}

const isTable = (node: DiagramNode) => listClassOf(node.tipo) === "Table";

/** The cell Return goes on to: the one below, or the next column's header (measured). */
const nextCell = ({ row, column }: Cell): Cell => (row === NO_ROW ? { row, column: column + 1 } : { row: row + 1, column });

/** What Return, Shift+Return and the numeric keypad's Enter do in a cell: the first two go on typing in another. */
export function navigate<State extends PanelState>(p: State, key: string, boxOf: BoxOf): State {
  const { nodo, listCell } = p.edicion as TypedCell;
  const taken = takeTypedCell(p);
  const node = nodeOf(taken, nodo);
  if (key === TAKE_KEY) return { ...taken, seleccion: [nodo] };
  const isHeader = listCell.row === NO_ROW || listCell.column === NO_ROW;
  // A Listbox has no other header to go to.
  if (listCell.row === NO_ROW && listClassOf(node.tipo) === "ListBox") return taken;
  const next = nextCell(listCell);
  const insertsItem = key === NEW_ITEM_KEY && !isHeader && !isTable(node);
  const grown = insertsItem ? withChange(taken, nodo, changedRows(node, "insert-row", next.row, p.valores)) : taken;
  const shown = next.row === NO_ROW ? nodeOf(grown, nodo) : showingFirst(nodeOf(grown, nodo), revealing(nodeOf(grown, nodo), boxOf(node), grown.valores, next.row));
  return typeInCell(withNode(grown, shown), nodo, next, true);
}

/**
 * A press on a part of a list while editing: on a cell it types there, on a bar it goes through the list and on a divider it starts
 * widening its column. Null for what is the object's own, as for a cell of one already selected, which the press moves.
 */
export function pressInList<State extends PanelState>(p: State, target: ListTarget, point: Point, boxOf: BoxOf): State | null {
  if (target.symbol) return withNode(p, withRowToggled(nodeOf(p, target.id), target.cell!.row));
  // Left of an item's text there is nothing to type: the item becomes the value (measured).
  if (target.margin) return withItemAsValue(p, target);
  if (target.tipo === "celda-lista") return p.seleccion.includes(target.id) || !takesText(nodeOf(p, target.id), target.cell!) ? null : typeInCell(p, target.id, target.cell!, false);
  if (target.tipo === "divisor-lista") return dividerPressed(p, target, point);
  return scrolledList(p, target, point, boxOf);
}

function withItemAsValue<State extends PanelState>(p: State, { id, cell }: ListTarget): State {
  const { [id]: _shown, ...valores } = p.valores ?? {};
  return { ...p, g: setCurrentValue(p.g, id, valueOfRows(nodeOf(p, id), [cell!.row])), valores };
}

/** The press on a divider, which the drag that follows widens its column by. */
const dividerPressed = <State extends PanelState>(p: State, { id, column }: ListTarget, { x }: Point): State =>
  ({ ...p, edicion: null, accion: { tipo: "estirar-columna", nodo: id, column, x0: x, width: columnWidth(nodeOf(p, id), column!) } });

/** A press on an arrow or on the track of a bar of the list, or null for any other part. */
export function scrolledList<State extends PanelState>(p: State, target: ListTarget, point: Point, boxOf: BoxOf): State | null {
  if (target.tipo !== "barra" && target.tipo !== "paso") return null;
  const node = nodeOf(p, target.id);
  const isVertical = target.eje === VERTICAL_AXIS;
  const box = boxOf(node);
  const bar = barsOf(node, box, p.valores).find((candidate) => candidate.isVertical === isVertical);
  if (!bar) return p;
  const move = target.tipo === "paso" ? { step: target.paso! } : { along: isVertical ? point.y - box.y - bar.box.y : point.x - box.x - bar.box.x };
  return withNode(p, showingFirst(node, scrolledTo(node, box, p.valores, isVertical, move)));
}

/** The column whose divider is dragged, as wide as `point` leaves it: only it changes, to the pixel (measured). */
export function columnDragged<State extends PanelState>(p: State, { x }: Point): State {
  const { nodo, column, x0, width } = p.accion as unknown as { nodo: NodeId; column: number; x0: number; width: number };
  return withNode(p, withColumnWidth(nodeOf(p, nodo), column, width + x - x0));
}
