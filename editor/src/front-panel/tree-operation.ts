// A Tree operated while its OVI runs (DT-187): what a press and the keys do to the items selected, to the one the keys are at and to
// the open ones. Measured in LabVIEW 2026 Q3 for Linux: labview-captures/reports/2026-12-31-tree-operation.md, whose numbers are
// cited as §n. What it shares with the lists (the wheel, the bars, finding an item by its name) is list-operation.ts's.
//
// The items are told by their tags, never by their rows: opening one moves the rows of the others. Pure functions over the node.

import { currentValue } from "../../../core/model/control-values.ts";
import type { DiagramNode, Value } from "../../../core/model/graph-shapes.ts";
import { SELECTION_MODE, takesSeveralRows } from "../../../core/model/list-controls.ts";
import { firstCell, hasArrayValue, selectionModeOf, showingFirst, unselectableRowsOf, withRowToggled } from "./list-panel.ts";
import { isClosedRow, isOpenableRow, isSiblingsOnly, parentTagOf, siblingsOf, treeRows } from "./tree-panel.ts";

/** The item the keys are at, and the one a range starts from. */
export interface TreeCursor { tag: string; anchorTag: string }
/** What an operation leaves: the tags selected, in the order in which they were, and the cursor. */
export interface TreeSelection { tags: string[]; cursor: TreeCursor | null }
interface Modifiers { shift?: boolean; ctrl?: boolean }

const NO_ROW = -1;

/** The tags selected: none is the empty tag, and one that no item has stays. */
export function selectedTags(node: DiagramNode, held: Value | undefined): string[] {
  const value = held ?? currentValue(node);
  return Array.isArray(value) ? (value as string[]) : value ? [String(value)] : [];
}
export const valueOfTags = (node: DiagramNode, tags: string[]): Value => (hasArrayValue(node) ? tags : tags[0] ?? "");

/** The row of the item `tag`, or -1 when a closed one hides it. */
export const rowOfTag = (node: DiagramNode, tag: string | undefined): number => treeRows(node).findIndex(({ item }) => item.tag === tag);

const REQUIRED_MODES: ReadonlySet<number> = new Set([SELECTION_MODE.one, SELECTION_MODE.oneOrMore]);
const isRequired = (node: DiagramNode) => REQUIRED_MODES.has(selectionModeOf(node));
const withAll = (tags: string[], more: string[]) => [...tags, ...more.filter((tag) => !tags.includes(tag))];

/** The items from the anchor to `row`, in that direction, that a range takes: null when only siblings are selected together and it is not one (§6). */
function rangeTo(node: DiagramNode, anchorTag: string, row: number): string[] | null {
  const rows = treeRows(node);
  const anchor = Math.max(0, rowOfTag(node, anchorTag));
  const unselectable = new Set(unselectableRowsOf(node));
  const siblings = isSiblingsOnly(node) ? siblingsOf(node, rows[anchor].item.tag) : null;
  if (unselectable.has(row) || (siblings && !siblings.has(rows[row].item.tag))) return null;
  const step = row < anchor ? -1 : 1;
  return Array.from({ length: Math.abs(row - anchor) + 1 }, (_, index) => anchor + index * step)
    .filter((candidate) => !unselectable.has(candidate) && (!siblings || siblings.has(rows[candidate].item.tag)))
    .map((candidate) => rows[candidate].item.tag);
}

/** Whether `tag` can be selected beside the ones that are. */
const goesWith = (node: DiagramNode, tags: string[], tag: string): boolean => !tags.length || !isSiblingsOnly(node) || siblingsOf(node, tags[0]).has(tag);

/** What a press past the last item, or on one that cannot be selected, leaves (§1, §3, §6, §7). */
const withNoneAt = (node: DiagramNode, tags: string[], isPlain: boolean): string[] => (isPlain && !isRequired(node) ? [] : tags);

/** What a press on `row` selects. LabVIEW does some of it as the button is let go; here it is all at the press. */
export function pressedItem(node: DiagramNode, tags: string[], cursor: TreeCursor | null, row: number, { shift = false, ctrl = false }: Modifiers): TreeSelection {
  const isSeveral = takesSeveralRows(selectionModeOf(node));
  const tag = treeRows(node)[row]?.item.tag;
  if (tag === undefined) return { tags: withNoneAt(node, tags, !ctrl && !(isSeveral && shift)), cursor };
  const at: TreeCursor = { tag, anchorTag: tag };
  if (isSeveral && shift) {
    const anchorTag = cursor?.anchorTag ?? tags[0] ?? treeRows(node)[0].item.tag;
    const range = rangeTo(node, anchorTag, row);
    return { tags: range ? (ctrl ? withAll(tags, range) : range) : tags, cursor: { tag, anchorTag } };
  }
  if (unselectableRowsOf(node).includes(row)) return { tags: withNoneAt(node, tags, !ctrl), cursor: at };
  if (!ctrl) return { tags: [tag], cursor: at };
  if (tags.includes(tag)) {
    const left = tags.filter((other) => other !== tag);
    return { tags: left.length || !isRequired(node) ? left : tags, cursor: at };
  }
  if (!isSeveral) return { tags: [tag], cursor: at };
  return { tags: goesWith(node, tags, tag) ? [...tags, tag] : tags, cursor: at };
}

