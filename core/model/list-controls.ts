// The panel's lists and its table (DT-186): Listbox, Multicolumn Listbox and Table, and the Tree (DT-187), whose value is the
// tag of the item selected and whose items are tree-items.ts's. A Listbox's value is the row its
// operator selected, or the rows when its data type is an array; a Table's is its cells. Everything else they
// show —the items, the headers, which row is at the top— is state of the panel that a Property Node reads and writes:
// `config.list` holds what an OVI starts with, and what is left out is LabVIEW's default.
//
// Measured in LabVIEW 2026 Q3: labview-captures/reports/2026-12-31-panel-lists.md. A pure module, shared by the
// compiler, the runtime and the editor.

import { TREE_ITEMS } from "./tree-items.ts";
import type { DataType } from "./types.ts";
import type { DiagramNode, Value } from "./graph-shapes.ts";

/** What an object of these is: the class of its Property Node. */
export type ListClass = "ListBox" | "MulticolumnListbox" | "Table" | "TreeControl";

const CLASS_OF_BLOCK: Readonly<Record<string, ListClass>> = Object.freeze({
  "listbox-control": "ListBox",
  "listbox-indicator": "ListBox",
  "multicolumn-listbox-control": "MulticolumnListbox",
  "multicolumn-listbox-indicator": "MulticolumnListbox",
  "table-control": "Table",
  "table-indicator": "Table",
  "tree-control": "TreeControl",
  "tree-indicator": "TreeControl",
});

export const LIST_CLASSES: readonly ListClass[] = Object.values(CLASS_OF_BLOCK);
/** The class of the block `blockType`, or undefined when it is none of the lists. */
export const listClassOf = (blockType: string | undefined): ListClass | undefined => (blockType !== undefined && Object.hasOwn(CLASS_OF_BLOCK, blockType) ? CLASS_OF_BLOCK[blockType] : undefined);

export const isListPanelObject = (node: DiagramNode | undefined): boolean => listClassOf(node?.tipo) !== undefined;

/** Selection Mode's values (measured: its number, and the menu's order). */
export const SELECTION_MODE = Object.freeze({ zeroOrOne: 0, one: 1, zeroOrMore: 2, oneOrMore: 3 });

export const takesSeveralRows = (mode: number): boolean => mode >= SELECTION_MODE.zeroOrMore;

/** The types a list's value may have: the row selected, or every row selected. The mode does not say which, but a scalar takes only one row (measured). */
export const SCALAR_SELECTION: DataType = "i32";
export const ARRAY_SELECTION: DataType = { array: "i32" };

/** And a Tree's: the tag of the item selected, or every tag. */
export const SCALAR_TAG: DataType = "string";
export const ARRAY_OF_TAGS: DataType = { array: "string" };

/** The row of no selection, the row of the headers and every row, as LabVIEW counts them. */
export const NO_ROW = -1;

const STRINGS: DataType = { array: "string" };
const STRING_ROWS: DataType = { array: "string", dims: 2 };
const NUMBERS: DataType = { array: "i32" };
const cellOf = (type: "i32" | "u32"): DataType => ({ cluster: [{ name: "Row", type }, { name: "Column", type }] });

/** The expand and contract symbols, in LabVIEW's order. */
const SYMBOL_TYPE: DataType = { enum: ["None", "LabVIEW", "Mac OS", "Windows", "Default"] };
const LINES_VISIBILITY: DataType = { enum: ["Visible", "Invisible", "OS Default"] };
/** The item and the column at the top left of a Tree. */
const TREE_CELL: DataType = { cluster: [{ name: "Node", type: "string" }, { name: "Column", type: "i32" }] };

/** A property of a list that its Run keeps. */
export interface ListProperty {
  /** Its name in the catalog of properties. */
  name: string;
  /** Its number in the module (native/solder-library/src/panel_list.rs), after the ones every object has. */
  number: number;
  /** Its key in `config.list`; none for what an operator does, which is not saved, and for how many rows and columns show, which the size says. */
  key?: string;
  type: DataType;
  initial: Value;
  /** The operator changes it too: a window tells the Run. */
  operated?: true;
  /** It is made of others when it is read, and has no place of its own. */
  computed?: true;
}

const FIRST_NUMBER = 32;

