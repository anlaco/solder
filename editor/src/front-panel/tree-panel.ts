// A Tree on the Front Panel (DT-187) as the lists see it (list-panel.ts): its rows are the items that no closed one hides, so
// what draws, scrolls, types into and selects the rows of a list does it with a Tree's too. Here is what tells one from another:
// which item is in each row, the tags that say what is selected, the symbols that open and close, and the menu's changes.

import type { DiagramNode, Value } from "../../../core/model/graph-shapes.ts";
import { deepestAt, displayedItems, endOfBranch, freeTag, hasChildren, storedTreeItems, treeItemsFrom, withoutItem } from "../../../core/model/tree-items.ts";
import type { TreeItem } from "../../../core/model/tree-items.ts";

type TreeState = Readonly<Record<string, Value>>;
/** What `config.list` changes to: a key undefined is taken out. */
export type TreeChange = Record<string, Value>;

const NEW_ITEM: TreeItem = { text: "", cells: [], tag: "", indent: 0, childOnly: false, isDisabled: false, symbol: 0 };

const stateOf = (node: DiagramNode): TreeState => (node.config?.list ?? {}) as TreeState;
export const itemsOf = (node: DiagramNode): TreeItem[] => treeItemsFrom(stateOf(node).items);
const closedOf = (node: DiagramNode): Set<string> => new Set((stateOf(node).closed ?? []) as string[]);

/** An item in its row: its place among all of them, the symbol beside it, and the levels at which something follows it. */
export interface TreeRow { item: TreeItem; place: number; symbol: "open" | "closed" | null; levelsGoingOn: ReadonlySet<number> }

const NO_SYMBOL_TYPE = 0;
const DEFAULT_SYMBOL_TYPE = 4;
export const symbolTypeOf = (node: DiagramNode): number => Number(stateOf(node)["symbol-type"] ?? DEFAULT_SYMBOL_TYPE);
export const showsSymbolsAtRoot = (node: DiagramNode): boolean => stateOf(node)["symbol-at-root"] !== false;
export const linesVisibilityOf = (node: DiagramNode): number => Number(stateOf(node)["hierarchy-lines"] ?? 0);
export const selectsParents = (node: DiagramNode): boolean => stateOf(node)["selects-parents"] !== false;
/** Whether only items inside the same one are selected together (Limit Multiselect to Siblings). */
export const isSiblingsOnly = (node: DiagramNode): boolean => stateOf(node)["siblings-only"] !== false;
export const isEmptyTree = (node: DiagramNode): boolean => itemsOf(node).length === 0;
export const itemInRow = (node: DiagramNode, row: number | undefined): TreeItem | undefined => (row === undefined ? undefined : treeRows(node)[row]?.item);

export function treeRows(node: DiagramNode): TreeRow[] {
  const [items, closed] = [itemsOf(node), closedOf(node)];
  const showsSymbols = symbolTypeOf(node) !== NO_SYMBOL_TYPE;
  // From the last row up: a level goes on past a row until an item further out ends it.
  const goingOn = new Set<number>();
  return displayedItems(items, closed).reverse().map((place): TreeRow => {
    const item = items[place];
    for (const level of goingOn) if (level > item.indent) goingOn.delete(level);
    const levelsGoingOn = new Set(goingOn);
    goingOn.add(item.indent);
    const isOpenable = hasChildren(items, place) && showsSymbols && (item.indent > 0 || showsSymbolsAtRoot(node));
    return { item, place, symbol: isOpenable ? (closed.has(item.tag) ? "closed" : "open") : null, levelsGoingOn };
  }).reverse();
}

// ——— Where the symbols and the hierarchy lines go, measured to the pixel (2026-12-31-tree-look.md §1) ———

const INDENT_STEP = 16;
/** From the left of the column: the middle of the symbol of an item at the root, and where its text's box starts. */
const SYMBOL_MIDDLE = { x: 10, y: 8 };
const TEXT_LEFT = 34;
const SYMBOL_HALF = 4;
/** A line goes on this far past the middle of the symbol's column, or past the symbol. */
const LINE_LENGTH = 14;
/** Hierarchy Lines Visible: Visible and Default draw the same. */
const HIDDEN_LINES = 1;

const middleOf = (level: number) => SYMBOL_MIDDLE.x + level * INDENT_STEP;

/** What is drawn before the text of a row: how wide it is, the symbol, its box's left, and the lines, a path. */
export interface TreeMargin { width: number; symbol: TreeRow["symbol"]; symbolLeft: number; lines: string }

export function treeMargin(node: DiagramNode, rows: readonly TreeRow[], row: number, rowHeight: number): TreeMargin {
  const { item: { indent }, symbol } = rows[row];
  const showsLines = linesVisibilityOf(node) !== HIDDEN_LINES;
  return { width: TEXT_LEFT + indent * INDENT_STEP, symbol, symbolLeft: middleOf(indent) - SYMBOL_HALF, lines: showsLines ? linesOf(rows, row, rowHeight) : "" };
}

