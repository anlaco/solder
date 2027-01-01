// The Property Node (DT-072): one block whose class says which properties it offers, and whose rows, each a
// property read or written, are its terminals. The properties come from `docs/schema/properties.json`, in the
// order and groups of LabVIEW 2026 Q3's menus. An implicit node is linked to a panel control by the control's
// node name (never its label) and takes the control's type for Value; an explicit one has a reference wired.
//
// Measured: labview-captures/reports/2026-10-30-panel-property-node.md and 2026-10-26-visa-property-node.md.
// A pure module, shared by the editor, the compiler and the tests.

import { LIST_CLASSES, listClassOf } from "./list-controls.ts";
import { VISA_RESOURCE, esRefnum } from "./types.ts";
import type { DirectedPorts, PortType, PortWithoutDirection } from "./catalog-shapes.ts";
import type { DiagramNode } from "./graph-shapes.ts";
import type { DataType, RefnumType } from "./types.ts";

export const PROPERTY_NODE = "property-node";

/** A property's type in the catalog: a type, or `{ of: "control" }`, the linked control's (Value). */
export type PropertyType = DataType | { of: "control" };

/** An item of a class's menu (properties.json): a property, a submenu, a text object (`of`), or a separator. */
export interface PropertyItem {
  name?: string;
  short?: string;
  submenu?: PropertyItem[];
  access?: string;
  type?: PropertyType;
  /** Built in Solder: a row of it has a terminal. */
  done?: boolean;
  /** A submenu's All Elements row. */
  whole?: boolean;
  typedef?: unknown;
  separator?: boolean;
  /** A text object's class (Label ▸, Caption ▸). */
  of?: string;
  /** The Reference row of a text object's submenu. */
  reference?: boolean;
  shortVerified?: boolean;
  typeVerified?: boolean;
}

/** A property found by its id: the item, its id and the short name its row shows. */
export interface FoundProperty extends PropertyItem {
  id?: string;
}

/** A class of LabVIEW's hierarchy: its parent and its menu's groups. */
export interface PropertyClass {
  parent?: string;
  groups: PropertyItem[][];
  color?: string;
}

/** The catalog of properties, properties.json as read. */
export interface PropertiesData {
  classes: Record<string, PropertyClass>;
  [key: string]: unknown;
}

/** A row of a Property Node: the property it reads or writes, by id. */
export interface PropertyRow {
  property: string;
  write?: boolean;
}

/** The catalog of properties loaded (loadProperties). */
export type PropertyCatalog = ReturnType<typeof loadProperties>;

/** The property id separator: `Label:Text`, `Serial Settings:Baud Rate` (LabVIEW's long names). */
const ID_SEPARATOR = ":";

/** The type variable a row of type `{ of: "control" }` resolves to: the linked control's type. */
export const LINKED_CONTROL_TYPE = "V";

/** The class of the implicit node of each panel block (measured on the numeric, Boolean and string). */
const CLASS_OF_PANEL_BLOCK: Readonly<Record<string, string>> = Object.freeze({
  control: "Numeric",
  indicator: "Numeric",
  "bool-control": "Boolean",
  "bool-indicator": "Boolean",
  "str-control": "String",
  "str-indicator": "String",
  "tab-control": "TabControl",
  "tab-indicator": "TabControl",
});

/** The class of the implicit Property Node made from a panel block, or undefined if it cannot have one yet. */
export const classOfPanelBlock = (blockType: string): string | undefined => CLASS_OF_PANEL_BLOCK[blockType] ?? listClassOf(blockType);

/** The class above every control's, whose references do not say the type of what they name. */
const ANY_CONTROL_CLASS = "Control";
const PANEL_CLASSES = new Set([ANY_CONTROL_CLASS, ...Object.values(CLASS_OF_PANEL_BLOCK), ...LIST_CLASSES]);
/** Whether a type is a reference to an object of the panel. */
export const isControlReference = (type: unknown): type is RefnumType => esRefnum(type) && PANEL_CLASSES.has(type.refnum);

/** Whether the node is an implicit Property Node: linked to a control, with no reference terminals. */
export const isImplicit = (node: DiagramNode): boolean => node.tipo === PROPERTY_NODE && typeof node.config?.link === "string";

/**
 * Loads the catalog of properties. Returns the menu of a class, the property at an id, and the ports of a
 * Property Node's rows.
 */