/** Every property, whichever class has it. The place in the list is its number. */
const PROPERTIES: readonly Omit<ListProperty, "number">[] = [
  { name: "Item Names", key: "items", type: STRINGS, initial: [] },
  { name: "Item Symbols", key: "symbols", type: NUMBERS, initial: [] },
  { name: "Disabled Items", key: "disabled-items", type: NUMBERS, initial: [] },
  { name: "Selection Mode", key: "selection-mode", type: "i32", initial: SELECTION_MODE.one },
  { name: "Top Row", key: "top-row", type: "i32", initial: 0, operated: true },
  { name: "Number of Rows", type: "u32", initial: 0 },
  { name: "Number of Columns", type: "u32", initial: 0 },
  { name: "Column Header Strings[]", key: "column-headers", type: STRINGS, initial: [] },
  { name: "Row Header Strings[]", key: "row-headers", type: STRINGS, initial: [] },
  { name: "Column Header String", key: "column-header", type: "string", initial: "" },
  { name: "Top Left Visible Cell", key: "top-left", type: cellOf("u32"), initial: [0, 0], operated: true },
  { name: "Visible Items:Column Header Visible", key: "column-headers-visible", type: "boolean", initial: false },
  { name: "Visible Items:Column Headers Visible", key: "column-headers-visible", type: "boolean", initial: false },
  { name: "Visible Items:Row Headers Visible", key: "row-headers-visible", type: "boolean", initial: false },
  { name: "Visible Items:Vertical Scrollbar Visible", key: "vertical-scrollbar-visible", type: "boolean", initial: true },
  { name: "Visible Items:Horizontal Scrollbar Visible", key: "horizontal-scrollbar-visible", type: "boolean", initial: true },
  { name: "Visible Items:Symbols Visible", key: "symbols-visible", type: "boolean", initial: false },
  { name: "Visible Items:Horizontal Lines Visible", key: "horizontal-lines-visible", type: "boolean", initial: true },
  { name: "Visible Items:Vertical Lines Visible", key: "vertical-lines-visible", type: "boolean", initial: true },
  { name: "Index Values", key: "top-left", type: cellOf("u32"), initial: [0, 0], operated: true },
  { name: "Selection Start", type: cellOf("i32"), initial: [-3, -3], operated: true },
  { name: "Selection Size", type: cellOf("i32"), initial: [0, 0], operated: true },
  // Only a Tree's. The first two are no properties of LabVIEW's: they hold what the ones computed and the methods read and change.
  { name: "Items", key: "items", type: TREE_ITEMS, initial: [] },
  { name: "Closed Items", key: "closed", type: STRINGS, initial: [], operated: true },
  { name: "Active Item:Tag", type: "string", initial: "" },
  { name: "Active Cell:Active Column Number", type: "i32", initial: 0 },
  { name: "Visible Items:Hierarchy Lines Visible", key: "hierarchy-lines", type: LINES_VISIBILITY, initial: 0 },
  { name: "Expand/Contract Symbol:Symbol Type", key: "symbol-type", type: SYMBOL_TYPE, initial: 4 },
  { name: "Expand/Contract Symbol:Show Symbol at Root", key: "symbol-at-root", type: "boolean", initial: true },
  { name: "Allow Selection of Parent Items", key: "selects-parents", type: "boolean", initial: true },
  { name: "Select Entire Rows", key: "entire-rows", type: "boolean", initial: false },
  { name: "All Tags", type: STRINGS, initial: [], computed: true },
  { name: "Displayed Items", type: STRINGS, initial: [], computed: true },
  { name: "Active Item:Row Number", type: "i32", initial: 0, computed: true },
  { name: "Active Item:Open?", type: "boolean", initial: false, computed: true },
  { name: "Active Item:Disabled?", type: "boolean", initial: false, computed: true },
  { name: "Active Item:Child-Only?", type: "boolean", initial: false, computed: true },
  { name: "Active Item:Indent Level", type: "i32", initial: 0, computed: true },
  { name: "Active Item:Symbol Index", type: "i32", initial: 0, computed: true },
  { name: "Active Cell:String", type: "string", initial: "", computed: true },
  { name: "Sibling Multiselect", key: "siblings-only", type: "boolean", initial: true },
];

const NUMBERED: readonly ListProperty[] = PROPERTIES.map((property, place) => ({ ...property, number: FIRST_NUMBER + place }));