/** What a move of the keys to `row` selects: with Ctrl nothing and with Shift a range, where several can be. */
export function movedToItem(node: DiagramNode, tags: string[], cursor: TreeCursor, row: number, { shift = false, ctrl = false }: Modifiers): TreeSelection {
  const { tag } = treeRows(node)[row].item;
  const isSeveral = takesSeveralRows(selectionModeOf(node));
  if (isSeveral && shift) return { tags: rangeTo(node, cursor.anchorTag, row) ?? tags, cursor: { ...cursor, tag } };
  const at = { tag, anchorTag: tag };
  if (isSeveral && ctrl) return { tags, cursor: at };
  return { tags: unselectableRowsOf(node).includes(row) ? withNoneAt(node, tags, true) : [tag], cursor: at };
}

/** What the space bar adds: the item the keys are at, which a second one does not take away (§6). */
export function addedAtCursor(node: DiagramNode, tags: string[], { tag }: TreeCursor): string[] {
  const row = rowOfTag(node, tag);
  const isAddable = row > NO_ROW && takesSeveralRows(selectionModeOf(node)) && !unselectableRowsOf(node).includes(row) && goesWith(node, tags, tag);
  return isAddable ? withAll(tags, [tag]) : tags;
}

/** The Tree with the item in `row` open if it was closed, or closed: the same number of rows stay above, whichever they are (§8). */
export function toggledItem(node: DiagramNode, row: number): DiagramNode {
  const toggled = withRowToggled(node, row);
  const first = firstCell(node);
  return showingFirst(toggled, { ...first, row: Math.min(first.row, treeRows(toggled).length - 1) });
}

/** The keys that open, and those that close, the item they are at (§4). */
const OPENING_KEYS = new Set(["ArrowRight", "+"]);
const CLOSING_KEYS = new Set(["ArrowLeft", "-"]);

/** What a key does at an item besides moving up and down: the Tree with it open or closed, the row to go to, or null when it is not one of its keys. */
export function branchKey(node: DiagramNode, { tag }: TreeCursor, key: string): DiagramNode | number | null {
  const [opens, closes] = [OPENING_KEYS.has(key), CLOSING_KEYS.has(key)];
  if (!opens && !closes) return null;
  const row = rowOfTag(node, tag);
  const isOpenable = row > NO_ROW && isOpenableRow(node, row);
  if (isOpenable && isClosedRow(node, row) === opens) return toggledItem(node, row);
  if (key === "ArrowRight") return isOpenable ? row + 1 : node;
  const parent = key === "ArrowLeft" ? rowOfTag(node, parentTagOf(node, tag)) : NO_ROW;
  return parent > NO_ROW ? parent : node;
}

/** The row a key of movement goes to from the item `tag`, with `whole` rows in view; null when it is not one. A page that ends on an item that cannot be selected goes on past it (§4). */
export function movedItemRow(node: DiagramNode, { tag }: TreeCursor, key: string, whole: number): number | null {
  const row = rowOfTag(node, tag);
  const last = treeRows(node).length - 1;
  const top = firstCell(node).row;
  const bottom = top + whole - 1;
  const within = (target: number) => Math.max(0, Math.min(last, target));
  const moves: Readonly<Record<string, () => number>> = {
    ArrowUp: () => row - 1, ArrowDown: () => row + 1, Home: () => 0, End: () => last,
    PageDown: () => past(node, within(row < bottom ? bottom : row + whole), 1), PageUp: () => past(node, within(row > top ? top : row - whole), -1),
  };
  return Object.hasOwn(moves, key) ? within(moves[key]()) : null;
}

/** The first row from `row` on, by `step`, that can be selected; `row` itself when there is none. */
function past(node: DiagramNode, row: number, step: number): number {
  const unselectable = new Set(unselectableRowsOf(node));
  const count = treeRows(node).length;
  let place = row;
  while (unselectable.has(place)) place += step;
  return place >= 0 && place < count ? place : row;
}