/** The lines of a row: across to its text, and down at each level with an item after it. */
function linesOf(rows: readonly TreeRow[], row: number, rowHeight: number): string {
  const { item: { indent }, symbol, levelsGoingOn } = rows[row];
  const { y } = SYMBOL_MIDDLE;
  const beyondSymbol = symbol ? SYMBOL_HALF + 1 : 0;
  const down = (level: number, from: number, to: number) => (to > from ? `M${middleOf(level)} ${from}V${to}` : "");
  const isFirstAtRoot = indent === 0 && row === 0;
  const outer = Array.from({ length: indent }, (_, level) => (levelsGoingOn.has(level) ? down(level, 0, rowHeight) : ""));
  const above = isFirstAtRoot ? "" : down(indent, 0, y - beyondSymbol);
  const below = levelsGoingOn.has(indent) ? down(indent, y + beyondSymbol, rowHeight) : "";
  const toChildren = (rows[row + 1]?.item.indent ?? 0) > indent ? down(indent + 1, y + 1, rowHeight) : "";
  const across = `M${middleOf(indent) + beyondSymbol + 1} ${y}h${LINE_LENGTH}`;
  return [...outer, above, below, toChildren, across].join("");
}

/** The rows of the tags `held`; one that is not in the Tree, or that a closed item hides, has none. */
export function rowsOfTags(node: DiagramNode, held: Value | undefined): number[] {
  const tags = (Array.isArray(held) ? held : [held ?? ""]) as string[];
  const rowOf = new Map(treeRows(node).map(({ item }, row) => [item.tag, row]));
  return tags.flatMap((tag) => rowOf.get(tag) ?? []);
}
/** The value that says the `rows` selected: their tags, or one, "" for none. */
export function tagsOfRows(node: DiagramNode, rows: readonly number[], isArray: boolean): Value {
  const shown = treeRows(node);
  const tags = rows.map((row) => shown[row].item.tag);
  return isArray ? tags : tags[0] ?? "";
}

/** The rows nobody selects: the disabled ones and, without Allow Selection of Parent Items, all but the ones that take no children (measured: an item with none yet is a parent too). */
export const unselectableRows = (node: DiagramNode): number[] => {
  const refusesParents = !selectsParents(node);
  return treeRows(node).flatMap(({ item }, row) => (item.isDisabled || (refusesParents && !item.childOnly) ? [row] : []));
};
export const disabledRows = (node: DiagramNode): number[] => treeRows(node).flatMap(({ item }, row) => (item.isDisabled ? [row] : []));

/** The first row and column shown: of an item a closed one hides, the row it is under. */
export function firstTreeCell(node: DiagramNode): { row: number; column: number } {
  const [tag, column] = (stateOf(node)["top-item"] ?? ["", 0]) as [string, number];
  const place = Math.max(0, itemsOf(node).findIndex((item) => item.tag === tag));
  return { row: Math.max(0, treeRows(node).findLastIndex((row) => row.place <= place)), column };
}
export const topItemAt = (node: DiagramNode, row: number, column: number): Value => {
  const tag = treeRows(node)[row]?.item.tag;
  return tag !== undefined && (row || column) ? [tag, column] : undefined;
};

/** The change that leaves these items, with what is said of the ones that are gone taken out. */
const withItems = (node: DiagramNode, items: TreeItem[]): TreeChange => {
  const tags = new Set(items.map(({ tag }) => tag));
  const closed = [...closedOf(node)].filter((tag) => tags.has(tag));
  return { items: items.length ? storedTreeItems(items) : undefined, closed: closed.length ? closed : undefined };
};

const added = (items: TreeItem[], place: number, item: Partial<TreeItem>): TreeItem[] => {
  const text = item.text ?? "";
  return [...items.slice(0, place), { ...NEW_ITEM, ...item, tag: freeTag(new Set(items.map(({ tag }) => tag)), item.tag ?? "", text) }, ...items.slice(place)];
};

/** `items` with `text` as the text of the one at `place`, which is its tag from then on (measured: even when the tag was another). */
function renamed(items: TreeItem[], place: number, text: string): TreeItem[] {
  const others = new Set(items.filter((_, at) => at !== place).map(({ tag }) => tag));
  return items.map((item, at) => (at === place ? { ...item, text, tag: freeTag(others, "", text) } : item));
}

const withCellText = (item: TreeItem, column: number, text: string): TreeItem => ({ ...item, cells: Array.from({ length: Math.max(column, item.cells.length) }, (_, at) => (at === column - 1 ? text : item.cells[at] ?? "")) });

