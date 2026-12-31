// A Listbox, a Multicolumn Listbox and a Table operated while their OVI runs (DT-186): what the mouse and the keys select in the first two,
// how the third is typed into and how all of them scroll. What is a Tree's own is tree-operation.ts's. Measured in LabVIEW 2026 Q3 for Linux:
// labview-captures/reports/2026-12-31-panel-lists.md, part 2.
//
// Pure functions over the panel's state (front-panel.mjs), used by the editor's window and by the screen of a built application.

import { setCurrentValue } from "../../../core/model/control-values.ts";
import type { DiagramNode, NodeId, Value } from "../../../core/model/graph-shapes.ts";
import { NO_ROW, SELECTION_MODE, listClassOf, takesSeveralRows } from "../../../core/model/list-controls.ts";
import { nodeOf, scrolledList, takeTypedCell, typeInCell, withNode } from "./list-editing.ts";
import type { BoxOf, ListTarget, PanelState, TypedCell } from "./list-editing.ts";
import { firstCell, geometryOf, isListPanelObject, isTree, revealing, rowsOf, selectedRows, selectionModeOf, showingFirst, unselectableRowsOf, valueOfRows, wholeRowsOf } from "./list-panel.ts";
import { addedAtCursor, branchKey, movedItemRow, movedToItem, pressedItem, rowOfTag, selectedTags, toggledItem, valueOfTags } from "./tree-operation.ts";
import type { TreeCursor, TreeSelection } from "./tree-operation.ts";
import { isOpenableRow } from "./tree-panel.ts";
import type { Cell } from "./list-panel.ts";

/** Where the keys of the operator go: the list, the row they are at, the one a range starts from and what was typed to find an item. A Tree's rows are told by their items. */
export interface ListCursor { nodo: NodeId; row: number; anchor: number; item?: TreeCursor; prefix?: { text: string; at: number } }
export type OperatedPanel = PanelState & { listCursor?: ListCursor | null };
export interface Modifiers { shift?: boolean; ctrl?: boolean; twice?: boolean }
interface Point { x: number; y: number }
export interface PressedKey { key: string; code?: string; shiftKey?: boolean; ctrlKey?: boolean; timeStamp?: number }

/** After this long, what is typed begins another item's name (measured: 0.9 s goes on, 1.2 s does not). */
const PREFIX_MILLISECONDS = 1000;
/** How many rows a notch of the wheel scrolls (measured). */
const ROWS_PER_NOTCH = 3;

const isTable = (node: DiagramNode) => listClassOf(node.tipo) === "Table";
const isControl = (node: DiagramNode) => node.tipo.endsWith("-control");

// ——— What is selected ———

interface Selection { rows: number[]; anchor: number }

const inOrder = (rows: Iterable<number>) => [...new Set(rows)].sort((one, other) => one - other);
const between = (one: number, other: number) => Array.from({ length: Math.abs(one - other) + 1 }, (_, step) => Math.min(one, other) + step);

/** The rows a press selects in a mode of one: `current` when it changes nothing. */
function pressedOne(node: DiagramNode, current: number[], row: number, { ctrl }: Modifiers): number[] {
  const isOptional = selectionModeOf(node) === SELECTION_MODE.zeroOrOne;
  if (row >= rowsOf(node).length) return isOptional && !ctrl ? [] : current;
  if (unselectableRowsOf(node).includes(row)) return current;
  return ctrl && isOptional && current.includes(row) ? [] : [row];
}

/** The rows a press selects in a mode of several, in the order of the rows, and where the next range starts. */
function pressedSeveral(node: DiagramNode, current: number[], row: number, anchor: number, { ctrl, shift }: Modifiers): Selection {
  const disabled = unselectableRowsOf(node);
  const needsOne = selectionModeOf(node) === SELECTION_MODE.oneOrMore;
  if (row >= rowsOf(node).length || disabled.includes(row)) return { rows: ctrl || needsOne || (shift && !disabled.includes(row)) ? current : [], anchor };
  if (shift) {
    const range = between(anchor, row).filter((candidate) => !disabled.includes(candidate));
    return { rows: inOrder(ctrl ? [...current, ...range] : range), anchor };
  }
  if (!ctrl) return { rows: [row], anchor: row };
  const toggled = current.includes(row) ? current.filter((candidate) => candidate !== row) : inOrder([...current, row]);
  return { rows: needsOne && !toggled.length ? current : toggled, anchor: row };
}

