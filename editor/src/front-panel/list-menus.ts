// The right-click menus of a Listbox, a Multicolumn Listbox, a Table (DT-186) and a Tree (DT-187), on the panel and on their terminals, as measured in LabVIEW
// 2026 Q3 (labview-captures/reports/2026-12-31-panel-lists.md, part 1). The rows come from the inventory; here are what each one does, its
// tick and which are greyed.

import { setCurrentValue } from "../../../core/model/control-values.ts";
import type { DiagramNode, Graph, NodeId, Value } from "../../../core/model/graph-shapes.ts";
import { ARRAY_OF_TAGS, ARRAY_SELECTION, NO_ROW, SCALAR_SELECTION, SCALAR_TAG, SELECTION_MODE, listClassOf, takesSeveralRows } from "../../../core/model/list-controls.ts";
import type { ListClass } from "../../../core/model/list-controls.ts";
import { withChange } from "./list-editing.ts";
import type { PanelState } from "./list-editing.ts";
import { changedRows, disabledItemsOf, hasArrayValue, isListPanelObject, isTree, rowsOf, selectionModeOf, visibleParts, withListState } from "./list-panel.ts";
import type { Cell } from "./list-panel.ts";
import { treeGreyed, treeLabels, treeMarks, treeMenuChange } from "./tree-menus.ts";

const MENU_OF_CLASS: Readonly<Record<ListClass, string>> = { ListBox: "context.listbox", MulticolumnListbox: "context.multicolumn-listbox", Table: "context.table", TreeControl: "context.tree" };
const MENUS = new Set(Object.values(MENU_OF_CLASS));
export const LIST_TERMINAL_MENU = "context.list-terminal";
export const LIST_MENUS = MENUS;
export const isListMenu = (root: string | undefined): boolean => root !== undefined && MENUS.has(root);

/** The menu of the panel object `node`, or null when it is no list. */
export const panelMenuRoot = (node: DiagramNode): string | null => {
  const listClass = listClassOf(node.tipo);
  return listClass ? MENU_OF_CLASS[listClass] : null;
};

interface MenuState extends PanelState { menu: { raiz: string; nodo: NodeId; place?: Cell } | null }

/** The rows of Visible Items that show and hide a part, with its key in `config.list` and its name in `visibleParts`. */
const PARTS: Readonly<Record<string, { key: string; part: keyof ReturnType<typeof visibleParts> }>> = {
  "vertical-scrollbar": { key: "vertical-scrollbar-visible", part: "verticalBar" },
  "horizontal-scrollbar": { key: "horizontal-scrollbar-visible", part: "horizontalBar" },
  "row-headers": { key: "row-headers-visible", part: "rowHeaders" },
  "column-headers": { key: "column-headers-visible", part: "columnHeaders" },
  "column-header": { key: "column-headers-visible", part: "columnHeaders" },
  "vertical-lines": { key: "vertical-lines-visible", part: "verticalLines" },
  "horizontal-lines": { key: "horizontal-lines-visible", part: "horizontalLines" },
};

const MODES: Readonly<Record<string, number>> = {
  "0-or-1-item": SELECTION_MODE.zeroOrOne, "1-item": SELECTION_MODE.one, "0-or-more-items": SELECTION_MODE.zeroOrMore, "1-or-more-items": SELECTION_MODE.oneOrMore,
};

type RowsChange = Parameters<typeof changedRows>[1];
const ROW_CHANGES: Readonly<Record<string, RowsChange>> = {
  "insert-row-before": "insert-row", "delete-row": "delete-row", "insert-column-before": "insert-column", "delete-column": "delete-column", "delete-all-rows": "delete-all", "empty-table": "delete-all",
};
const isOfColumns = (change: RowsChange) => change.endsWith("column");