/** What typing `text` in the column of a row leaves: past the last row, new items at the root, as many as it takes. */
export function typedInRow(node: DiagramNode, row: number, column: number, text: string): TreeChange {
  const rows = treeRows(node);
  let items = itemsOf(node);
  for (let missing = row + 1 - rows.length; missing > 0; missing--) items = added(items, items.length, {});
  const place = rows[row]?.place ?? items.length - 1;
  if (column > 0) return withItems(node, items.map((item, at) => (at === place ? withCellText(item, column, text) : item)));
  const typed = renamed(items, place, text);
  const [before, after] = [items[place].tag, typed[place].tag];
  const change = withItems(node, typed);
  // A closed item stays closed under its new tag.
  return closedOf(node).has(before) ? { ...change, closed: [...((change.closed ?? []) as string[]), after] } : change;
}

/** What Shift+Return leaves after `row`: a new item at the root, whatever the level of that one, so the deeper ones that follow are its children (measured). */
export function insertedAfterRow(node: DiagramNode, row: number): TreeChange {
  const [rows, items] = [treeRows(node), itemsOf(node)];
  return withItems(node, added(items, rows[row + 1]?.place ?? items.length, {}));
}

/** The change that opens or closes the item in `row`. */
export function toggledRow(node: DiagramNode, row: number): TreeChange {
  const { item } = treeRows(node)[row];
  const closed = closedOf(node);
  if (!closed.delete(item.tag)) closed.add(item.tag);
  return { closed: closed.size ? [...closed] : undefined };
}
export const isOpenableRow = (node: DiagramNode, row: number): boolean => { const at = treeRows(node)[row]; return !!at && hasChildren(itemsOf(node), at.place); };
export const isClosedRow = (node: DiagramNode, row: number): boolean => closedOf(node).has(treeRows(node)[row]?.item.tag);
/** The tag of the item that the one of `tag` is in, or undefined at the root. */
export function parentTagOf(node: DiagramNode, tag: string): string | undefined {
  const items = itemsOf(node);
  const place = items.findIndex((item) => item.tag === tag);
  return items.slice(0, Math.max(0, place)).findLast((item) => item.indent < items[place].indent)?.tag;
}
/** The tags of the items inside the same one as `tag`, itself too. */
export function siblingsOf(node: DiagramNode, tag: string): Set<string> {
  const parents: (string | undefined)[] = [];
  const parentOf = new Map(itemsOf(node).map(({ tag: own, indent }) => { parents[indent + 1] = own; return [own, parents[indent]]; }));
  return new Set([...parentOf.keys()].filter((other) => parentOf.has(tag) && parentOf.get(other) === parentOf.get(tag)));
}

/** Every item closed, the ones with nothing inside too (measured), or all of them open. */
export const openedAll = (node: DiagramNode, isOpen: boolean): TreeChange => ({ closed: isOpen || isEmptyTree(node) ? undefined : itemsOf(node).map(({ tag }) => tag) });

/** What the menu does to the item in a row. */
export type TreeEdit = "insert-before" | "delete-item" | "indent-item" | "outdent-item" | "child-only" | "disable-item" | "delete-all";

/** The items that `edit` leaves, or null when it cannot be done there. */
function itemsAfter(node: DiagramNode, edit: TreeEdit, row: number | undefined): TreeItem[] | null {
  const items = itemsOf(node);
  if (edit === "delete-all") return items.length ? [] : null;
  const place = row === undefined ? undefined : treeRows(node)[row]?.place;
  if (place === undefined) return null;
  const { indent, childOnly, isDisabled } = items[place];
  const end = endOfBranch(items, place);
  const changed = (change: Partial<TreeItem>) => items.map((item, at) => (at === place ? { ...item, ...change } : item));
  const moved = (by: number) => items.map((item, at) => (at >= place && at < end ? { ...item, indent: item.indent + by } : item));
  // Moved out, an item takes the ones after it at its level as its children: one that takes none stays (measured).
  const wouldTakeChildren = childOnly && items[end]?.indent === indent;
  const edited: Readonly<Record<Exclude<TreeEdit, "delete-all">, () => TreeItem[] | null>> = {
    "insert-before": () => added(items, place, { indent }),
    "delete-item": () => withoutItem(items, place, { withChildren: true }),
    "indent-item": () => (indent < deepestAt(items, place) ? moved(1) : null),
    "outdent-item": () => (indent > 0 && !wouldTakeChildren ? moved(-1) : null),
    "child-only": () => (hasChildren(items, place) ? null : changed({ childOnly: !childOnly })),
    "disable-item": () => changed({ isDisabled: !isDisabled }),
  };
  return edited[edit]();
}

export const canEditTree = (node: DiagramNode, edit: TreeEdit, row: number | undefined): boolean => itemsAfter(node, edit, row) !== null;

/** What `edit` leaves, or null when it cannot be done there. */
export function editedTree(node: DiagramNode, edit: TreeEdit, row: number | undefined): TreeChange | null {
  const items = itemsAfter(node, edit, row);
  return items && withItems(node, items);
}