const sameRows = (one: number[], other: number[]) => one.length === other.length && one.every((row, place) => row === other[place]);

/** The panel with `rows` selected in the list `node`; the same one when they were already. */
function withSelection<State extends OperatedPanel>(p: State, node: DiagramNode, rows: number[]): State {
  if (sameRows(rows, chosenRows(p, node))) return p;
  const value: Value = valueOfRows(node, rows);
  const { [node.id]: _shown, ...valores } = p.valores ?? {};
  return { ...p, g: setCurrentValue(p.g, node.id, value), valores };
}

/** The rows selected now: a scalar with no row holds one below 0. */
const chosenRows = (p: OperatedPanel, node: DiagramNode) => selectedRows(node, p.valores).filter((row) => row > NO_ROW);

const isScalarMode = (node: DiagramNode) => !takesSeveralRows(selectionModeOf(node));

function pressedRow<State extends OperatedPanel>(p: State, node: DiagramNode, row: number, modifiers: Modifiers): State {
  const current = chosenRows(p, node);
  const anchor = p.listCursor?.nodo === node.id ? p.listCursor.anchor : current[0] ?? 0;
  const pressed = isScalarMode(node) ? { rows: pressedOne(node, current, row, modifiers), anchor: row } : pressedSeveral(node, current, row, anchor, modifiers);
  const count = rowsOf(node).length;
  const cursor = { nodo: node.id, row: Math.min(row, Math.max(0, count - 1)), anchor: row < count ? pressed.anchor : anchor };
  return { ...withSelection(p, node, pressed.rows), listCursor: cursor };
}

// ——— The mouse ———

/** What a press on a part of a list does while the OVI runs, or undefined when it does nothing of its own. */
export function pressListWhileRunning<State extends OperatedPanel>(p: State, target: ListTarget, point: Point, boxOf: BoxOf, modifiers: Modifiers): State | undefined {
  const node = nodeOf(p, target.id);
  // The bars take the keys away from the rows (measured).
  if (target.tipo === "barra" || target.tipo === "paso") return { ...(scrolledList(p, target, point, boxOf) ?? p), listCursor: null };
  // The symbol of an item opens or closes it, an indicator's too, and selects nothing.
  if (target.symbol) return withNode(p, toggledItem(node, target.cell!.row));
  // A header selects nothing, and a divider moves only with Moveable Column Separators, which Solder does not have yet (measured).
  if (target.tipo !== "celda-lista" || !isControl(node) || target.cell!.row <= NO_ROW) return undefined;
  if (isTree(node)) return pressedTree(p, node, target.cell!.row, modifiers);
  if (!isTable(node)) return pressedRow(p, node, target.cell!.row, modifiers);
  return target.cell!.column <= NO_ROW ? undefined : { ...typeInCell(p, node.id, target.cell!, false), listCursor: null };
}

/** The list `id` after `notches` of the wheel, down when they are positive; a table goes on past its last row (measured). */
export function wheeledList<State extends PanelState>(p: State, id: NodeId, notches: number, boxOf: BoxOf): State {
  const node = nodeOf(p, id);
  const first = firstCell(node);
  const last = Math.max(first.row, rowsOf(node, p.valores).length - wholeRowsOf(node, boxOf(node)));
  const wanted = Math.max(0, first.row + notches * ROWS_PER_NOTCH);
  const row = isTable(node) ? wanted : Math.min(wanted, Math.max(0, last));
  return row === first.row ? p : withNode(p, showingFirst(node, { ...first, row }));
}

// ——— The keys ———

/** The cell Tab goes on to, or with Shift goes back to: the next in the row, and after the last one the first of the next (measured). */
function besideCell(node: DiagramNode, p: PanelState, { row, column }: Cell, back: boolean): Cell {
  const width = Math.max(1, ...rowsOf(node, p.valores).map((texts) => texts.length));
  if (back) return column > 0 ? { row, column: column - 1 } : row > 0 ? { row: row - 1, column: width - 1 } : { row, column };
  return column + 1 < width ? { row, column: column + 1 } : { row: row + 1, column: 0 };
}

