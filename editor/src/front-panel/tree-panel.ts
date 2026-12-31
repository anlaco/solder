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

/** An item in its row: its place among all of them, and the symbol beside it. */
export interface TreeRow { item: TreeItem; place: number; symbol: "open" | "closed" | null }

const NO_SYMBOL_TYPE = 0;

export function treeRows(node: DiagramNode): TreeRow[] {
  const [items, closed, state] = [itemsOf(node), closedOf(node), stateOf(node)];
  const showsSymbols = state["symbol-type"] !== NO_SYMBOL_TYPE;
  return displayedItems(items, closed).map((place) => {
    const item = items[place];
    const isOpenable = hasChildren(items, place) && showsSymbols && (item.indent > 0 || state["symbol-at-root"] !== false);
    return { item, place, symbol: isOpenable ? (closed.has(item.tag) ? "closed" : "open") : null };
  });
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

/** The rows nobody selects: the disabled ones and, when the Tree says so, those with children. */
export const unselectableRows = (node: DiagramNode): number[] => {
  const items = itemsOf(node);
  const refusesParents = stateOf(node)["selects-parents"] === false;
  return treeRows(node).flatMap(({ item, place }, row) => (item.isDisabled || (refusesParents && hasChildren(items, place)) ? [row] : []));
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

/** What typing `text` in the column of a row leaves: past the last row, new items at the root, as many as it takes. */
export function typedInRow(node: DiagramNode, row: number, column: number, text: string): TreeChange {
  const rows = treeRows(node);
  const inColumn = (item: TreeItem): TreeItem => (column === 0 ? { ...item, text } : { ...item, cells: Array.from({ length: Math.max(column, item.cells.length) }, (_, at) => (at === column - 1 ? text : item.cells[at] ?? "")) });
  let items = itemsOf(node);
  if (row < rows.length) return withItems(node, items.map((item, place) => (place === rows[row].place ? inColumn(item) : item)));
  for (let missing = row - rows.length; missing > 0; missing--) items = added(items, items.length, {});
  return withItems(node, added(items, items.length, inColumn(NEW_ITEM)));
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
/** The row of the parent of the item in `row`, or the same one at the root. */
export const parentRow = (node: DiagramNode, row: number): number => {
  const rows = treeRows(node);
  return Math.max(rows.findLastIndex(({ item }, at) => at < row && item.indent < rows[row].item.indent), rows[row].item.indent ? 0 : row);
};

/** Every item with children closed, or all of them open. */
export function openedAll(node: DiagramNode, isOpen: boolean): TreeChange {
  const items = itemsOf(node);
  return { closed: isOpen ? undefined : items.flatMap(({ tag }, place) => (hasChildren(items, place) ? [tag] : [])) };
}

/** What the menu does to the item in a row. */
export type TreeEdit = "insert-before" | "insert-after" | "insert-child" | "delete-item" | "indent-item" | "outdent-item" | "child-only" | "disable-item" | "delete-all";

/** What `edit` leaves, or null when it cannot be done there. */
export function editedTree(node: DiagramNode, edit: TreeEdit, row: number): TreeChange | null {
  const items = itemsOf(node);
  if (edit === "delete-all") return items.length ? withItems(node, []) : null;
  const place = treeRows(node)[row]?.place;
  if (place === undefined) return null;
  const { indent, childOnly, isDisabled } = items[place];
  const end = endOfBranch(items, place);
  const changed = (change: Partial<TreeItem>) => items.map((item, at) => (at === place ? { ...item, ...change } : item));
  const moved = (by: number) => items.map((item, at) => (at >= place && at < end ? { ...item, indent: item.indent + by } : item));
  const edited: Readonly<Record<Exclude<TreeEdit, "delete-all">, () => TreeItem[] | null>> = {
    "insert-before": () => added(items, place, { indent }),
    "insert-after": () => added(items, end, { indent }),
    "insert-child": () => (childOnly ? null : added(items, place + 1, { indent: indent + 1 })),
    "delete-item": () => withoutItem(items, place, { withChildren: false }),
    "indent-item": () => (indent < deepestAt(items, place) ? moved(1) : null),
    "outdent-item": () => (indent > 0 ? moved(-1) : null),
    "child-only": () => (hasChildren(items, place) ? null : changed({ childOnly: !childOnly })),
    "disable-item": () => changed({ isDisabled: !isDisabled }),
  };
  const left = edited[edit]();
  return left && withItems(node, left);
}
