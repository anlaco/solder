// The items of a Tree (DT-187), in the order in which they show: each says how far in it is, and an item's children are those
// after it that are further in. A Tree's value is the tag of the one selected, or the tags. Measured in LabVIEW 2026 Q3:
// labview-captures/reports/2026-12-31-tree-methods.md. What a program does to them is the runtime library's
// (native/solder-library/src/tree_items.rs), with the rules of this module, which the editor uses.

import type { DataType } from "./types.ts";
import type { Value } from "./graph-shapes.ts";

export interface TreeItem {
  text: string;
  /** The texts of the columns after the first. */
  cells: readonly string[];
  tag: string;
  indent: number;
  childOnly: boolean;
  isDisabled: boolean;
  /** Item symbol 0 is none. */
  symbol: number;
}

/** An item in a module's memory and in `config.list.items`: its fields in this order, which tree_items.rs reads. */
export const TREE_ITEMS: DataType = {
  array: { cluster: [
    { name: "Text", type: "string" }, { name: "Cells", type: { array: "string" } }, { name: "Tag", type: "string" }, { name: "Indent", type: "i32" },
    { name: "Child Only", type: "boolean" }, { name: "Disabled", type: "boolean" }, { name: "Symbol", type: "i32" },
  ] },
} as DataType;

type StoredItem = [text: string, cells: string[], tag: string, indent: number, childOnly: boolean, isDisabled: boolean, symbol: number];

export const treeItemsFrom = (stored: Value | undefined): TreeItem[] =>
  ((stored ?? []) as unknown as StoredItem[]).map(([text, cells, tag, indent, childOnly, isDisabled, symbol]) => ({ text, cells, tag, indent, childOnly: !!childOnly, isDisabled: !!isDisabled, symbol }));

export const storedTreeItems = (items: readonly TreeItem[]): Value =>
  items.map(({ text, cells, tag, indent, childOnly, isDisabled, symbol }) => [text, [...cells], tag, indent, childOnly, isDisabled, symbol]) as unknown as Value;

/** An item as the .ovi holds it: what is not said is of a new one, whose tag is its text. */
interface FileItem { text: string; cells?: string[]; tag?: string; indent?: number; "child-only"?: true; disabled?: true; symbol?: number }

export const treeItemsToFile = (stored: Value | undefined): FileItem[] =>
  treeItemsFrom(stored).map(({ text, cells, tag, indent, childOnly, isDisabled, symbol }) => ({
    text, ...(cells.length && { cells: [...cells] }), ...(tag !== text && { tag }), ...(indent && { indent }), ...(childOnly && { "child-only": true as const }), ...(isDisabled && { disabled: true as const }), ...(symbol && { symbol }),
  }));

/** The items a file says, with tags of their own and no child further in than under the one before: a file may be written by hand. */
export function treeItemsFromFile(items: readonly FileItem[]): Value {
  const taken = new Set<string>();
  let deepest = 0;
  return storedTreeItems(items.map(({ text, cells = [], tag, indent = 0, "child-only": childOnly = false, disabled = false, symbol = 0 }) => {
    const own = freeTag(taken, tag ?? "", text);
    taken.add(own);
    const place = Math.max(0, Math.min(indent, deepest));
    deepest = place + (childOnly ? 0 : 1);
    return { text, cells, tag: own, indent: place, childOnly: !!childOnly, isDisabled: !!disabled, symbol };
  }));
}

/** The tag of a new item: the one asked for, or else its text; a taken one, or none, takes the first "_n" that is free (measured). */
export function freeTag(taken: ReadonlySet<string>, asked: string, text: string): string {
  const base = asked || text;
  if (base && !taken.has(base)) return base;
  let number = 1;
  while (taken.has(`${base}_${number}`)) number++;
  return `${base}_${number}`;
}

/** The place after the last item under the one at `place`. */
export function endOfBranch(items: readonly TreeItem[], place: number): number {
  let end = place + 1;
  while (end < items.length && items[end].indent > items[place].indent) end++;
  return end;
}

export const hasChildren = (items: readonly TreeItem[], place: number): boolean => endOfBranch(items, place) > place + 1;

/** The places of the items that no closed one hides: LabVIEW's Displayed Items. */
export function displayedItems(items: readonly TreeItem[], closed: ReadonlySet<string>): number[] {
  const shown: number[] = [];
  for (let place = 0; place < items.length; place = closed.has(items[place].tag) ? endOfBranch(items, place) : place + 1) shown.push(place);
  return shown;
}

/** `items` without the one at `place`: its children go up to where it was, or go with it (measured). */
export function withoutItem(items: readonly TreeItem[], place: number, { withChildren }: { withChildren: boolean }): TreeItem[] {
  const end = endOfBranch(items, place);
  const children = withChildren ? [] : items.slice(place + 1, end).map((item) => ({ ...item, indent: item.indent - 1 }));
  return [...items.slice(0, place), ...children, ...items.slice(end)];
}

/** How far in the item at `place` may be: under the one before it, unless that one takes no children. */
export const deepestAt = (items: readonly TreeItem[], place: number): number => (place === 0 ? 0 : items[place - 1].indent + (items[place - 1].childOnly ? 0 : 1));
