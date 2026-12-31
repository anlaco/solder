// The panel's lists and its table (DT-186): Listbox, Multicolumn Listbox and Table. A Listbox's value is the row its
// operator selected, or the rows when its selection mode takes several; a Table's is its cells. Everything else they
// show —the items, the headers, which row is at the top— is state of the panel that a Property Node reads and writes:
// `config.list` holds what an OVI starts with, and what is left out is LabVIEW's default.
//
// Measured in LabVIEW 2026 Q3: labview-captures/reports/2026-12-31-panel-lists.md. A pure module, shared by the
// compiler, the runtime and the editor.

import type { DataType } from "./types.ts";
import type { DiagramNode, Value } from "./graph-shapes.ts";

/** What an object of these is: the class of its Property Node. */
export type ListClass = "ListBox" | "MulticolumnListbox" | "Table";

const CLASS_OF_BLOCK: Readonly<Record<string, ListClass>> = Object.freeze({
  "listbox-control": "ListBox",
  "listbox-indicator": "ListBox",
  "multicolumn-listbox-control": "MulticolumnListbox",
  "multicolumn-listbox-indicator": "MulticolumnListbox",
  "table-control": "Table",
  "table-indicator": "Table",
});

/** The class of the block `blockType`, or undefined when it is none of the lists. */
export const listClassOf = (blockType: string | undefined): ListClass | undefined => (blockType !== undefined && Object.hasOwn(CLASS_OF_BLOCK, blockType) ? CLASS_OF_BLOCK[blockType] : undefined);

export const isListPanelObject = (node: DiagramNode | undefined): boolean => listClassOf(node?.tipo) !== undefined;

/** Selection Mode's values (measured: its number, and the menu's order). */
export const SELECTION_MODE = Object.freeze({ zeroOrOne: 0, one: 1, zeroOrMore: 2, oneOrMore: 3 });
export type SelectionMode = 0 | 1 | 2 | 3;

export const takesSeveralRows = (mode: number): boolean => mode >= SELECTION_MODE.zeroOrMore;

/** The type of a list's value: the row selected, or every row selected (measured: I32 and an array of I32). */
export const listValueType = (mode: number): DataType => (takesSeveralRows(mode) ? { array: "i32" } : "i32");

/** The rows of a Table: an array of strings of two dimensions. */
export const TABLE_TYPE: DataType = { array: "string", dims: 2 };

/** The row of no selection, the row of the headers and every row, as LabVIEW counts them. */
export const NO_ROW = -1;

const STRINGS: DataType = { array: "string" };
const STRING_ROWS: DataType = { array: "string", dims: 2 };
const NUMBERS: DataType = { array: "i32" };
const pairOf = (first: string, second: string): DataType => ({ cluster: [{ name: first, type: "i32" }, { name: second, type: "i32" }] });

/** A property of a list that its Run keeps. */
export interface ListProperty {
  /** Its name in the catalog of properties. */
  name: string;
  /** Its number in the module (native/solder-library/src/panel_list.rs), after the ones every object has. */
  number: number;
  /** Its key in `config.list`; none for what an operator does, which is not saved. */
  key?: string;
  type: DataType;
  initial: Value;
  /** The operator changes it too: a window tells the Run. */
  operated?: true;
}

const FIRST_NUMBER = 32;