export function loadProperties(data: PropertiesData) {
  const { classes } = data;

  function classEntry(className: string): PropertyClass {
    // The classes are a plain object, so only its own properties count: a name of Object.prototype is a
    // class that does not exist, never the inherited one (issue #12).
    const entry = Object.hasOwn(classes, className) ? classes[className] : undefined;
    if (!entry) throw new Error(`the class "${className}" is not in the catalog of properties`);
    return entry;
  }

  /** The groups of a class's menu: its ancestors' first, then its own (measured: GObject, Control, the class). */
  function groups(className: string): PropertyItem[][] {
    const entry = classEntry(className);
    return [...(entry.parent ? groups(entry.parent) : []), ...entry.groups];
  }

  /** The submenu of a text object (Label ▸, Caption ▸): a Reference row, then the Text class's menu (measured). */
  const textObjectMenu = (className: string): PropertyItem[][] => [[{ name: "Reference", reference: true }], ...groups(className)];

  /** The items under `item`: its submenu, or those of the class it is a text object of. */
  const childrenOf = (item: PropertyItem): PropertyItem[] => (item.of ? textObjectMenu(item.of).flat() : item.submenu ?? []);

  /**
   * The property at `id` in `className`, with its short name as the row shows it (`Label.Text`), or undefined.
   * A name may be in two groups (Instr has two General Settings ▸), so every item of that name is tried.
   */
  function find(className: string, id: string | undefined): FoundProperty | undefined {
    if (!id) return undefined;
    const found = findIn(groups(className).flat(), id.split(ID_SEPARATOR), []);
    return found && { ...found, id };
  }

  /**
   * A text object's menu repeats GObject's properties (Label ▸ Bounds ▸), but only the Text class's own are done
   * for a label or a caption (DT-072 §8: Label.Text, Caption.Text): `inherited` holds the items reached through a
   * text object that belong to its ancestors, and `blocked` says the path went through one of them.
   */
  function findIn(items: PropertyItem[], path: string[], shortParts: string[], inherited: Set<PropertyItem> | null = null, blocked = false): FoundProperty | undefined {
    const [name, ...rest] = path;
    for (const item of items.filter((candidate) => candidate.name === name && !candidate.separator)) {
      const children = childrenOf(item);
      const notOwn = blocked || !!inherited?.has(item);
      if (!rest.length) {
        // A submenu named by its own id is its All Elements row (Position, Bounds).
        const property = item.done || !children.length ? item : children.find((child) => child.whole) ?? item;
        if (!property.done || notOwn) return { ...property, done: false };
        return { ...property, short: [...shortParts, property.short].join(".") };
      }
      const textObjectAncestors = item.of && classEntry(item.of).parent ? new Set(groups(classEntry(item.of).parent!).flat()) : inherited;
      const found = findIn(children, rest, item.of || item.short ? [...shortParts, item.short ?? item.name!] : shortParts, textObjectAncestors, notOwn);
      if (found) return found;
    }
    return undefined;
  }

  /** The reference a class's node takes: a VISA resource name for Instr (DT-072 §2), a refnum of the class otherwise. */
  const referenceType = (className: string): DataType => (className === "Instr" ? VISA_RESOURCE : { refnum: className });

  /** The type a row carries: the property's, or the linked control's type for Value. */
  const rowType = (property: PropertyItem): PortType =>
    // A property's type other than the linked control's is a type.
    (property.type as { of?: string } | undefined)?.of === "control" ? { var: LINKED_CONTROL_TYPE } : (property.type as DataType);

  /**
   * The ports of a Property Node: the reference (explicit only), the error in, one terminal per row (an input
   * when it writes, an output when it reads) and the error out, as LabVIEW draws them. A row whose property is
   * not in the catalog, or not done, has no terminal and keeps the node from running.
   */
  function ports(node: DiagramNode): DirectedPorts {
    const { class: className, rows = [] } = (node.config ?? {}) as { class?: string; rows?: PropertyRow[] };
    const implicit = isImplicit(node);
    const inputs: PortWithoutDirection[] = implicit ? [] : [{ name: "reference", label: "reference", type: referenceType(className!) }];
    const outputs: PortWithoutDirection[] = implicit ? [] : [{ name: "reference-out", label: "reference out", type: referenceType(className!) }];
    inputs.push({ name: "error-in", label: "error in (no error)", type: "error", default: 0 });
    rows.forEach((row, index) => {
      const property = className && Object.hasOwn(classes, className) ? find(className, row.property) : undefined;
      if (!property?.done) return;
      const port: PortWithoutDirection = { name: `row-${index}`, label: row.property, type: rowType(property) };
      (row.write ? inputs : outputs).push(port);
    });
    outputs.push({ name: "error-out", label: "error out", type: "error" });
    return { in: inputs, out: outputs };
  }

  /** The menu of a class as LabVIEW lists it: groups separated, submenus nested. */
  const menu = (className: string): PropertyItem[][] => groups(className);

  return { data, classes, menu, find, ports, textObjectMenu };
}
