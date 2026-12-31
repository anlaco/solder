// The rows that only a Tree's right-click menu has (DT-187), as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-31-tree-look.md §3 and §4): what each does, its tick and when it is greyed. The ones it shares
// with the lists are list-menus.ts's, which asks here first.

import type { DiagramNode } from "../../../core/model/graph-shapes.ts";
import type { Cell } from "./list-panel.ts";
import { canEditTree, editedTree, isEmptyTree, itemInRow, openedAll, showsSymbolsAtRoot, symbolTypeOf, linesVisibilityOf, selectsParents, isSiblingsOnly } from "./tree-panel.ts";
import type { TreeChange, TreeEdit } from "./tree-panel.ts";

/** The rows that change the item under the click, or all of them. */
const EDITS: Readonly<Record<string, TreeEdit>> = {
  "indent-item": "indent-item", "outdent-item": "outdent-item", "delete-item": "delete-item", "delete-all-items": "delete-all",
  "insert-item-before": "insert-before", "disable-item": "disable-item", "child-only-item": "child-only",
};
/** Greyed when the Tree has no items. */
const OF_ITEMS = ["edit-items", "delete-all-items", "open-all-items", "close-all-items"];

const HIERARCHY = "visible-items.hierarchy-line-visibility";
const LINES_VISIBILITY = ["visible", "invisible", "default"];
const SYMBOL_TYPE = "expand-contract-symbol-type";
const SYMBOL_TYPES = ["none", "labview", "mac-os", "windows", "default"];
const SYMBOL_AT_ROOT = `${SYMBOL_TYPE}.show-at-indent-level-0`;
const SIBLINGS_ONLY = "selection-mode.limit-multiselect-to-siblings";
const PARENT_ITEMS = "selection-mode.allow-selection-of-parent-items";

/** The ticked rows, without the menu's prefix; the last ones are LabVIEW's defaults where Solder has no choice yet. */
export function treeMarks(node: DiagramNode, place: Cell | undefined): string[] {
  const item = itemInRow(node, place?.row);
  return [
    `${HIERARCHY}.${LINES_VISIBILITY[linesVisibilityOf(node)]}`, `${SYMBOL_TYPE}.${SYMBOL_TYPES[symbolTypeOf(node)]}`,
    ...(showsSymbolsAtRoot(node) ? [SYMBOL_AT_ROOT] : []), ...(selectsParents(node) ? [PARENT_ITEMS] : []), ...(isSiblingsOnly(node) ? [SIBLINGS_ONLY] : []), ...(item?.childOnly ? ["child-only-item"] : []),
    "visible-items.symbols",
  ];
}

/** The rows greyed: what cannot be done to the item under the click, or to a Tree with none. */
export function treeGreyed(node: DiagramNode, place: Cell | undefined): string[] {
  const refused = Object.entries(EDITS).filter(([, edit]) => !canEditTree(node, edit, place?.row)).map(([name]) => name);
  return [...refused, ...(itemInRow(node, place?.row) ? [] : ["item-symbol"]), ...(isEmptyTree(node) ? OF_ITEMS : [])];
}

/** The rows whose words change: a disabled item, or no item, has Enable Item (measured). */
export const treeLabels = (node: DiagramNode, place: Cell | undefined): [string, string][] => (itemInRow(node, place?.row)?.isDisabled === false ? [] : [["disable-item", "Enable Item"]]);

/** What the row `name` changes of `config.list`, or null when it is not one of these. */
export function treeMenuChange(node: DiagramNode, name: string, place: Cell | undefined): TreeChange | null {
  if (Object.hasOwn(EDITS, name)) return editedTree(node, EDITS[name], place?.row);
  if (name === "open-all-items" || name === "close-all-items") return openedAll(node, name === "open-all-items");
  if (name === SYMBOL_AT_ROOT) return { "symbol-at-root": showsSymbolsAtRoot(node) ? false : undefined };
  if (name === PARENT_ITEMS) return { "selects-parents": selectsParents(node) ? false : undefined };
  if (name === SIBLINGS_ONLY) return { "siblings-only": isSiblingsOnly(node) ? false : undefined };
  const [submenu, choice] = [name.slice(0, name.lastIndexOf(".")), name.slice(name.lastIndexOf(".") + 1)];
  if (submenu === HIERARCHY) return { "hierarchy-lines": LINES_VISIBILITY.indexOf(choice) || undefined };
  if (submenu === SYMBOL_TYPE) return { "symbol-type": choice === "default" ? undefined : SYMBOL_TYPES.indexOf(choice) };
  return null;
}