/** Every property, whichever class has it. The place in the list is its number. */
const PROPERTIES: readonly Omit<ListProperty, "number">[] = [
  { name: "Item Names", key: "items", type: STRINGS, initial: [] },
  { name: "Item Symbols", key: "symbols", type: NUMBERS, initial: [] },
  { name: "Disabled Items", key: "disabled-items", type: NUMBERS, initial: [] },
  { name: "Selection Mode", key: "selection-mode", type: "i32", initial: SELECTION_MODE.one },
  { name: "Top Row", key: "top-row", type: "i32", initial: 0, operated: true },
  { name: "Number of Rows", key: "rows", type: "i32", initial: 0 },
  { name: "Number of Columns", key: "columns", type: "i32", initial: 0 },
  { name: "Double-Click", type: "i32", initial: NO_ROW, operated: true },
  { name: "Column Header Strings[]", key: "column-headers", type: STRINGS, initial: [] },
  { name: "Row Header Strings[]", key: "row-headers", type: STRINGS, initial: [] },
  { name: "Column Header String", key: "column-header", type: "string", initial: "" },
  { name: "Top Left Visible Cell", key: "top-left", type: pairOf("Row", "Column"), initial: [0, 0], operated: true },
  { name: "Visible Items:Column Header Visible", key: "column-headers-visible", type: "boolean", initial: false },
  { name: "Visible Items:Column Headers Visible", key: "column-headers-visible", type: "boolean", initial: false },
  { name: "Visible Items:Row Headers Visible", key: "row-headers-visible", type: "boolean", initial: false },
  { name: "Visible Items:Vertical Scrollbar Visible", key: "vertical-scrollbar-visible", type: "boolean", initial: true },
  { name: "Visible Items:Horizontal Scrollbar Visible", key: "horizontal-scrollbar-visible", type: "boolean", initial: true },
  { name: "Visible Items:Symbols Visible", key: "symbols-visible", type: "boolean", initial: false },
  { name: "Visible Items:Horizontal Lines Visible", key: "horizontal-lines-visible", type: "boolean", initial: true },
  { name: "Visible Items:Vertical Lines Visible", key: "vertical-lines-visible", type: "boolean", initial: true },
  { name: "Index Values", key: "top-left", type: pairOf("Row", "Column"), initial: [0, 0], operated: true },
  { name: "Selection Start", type: pairOf("Row", "Column"), initial: [-3, -3], operated: true },
  { name: "Selection Size", type: pairOf("Row", "Column"), initial: [0, 0], operated: true },
];

const NUMBERED: readonly ListProperty[] = PROPERTIES.map((property, place) => ({ ...property, number: FIRST_NUMBER + place }));

/** What a class has of its own: its properties by name, with what differs from the table above. */
const OF_CLASS: Readonly<Record<ListClass, Readonly<Record<string, Partial<ListProperty>>>>> = Object.freeze({
  ListBox: {
    "Item Names": {}, "Item Symbols": {}, "Disabled Items": {}, "Selection Mode": {}, "Top Row": {}, "Number of Rows": { initial: 9 }, "Double-Click": {}, "Column Header String": {},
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
});

const PROPERTIES_OF: Readonly<Record<ListClass, readonly ListProperty[]>> = Object.freeze(
  Object.fromEntries(Object.entries(OF_CLASS).map(([className, own]) => [className, NUMBERED.filter(({ name }) => Object.hasOwn(own, name)).map((property) => ({ ...property, ...own[property.name] }))])) as unknown as Record<ListClass, readonly ListProperty[]>,
);

/** The properties the Run keeps of a list of `className`. */
export const listProperties = (className: ListClass): readonly ListProperty[] => PROPERTIES_OF[className];

/** The property `name` of `className`, or undefined. */
export const listProperty = (className: string | undefined, name: string): ListProperty | undefined => (className !== undefined && Object.hasOwn(PROPERTIES_OF, className) ? PROPERTIES_OF[className as ListClass].find((property) => property.name === name) : undefined);

/** Whether `number` is a property of a list's, which the module keeps as flat bytes. */
export const isListPropertyNumber = (number: number | undefined): boolean => number !== undefined && number >= FIRST_NUMBER;

/** What a property holds by its name, for any class: the numbers a module's outbox gives back. */
export const listPropertyNamed = (name: string): ListProperty | undefined => NUMBERED.find((property) => property.name === name);

/** A list's state by the keys of `config.list`. */
export type ListState = Readonly<Record<string, Value>>;

/** The value of `property` in the state `list`, or what LabVIEW gives a new control. */
export const listPropertyValue = (property: ListProperty, list: ListState | undefined): Value => (property.key !== undefined && list?.[property.key] !== undefined ? list[property.key] : property.initial);

/** The name under which a window tells the Run what its operator did to `property` of the list `nodeId` (panel-inbox.ts). */
export const listOperationKey = (nodeId: string, property: string): string => `${nodeId}/${property}`;