/** Tab in the cell of a table that is being typed: it takes the text and goes on typing in the one beside. */
export function tabbedCell<State extends PanelState>(p: State, back: boolean, boxOf: BoxOf): State {
  const { nodo, listCell } = p.edicion as TypedCell;
  const taken = takeTypedCell(p);
  const node = nodeOf(taken, nodo);
  const next = besideCell(node, taken, listCell, back);
  return typeInCell(withNode(taken, showingFirst(node, revealing(node, boxOf(node), taken.valores, next.row))), nodo, next, true);
}

/** The row a key of movement goes to, or null when it is not one. */
function movedRow(node: DiagramNode, p: OperatedPanel, row: number, key: string, boxOf: BoxOf): number | null {
  const last = rowsOf(node).length - 1;
  const whole = wholeRowsOf(node, boxOf(node));
  const top = geometryOf(node, boxOf(node)).first.row;
  const moves: Readonly<Record<string, number>> = {
    ArrowUp: row - 1, ArrowDown: row + 1, Home: 0, End: last,
    // A page up goes first to the row at the top (measured).
    PageDown: row + whole, PageUp: row > top ? top : row - whole,
  };
  return Object.hasOwn(moves, key) ? Math.max(0, Math.min(last, moves[key])) : null;
}

/** What a key does to the list that has the keys, or null when it is not for it. */
export function keyOnList<State extends OperatedPanel>(p: State, pressed: PressedKey, boxOf: BoxOf): State | null {
  const cursor = p.listCursor;
  const node = cursor ? p.g.nodos.find((candidate) => candidate.id === cursor.nodo) : undefined;
  if (!cursor || !isListPanelObject(node) || !node) return null;
  if (isTree(node)) return keyOnTree(p, node, pressed, boxOf);
  if (pressed.key === "Escape" || pressed.key === "Tab") return { ...p, listCursor: null };
  if (!rowsOf(node).length) return null;
  const row = movedRow(node, p, cursor.row, pressed.key, boxOf);
  if (row !== null) return movedTo(p, node, row, pressed, boxOf);
  if (pressed.key === " " && !cursor.prefix) return isScalarMode(node) || unselectableRowsOf(node).includes(cursor.row) ? p : withSelection(p, node, inOrder([...chosenRows(p, node), cursor.row]));
  return pressed.key.length === 1 && !pressed.ctrlKey ? foundByName(p, node, pressed, boxOf) : null;
}

// ——— A Tree ———

/** The row the keys are at, -1 when a closed item hides it. */
export const cursorRow = (node: DiagramNode, cursor: ListCursor): number => (cursor.item ? rowOfTag(node, cursor.item.tag) : cursor.row);

const tagsIn = (p: OperatedPanel, node: DiagramNode) => selectedTags(node, p.valores?.[node.id]);

/** The panel with what an operation left selected in the Tree `node` and the item its keys are at. */
function withTreeSelection<State extends OperatedPanel>(p: State, node: DiagramNode, { tags, cursor }: TreeSelection): State {
  const before = tagsIn(p, node);
  const listCursor = { nodo: node.id, row: 0, anchor: 0, ...(cursor && { item: cursor }) };
  if (tags.length === before.length && tags.every((tag, place) => tag === before[place])) return { ...p, listCursor };
  const { [node.id]: _shown, ...valores } = p.valores ?? {};
  return { ...p, g: setCurrentValue(p.g, node.id, valueOfTags(node, tags)), valores, listCursor };
}

const itemCursor = (p: OperatedPanel, node: DiagramNode): TreeCursor | null => (p.listCursor?.nodo === node.id ? p.listCursor.item ?? null : null);

/** A press on a row of a Tree; the second of a double click opens or closes the item (measured). */
function pressedTree<State extends OperatedPanel>(p: State, node: DiagramNode, row: number, modifiers: Modifiers): State {
  if (modifiers.twice && isOpenableRow(node, row)) return withNode(p, toggledItem(node, row));
  return withTreeSelection(p, node, pressedItem(node, tagsIn(p, node), itemCursor(p, node), row, modifiers));
}

