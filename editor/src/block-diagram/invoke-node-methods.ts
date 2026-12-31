// The methods that the menus of the Invoke Node list (DT-184), in LabVIEW's order, by the kind of thing they are of: read in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-31-invoke-node-look.md Q3, Q4). OVI stands for VI (DT-071). Which of them run is the core's
// (core/model/invoke-node.ts METHODS); the rest are greyed and say why.

import { METHODS } from "../../../core/model/invoke-node.ts";
import { TREE_CLASS } from "../../../core/model/tree-methods.ts";

/** A method, or a submenu with its name and what is in it. Its id is its path: "Control Value:Set". */
type MethodItem = string | readonly [name: string, items: readonly MethodItem[]];
/** The groups of a menu, with a line between them. */
type MethodMenu = readonly (readonly MethodItem[])[];

const OVI_METHODS: MethodMenu = [[
  "Abort OVI", ["Block Diagram", ["Clean Up", "Get Image Scaled"]], "Clear History", ["Control Value", ["Get", "Get All", "Set"]],
  ["Default Values", ["Make Current Default", "Reinitialize All To Default"]], "Detect Parallel Loops", "Disconnect From Library", "Find Control with Key Focus",
  ["Front Panel", ["Center", "Close", "Get Image", "Get Image Scaled", "Open", ["Run-Time Position", ["Centered", "Custom", "Get Position", "Maximized", "Minimized", "Unchanged"]]]],
  "Get Compile Metrics", "Get Control Index by Name", "Get ObjectRef From BookmarkID", "Get OVI Bookmarks", "Get OVI Dependencies (Names and Paths)",
  ["Lock State", ["Get", "Set"]], "Populate Asynchronous Call Pool", ["Print", ["Panel To Printer", "OVI To HTML", "OVI To Printer", "OVI To RTF", "OVI To Text"]],
  ["Remote Panel", ["Client Connections", "Close Connection To Client", "Lock Control", "Unlock Control"]], "Revert OVI", "Run OVI",
  ["Save", ["For Previous", "Instrument", "Run-Time Menu"]], ["OVI Icon", ["Get As Image Data", "Save To File", "Set From File", "Set From Image Data"]],
  ["OVI Strings", ["Export", "Export XLIFF", "Import", "Import XLIFF"]],
]];

/** What every panel object has. */
const CONTROL_METHODS: MethodMenu = [["Object Highlight"], ["Attach DataSocket", ["Data Binding", ["Bind To Network Path", "Unbind"]], "Fit Control To Pane", "Get Image", "Get Terminal Image", "Reinitialize To Default", "Remove DataSocket", "Start Drag"]];

const STRING_METHODS: MethodMenu = [["Append String", "Byte Offset from Point", "Get Nth Line", "Size to Text"]];
const ARRAY_METHODS: MethodMenu = [["Export Data to Clipboard", "Export Data to Excel"]];
const LISTBOX_METHODS: MethodMenu = [[["Custom Item Symbols", ["Get Symbol", "Get Symbol Array", "Revert All To Built In Symbols", "Revert To Built In Symbol", "Set To Custom Symbol", "Set To Custom Symbol Array"]], "Get Double-Clicked Row", "Point to Row"]];
/** A Tree's, by their names (labview-captures/reports/2026-12-31-tree-methods.md); their order in the menu was not looked at: alphabetical, as the others. */
const TREE_METHODS: MethodMenu = [[
  ["Custom Item Symbols", ["Get Symbol", "Get Symbol Array", "Revert All To Built In Symbols", "Revert To Built In Symbol", "Set To Custom Symbol", "Set To Custom Symbol Array"]], "Double Click",
  ["Edit Tree Items", ["Add Item", "Add Item to End", "Add Multiple Items to End", "Delete Item", "Move Item", "Set Tag", "Sort Children"]],
  ["Navigate Tree", ["Get Child", "Get Next Item", "Get Parent Item", "Get Path", "Get Previous Item"]], ["Open/Close", ["All", "Ensure Visible", "Item"]], "Point to Row Column",
]];

/** What some of them add. Only these and the numeric's and the Boolean's, which add nothing, are known. */
const OWN_METHODS: Readonly<Record<string, MethodMenu>> = {
  "str-control": STRING_METHODS, "str-indicator": STRING_METHODS, "arr-control": ARRAY_METHODS, "arr-indicator": ARRAY_METHODS,
  "listbox-control": LISTBOX_METHODS, "listbox-indicator": LISTBOX_METHODS, "tree-control": TREE_METHODS, "tree-indicator": TREE_METHODS,
};
const OF_CLASS: Readonly<Record<string, MethodMenu>> = { [TREE_CLASS]: TREE_METHODS };

/** The methods of an object of the class `className`; those of a panel object, with what its block adds. The application's were not read: none. */
export function methodMenuOf(className: string, panelBlock?: string): MethodMenu {
  if (className === "OVI") return OVI_METHODS;
  return className === "Application" ? [] : [...CONTROL_METHODS, ...(OWN_METHODS[panelBlock ?? ""] ?? OF_CLASS[className] ?? [])];
}

/** Whether the core runs the method of that class. */
export const canRun = (className: string, method: string): boolean => METHODS[className]?.some(({ name }) => name === method) ?? false;

/** A row of a menu, as the inventory's entries are. */
export interface MenuRow { id: string; etiqueta: string; estado: string; separado?: boolean }

export interface MethodRows {
  /** The rows of each submenu, by the id of the row that opens it. */
  submenus: Map<string, MenuRow[]>;
  /** The method that a row picks. */
  methods: Map<string, string>;
  /** The rows of the methods that do not run. */
  holes: Set<string>;
  /** The rows to tick: the current method's and those of the submenus it is in. */
  marks: Set<string>;
}

const slug = (name: string): string => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** The rows of `menu` under the row `parentId`. `browse` puts LabVIEW's Browse... first, whose dialog is not done; `runs` says which can be picked. */
export function methodRows(menu: MethodMenu, parentId: string, { browse = false, current, runs }: { browse?: boolean; current?: string | null; runs: (method: string) => boolean }): MethodRows {
  const rows: MethodRows = { submenus: new Map(), methods: new Map(), holes: new Set(), marks: new Set() };
  const addList = (parent: string, groups: MethodMenu, path: string) => {
    rows.submenus.set(parent, groups.flatMap((group, index) => group.map((item, place) => {
      const name = typeof item === "string" ? item : item[0];
      const [id, method] = [`${parent}.${slug(name)}`, path + name];
      if (typeof item !== "string") addList(id, [item[1]], `${method}:`);
      else if (runs(method)) rows.methods.set(id, method);
      else rows.holes.add(id);
      if (current === method || current?.startsWith(`${method}:`)) rows.marks.add(id);
      return { id, etiqueta: name, estado: "built", ...(index > 0 && place === 0 && { separado: true }) };
    })));
  };
  addList(parentId, browse ? [["Browse..."], ...menu] : menu, "");
  return rows;
}