const nodeOfMenu = (d: MenuState): DiagramNode | undefined => d.g.nodos.find((node) => node.id === d.menu?.nodo);
const lastOf = (id: string) => id.slice(id.lastIndexOf(".") + 1);
const isShown = (node: DiagramNode, name: string) => visibleParts(node)[PARTS[name].part];
const entireRows = (node: DiagramNode) => !!(node.config?.list as Record<string, unknown> | undefined)?.["entire-rows"];

/** The ticked rows, with the root's prefix: what shows, how rows are selected, and LabVIEW's default where Solder has no choice yet. */
export function menuMarks(menu: MenuState["menu"], node: DiagramNode | undefined): string[] {
  if (!menu || !node || !isListMenu(menu.raiz)) return [];
  const listClass = listClassOf(node.tipo);
  const parts = Object.keys(PARTS).filter((name) => name !== (listClass === "ListBox" ? "column-headers" : "column-header") && isShown(node, name)).map((name) => `visible-items.${name}`);
  const always = listClass === "Table" ? ["selection-scrolling", "advanced.show-selection"] : [];
  const selection = listClass === "Table" ? [] : [
    `selection-mode.${Object.keys(MODES).find((name) => MODES[name] === selectionModeOf(node))}`, `selection-mode.data-type.${hasArrayValue(node) ? "array" : "scalar"}`,
    ...(entireRows(node) ? ["selection-mode.highlight-entire-row"] : []), ...(!isTree(node) && menu.place && disabledItemsOf(node).includes(menu.place.row) ? ["disable-item"] : []),
  ];
  return ["visible-items.label", ...parts, ...always, ...selection, ...(isTree(node) ? treeMarks(node, menu.place) : [])].map((name) => `${menu.raiz}.${name}`);
}

/** How an indicator words two rows, and what needs a row or a column under the click and has none. */
export function menuVariants(d: MenuState, node: DiagramNode) {
  const { raiz, place } = d.menu!;
  const row = (name: string) => `${raiz}.${name}`;
  const prefix = raiz === MENU_OF_CLASS.Table ? "data-operations." : "";
  const rows = rowsOf(node, d.valores);
  const onRow = place !== undefined && place.row > NO_ROW && place.row < rows.length;
  const onColumn = place !== undefined && place.column > NO_ROW && rows.some((texts) => place.column < texts.length);
  const greyed = isTree(node) ? treeGreyed(node, place) : [
    ...(onRow ? [] : ["disable-item", `${prefix}insert-row-before`, `${prefix}delete-row`]),
    ...(onColumn ? [] : [`${prefix}insert-column-before`, `${prefix}delete-column`]),
    ...(rows.length ? [] : ["delete-all-rows", "data-operations.empty-table"]),
  ];
  return {
    desactivados: new Set(greyed.map(row)),
    rotulos: new Map([
      ...(node.tipo.endsWith("-indicator") ? [[row("change-to-indicator"), "Change to Control"], [row("advanced.hide-control"), "Hide Indicator"]] as [string, string][] : []),
      ...(isTree(node) ? treeLabels(node, place) : []).map(([name, label]): [string, string] => [row(name), label]),
    ]),
  };
}

/** The rows of the terminal's menu: the palette of what its wire carries, and an indicator's own words (measured on the controls). */
export function terminalMenuVariants(node: DiagramNode) {
  const row = (name: string) => `${LIST_TERMINAL_MENU}.${name}`;
  const isTable = listClassOf(node.tipo) === "Table";
  const hidden = isTable ? ["numeric-palette", "change-to-array"] : hasArrayValue(node) ? [] : ["array-palette"];
  return {
    ocultos: new Set(hidden.map(row)),
    rotulos: new Map(node.tipo.endsWith("-indicator") ? [[row("find-control"), "Find Indicator"], [row("hide-control"), "Hide Indicator"], [row("change-to-indicator"), "Change to Control"]] : []),
    ...(isTable ? { separadores: new Map([[row("array-palette"), true]]) } : {}),
  };
}