/** What a class has of its own: its properties by name, with what differs from the table above. */
const OF_CLASS: Readonly<Record<ListClass, Readonly<Record<string, Partial<ListProperty>>>>> = Object.freeze({
  ListBox: {
    "Item Names": {}, "Item Symbols": {}, "Disabled Items": {}, "Selection Mode": {}, "Top Row": {}, "Number of Rows": { initial: 9 }, "Column Header String": {},
    "Visible Items:Column Header Visible": {}, "Visible Items:Vertical Scrollbar Visible": {}, "Visible Items:Symbols Visible": {}, "Visible Items:Horizontal Lines Visible": { initial: false },
  },
  MulticolumnListbox: {
    "Item Names": { type: STRING_ROWS }, "Item Symbols": {}, "Disabled Items": {}, "Selection Mode": {}, "Number of Rows": { initial: 6 }, "Number of Columns": { initial: 5 }, "Column Header Strings[]": {}, "Row Header Strings[]": {}, "Top Left Visible Cell": {},
    "Visible Items:Column Headers Visible": { initial: true }, "Visible Items:Row Headers Visible": {}, "Visible Items:Vertical Scrollbar Visible": {}, "Visible Items:Horizontal Scrollbar Visible": {}, "Visible Items:Symbols Visible": {}, "Visible Items:Horizontal Lines Visible": {}, "Visible Items:Vertical Lines Visible": {},
  },
  Table: {
    "Number of Rows": { initial: 7 }, "Number of Columns": { initial: 5 }, "Column Header Strings[]": {}, "Row Header Strings[]": {}, "Index Values": {}, "Selection Start": {}, "Selection Size": {},
    "Visible Items:Column Headers Visible": {}, "Visible Items:Row Headers Visible": {}, "Visible Items:Vertical Scrollbar Visible": {}, "Visible Items:Horizontal Scrollbar Visible": {}, "Visible Items:Horizontal Lines Visible": {}, "Visible Items:Vertical Lines Visible": {},
  },
  TreeControl: {
    "Items": {}, "Closed Items": {}, "Selection Mode": { initial: SELECTION_MODE.zeroOrOne }, "Number of Rows": { initial: 7 }, "Number of Columns": { initial: 6 }, "Column Header Strings[]": {}, "Row Header Strings[]": {},
    "Top Left Visible Cell": { key: "top-item", type: TREE_CELL, initial: ["", 0] }, "Active Item:Tag": {}, "Active Cell:Active Column Number": {},
    "Visible Items:Column Headers Visible": { initial: true }, "Visible Items:Row Headers Visible": {}, "Visible Items:Vertical Scrollbar Visible": {}, "Visible Items:Horizontal Scrollbar Visible": {}, "Visible Items:Symbols Visible": { initial: true },
    "Visible Items:Horizontal Lines Visible": { initial: false }, "Visible Items:Vertical Lines Visible": {}, "Visible Items:Hierarchy Lines Visible": {}, "Expand/Contract Symbol:Symbol Type": {}, "Expand/Contract Symbol:Show Symbol at Root": {},
    "Allow Selection of Parent Items": {}, "Select Entire Rows": {}, "Sibling Multiselect": {}, "All Tags": {}, "Displayed Items": {},
    "Active Item:Row Number": {}, "Active Item:Open?": {}, "Active Item:Disabled?": {}, "Active Item:Child-Only?": {}, "Active Item:Indent Level": {}, "Active Item:Symbol Index": {}, "Active Cell:String": {},
  },
});

const ALL_OF: Readonly<Record<ListClass, readonly ListProperty[]>> = Object.freeze(
  Object.fromEntries(Object.entries(OF_CLASS).map(([className, own]) => [className, NUMBERED.filter(({ name }) => Object.hasOwn(own, name)).map((property) => ({ ...property, ...own[property.name] }))])) as unknown as Record<ListClass, readonly ListProperty[]>,
);

const PROPERTIES_OF = Object.freeze(Object.fromEntries(Object.entries(ALL_OF).map(([className, properties]) => [className, properties.filter(({ computed }) => !computed)]))) as unknown as Readonly<Record<ListClass, readonly ListProperty[]>>;

/** The properties the Run keeps of a list of `className`. */
export const listProperties = (className: ListClass): readonly ListProperty[] => PROPERTIES_OF[className];

/** The property `name` of `className`, or undefined. */
export const listProperty = (className: string | undefined, name: string): ListProperty | undefined => (className !== undefined && Object.hasOwn(ALL_OF, className) ? ALL_OF[className as ListClass].find((property) => property.name === name) : undefined);

/** Whether `number` is a property of a list's, which the module keeps as flat bytes. */
export const isListPropertyNumber = (number: number | undefined): boolean => number !== undefined && number >= FIRST_NUMBER;

/** A list's state by the keys of `config.list`. */
export type ListState = Readonly<Record<string, Value>>;

/** The value of `property` in the state `list`, or what LabVIEW gives a new control. */
export const listPropertyValue = (property: ListProperty, list: ListState | undefined): Value => (property.key !== undefined && list?.[property.key] !== undefined ? list[property.key] : property.initial);

/** The name under which a window tells the Run what its operator did to `property` of the list `nodeId` (panel-inbox.ts). */
export const listOperationKey = (nodeId: string, property: string): string => `${nodeId}/${property}`;