function treeMovedTo<State extends OperatedPanel>(p: State, node: DiagramNode, row: number, modifiers: Modifiers, boxOf: BoxOf): State {
  const moved = withTreeSelection(p, node, movedToItem(node, tagsIn(p, node), itemCursor(p, node) ?? { tag: "", anchorTag: "" }, row, modifiers));
  const after = nodeOf(moved, node.id);
  return withNode(moved, showingFirst(after, revealing(after, boxOf(after), moved.valores, row)));
}

/** What a key does to the Tree that has the keys: Escape and Return nothing, and Tab leaves it (measured). */
function keyOnTree<State extends OperatedPanel>(p: State, node: DiagramNode, pressed: PressedKey, boxOf: BoxOf): State | null {
  const { key } = pressed;
  const { prefix } = p.listCursor!;
  if (key === "Tab") return { ...p, listCursor: null };
  if (!rowsOf(node).length) return null;
  const cursor = itemCursor(p, node) ?? { tag: "", anchorTag: "" };
  const branch = branchKey(node, cursor, key);
  if (branch !== null) return typeof branch === "number" ? movedTo(p, node, branch, { key }, boxOf) : withNode(p, branch);
  const row = movedItemRow(node, cursor, key, wholeRowsOf(node, boxOf(node)));
  if (row !== null) return movedTo(p, node, row, pressed, boxOf);
  if (key === " " && !prefix) return withTreeSelection(p, node, { tags: addedAtCursor(node, tagsIn(p, node), cursor), cursor });
  return key.length === 1 && !pressed.ctrlKey ? foundByName(p, node, pressed, boxOf) : p;
}

/** The cursor of the list at `row`, which shows, with what that selects: with Ctrl nothing and with Shift a range, where several rows can be. */
function movedTo<State extends OperatedPanel>(p: State, node: DiagramNode, row: number, { shiftKey, ctrlKey }: PressedKey, boxOf: BoxOf): State {
  if (isTree(node)) return treeMovedTo(p, node, row, { shift: shiftKey, ctrl: ctrlKey }, boxOf);
  const { anchor } = p.listCursor!;
  const several = !isScalarMode(node);
  const isDisabled = unselectableRowsOf(node).includes(row);
  const shown = withNode(p, showingFirst(node, revealing(node, boxOf(node), p.valores, row)));
  const at = (nextAnchor: number): State => ({ ...shown, listCursor: { nodo: node.id, row, anchor: nextAnchor } });
  if (several && ctrlKey && !shiftKey) return at(row);
  if (several && shiftKey) return withSelection(at(anchor), node, pressedSeveral(node, chosenRows(p, node), row, anchor, { shift: true }).rows);
  return isDisabled ? at(row) : withSelection(at(row), node, [row]);
}

/** The next item that begins with what is being typed, capitals told apart (measured on Linux); the same letter again goes on to the next one with it. */
function foundByName<State extends OperatedPanel>(p: State, node: DiagramNode, { key, timeStamp = 0 }: PressedKey, boxOf: BoxOf): State {
  const cursor = p.listCursor!;
  const goesOn = cursor.prefix !== undefined && timeStamp - cursor.prefix.at < PREFIX_MILLISECONDS;
  const text = goesOn ? cursor.prefix!.text + key : key;
  const repeats = [...text].every((letter) => letter === key);
  const names = rowsOf(node).map(([name]) => name ?? "");
  const disabled = unselectableRowsOf(node);
  // One letter, or the same again, looks past the row the cursor is at; a longer text may still be that row's.
  const from = Math.max(0, cursorRow(node, cursor)) + (repeats ? 1 : 0);
  const wanted = repeats && !names.some((name) => name.startsWith(text)) ? key : text;
  const found = names.map((_, step) => (from + step) % names.length).find((row) => names[row].startsWith(wanted) && !disabled.includes(row));
  const moved = found === undefined ? p : movedTo(p, node, found, { key }, boxOf);
  return { ...moved, listCursor: { ...moved.listCursor!, prefix: { text, at: timeStamp } } };
}