/** The list `node` with its value as an array of rows or as one: what it held is lost (measured). */
function withDataType(d: MenuState, node: DiagramNode, isArray: boolean): MenuState {
  if (hasArrayValue(node) === isArray) return d;
  const [array, scalar] = isTree(node) ? [ARRAY_OF_TAGS, SCALAR_TAG] : [ARRAY_SELECTION, SCALAR_SELECTION];
  const value: Value = isArray ? [] : isTree(node) ? "" : 0;
  const { value: _default, ...config } = node.config ?? {};
  const mode = !isArray && takesSeveralRows(selectionModeOf(node)) ? { "selection-mode": undefined } : {};
  const typed = withListState({ ...node, config: { ...config, value, type: isArray ? array : scalar } }, mode);
  const { [node.id]: _shown, ...valores } = d.valores ?? {};
  return { ...d, g: setCurrentValue(replaced(d.g, typed), node.id, value), valores };
}

const replaced = (g: Graph, node: DiagramNode): Graph => ({ ...g, nodos: g.nodos.map((candidate) => (candidate.id === node.id ? node : candidate)) });

/** The mode of a new one, which is not kept: 1 Item, and 0 or 1 Item for a Tree (measured). */
const newMode = (node: DiagramNode): number => (isTree(node) ? SELECTION_MODE.zeroOrOne : SELECTION_MODE.one);

/** The list with the selection mode `mode`: one that takes several rows needs an array (measured). */
function withMode(d: MenuState, node: DiagramNode, mode: number): MenuState {
  const typed = takesSeveralRows(mode) ? withDataType(d, node, true) : d;
  return { ...typed, g: replaced(typed.g, withListState(typed.g.nodos.find(({ id }) => id === node.id)!, { "selection-mode": mode === newMode(node) ? undefined : mode })) };
}

/** What the row `id` does to the list the menu is of, or null when it is not one of these. */
export function menuCommand<State extends MenuState>(d: State, id: string): State | null {
  const node = isListMenu(d.menu?.raiz) ? nodeOfMenu(d) : undefined;
  if (!node || !isListPanelObject(node) || !id.startsWith(`${d.menu!.raiz}.`)) return null;
  const changed = change(d, node, id.slice(d.menu!.raiz.length + 1), d.menu!.place);
  return changed && ({ ...changed, menu: null } as State);
}

function change(d: MenuState, node: DiagramNode, row: string, place: Cell | undefined): MenuState | null {
  const name = lastOf(row);
  const withState = (changes: Record<string, Value>): MenuState => ({ ...d, g: replaced(d.g, withListState(node, changes)) });
  const ofTree = isTree(node) ? treeMenuChange(node, row, place) : null;
  if (ofTree) return withState(ofTree);
  if (row.startsWith("visible-items.") && Object.hasOwn(PARTS, name)) return withState({ [PARTS[name].key]: !isShown(node, name) });
  if (row.startsWith("selection-mode.data-type.")) return withDataType(d, node, name === "array");
  if (row === "selection-mode.highlight-entire-row") return withState({ "entire-rows": entireRows(node) ? undefined : true });
  if (row.startsWith("selection-mode.") && Object.hasOwn(MODES, name)) return withMode(d, node, MODES[name]);
  if (row === "disable-item" && place && !isTree(node)) {
    const disabled = disabledItemsOf(node);
    const next = disabled.includes(place.row) ? disabled.filter((item) => item !== place.row) : [...disabled, place.row].sort((one, other) => one - other);
    return withState({ "disabled-items": next.length ? next : undefined });
  }
  const rowsChange = Object.hasOwn(ROW_CHANGES, name) ? ROW_CHANGES[name] : undefined;
  if (!rowsChange || (rowsChange !== "delete-all" && !place)) return null;
  return withChange(d, node.id, changedRows(node, rowsChange, place ? (isOfColumns(rowsChange) ? place.column : place.row) : 0, d.valores));
}
