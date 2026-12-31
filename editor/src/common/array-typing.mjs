// Dropping an element into an empty Array shell types the array (DT-060), as LabVIEW does
// (labview-captures/reports/2026-10-18-array-typing-stage1.md, Q3 and Q4). Pure functions over the graph.

import { VOID, convertirValor, esNumerico, isUndefinedArray } from "../../../core/model/types.ts";

const DEFAULT_NUMERIC_REPRESENTATION = "number";

/** What a panel control or indicator dropped into the shell makes of the array: its kind and its element type. */
const PANEL_ELEMENT_KIND = {
  control: "arr-control",
  indicator: "arr-indicator",
  "str-control": "arr-control",
  "str-indicator": "arr-indicator",
  "bool-control": "arr-control",
  "bool-indicator": "arr-indicator",
};

/**
 * The array a palette control makes when dropped into an empty panel array: `{ block, elementType }`, or null when
 * the control is not nested (an Array, a graph, a cluster... lands beside the shell instead; measured, no message).
 */
export function panelArrayFromElement(block, config) {
  const arrayBlock = PANEL_ELEMENT_KIND[block];
  if (!arrayBlock) return null;
  if (block.startsWith("str-")) return { block: arrayBlock, elementType: "string" };
  if (block.startsWith("bool-")) return { block: arrayBlock, elementType: "boolean" };
  const elementType = config?.type ?? DEFAULT_NUMERIC_REPRESENTATION;
  return esNumerico(elementType) ? { block: arrayBlock, elementType } : null;
}

/** The element type of the constants whose type is fixed by their block; "const" is the DBL Numeric Constant. */
const FIXED_CONSTANT_TYPES = { const: "number", "str-const": "string", "bool-const": "boolean" };
const TYPED_CONSTANT_BLOCKS = new Set(["num-const", "enum-const"]);

/** The element type a constant gives an empty Array Constant when dropped or dragged into it, or null. */
export function constantElementType(node) {
  if (node && node.tipo in FIXED_CONSTANT_TYPES) return FIXED_CONSTANT_TYPES[node.tipo];
  return TYPED_CONSTANT_BLOCKS.has(node?.tipo) ? (node.config?.type ?? null) : null;
}

/** Whether the node is an Array or Array Constant that is still undefined. */
export const isEmptyArrayShell = (node) => (node?.tipo === "arr-const" || node?.tipo === "arr-control" || node?.tipo === "arr-indicator") && isUndefinedArray(node.config?.type);

const PORT_AFTER_FLIP = { "tree-indicator": "value", "tree-control": "result", "tab-indicator": "value", "tab-control": "result", "listbox-indicator": "value", "listbox-control": "result", "multicolumn-listbox-indicator": "value", "multicolumn-listbox-control": "result", "table-indicator": "value", "table-control": "result", "map-indicator": "value", "map-control": "result", "set-indicator": "value", "set-control": "result", "arr-indicator": "value", "arr-control": "result", "daq-name-indicator": "value", "daq-name-control": "result", indicator: "value", control: "result", "cluster-indicator": "value", "cluster-control": "result", "variant-indicator": "value", "variant-control": "result", "time-stamp-indicator": "value", "time-stamp-control": "result" };
const FLIPPED_KIND = { "tree-control": "tree-indicator", "tree-indicator": "tree-control", "tab-control": "tab-indicator", "tab-indicator": "tab-control", "listbox-control": "listbox-indicator", "listbox-indicator": "listbox-control", "multicolumn-listbox-control": "multicolumn-listbox-indicator", "multicolumn-listbox-indicator": "multicolumn-listbox-control", "table-control": "table-indicator", "table-indicator": "table-control", "map-control": "map-indicator", "map-indicator": "map-control", "set-control": "set-indicator", "set-indicator": "set-control", "arr-control": "arr-indicator", "arr-indicator": "arr-control", "daq-name-control": "daq-name-indicator", "daq-name-indicator": "daq-name-control", control: "indicator", indicator: "control", "cluster-control": "cluster-indicator", "cluster-indicator": "cluster-control", "variant-control": "variant-indicator", "variant-indicator": "variant-control", "time-stamp-control": "time-stamp-indicator", "time-stamp-indicator": "time-stamp-control" };

/**
 * Turns the panel array `id` (or DAQ name, variant, numeric such as a ring, or a cluster's shell) from a control into an indicator or the other way round. Its terminal flips and its
 * wires keep their node, with the port renamed (a wire left facing the wrong way is broken, as in LabVIEW).
 */
export function flipArrayKind(graph, id) {
  const flipped = FLIPPED_KIND[graph.nodos.find((node) => node.id === id)?.tipo];
  if (!flipped) return graph;
  const renamePort = (end) => (end.nodo === id && end.puerto !== undefined ? { ...end, puerto: PORT_AFTER_FLIP[flipped] } : end);
  return {
    ...graph,
    nodos: graph.nodos.map((node) => (node.id === id ? { ...node, tipo: flipped } : node)),
    cables: graph.cables.map((wire) => ({ ...wire, de: renamePort(wire.de), a: renamePort(wire.a) })),
  };
}

/**
 * Types the empty shell `id` with `elementType` and an empty value. `block`: the kind the panel array takes
 * (arr-control or arr-indicator); when it differs from the shell's, the array is flipped (see `flipArrayKind`).
 */
export function typeEmptyArray(graph, id, elementType, block) {
  const typed = {
    ...graph,
    nodos: graph.nodos.map((node) => {
      if (node.id !== id) return node;
      const { currentValue, ...rest } = node;
      return { ...rest, config: { ...node.config, type: { array: elementType }, value: [] } };
    }),
  };
  const flips = block && block !== graph.nodos.find((node) => node.id === id).tipo;
  return flips ? flipArrayKind(typed, id) : typed;
}

/** Applies `convert` to every element of a possibly nested list of values. */
const mapElements = (value, convert) => (Array.isArray(value) ? value.map((item) => mapElements(item, convert)) : convert(value));

/**
 * Representation of the element of an array: the element type of the WHOLE array changes, with its dimensions kept
 * and every value (default and current) converted to it (labview-captures/reports/2026-10-18-array-typing-stage2.md,
 * Q5b). The wires stay: whatever no longer fits breaks when the types are resolved.
 */
export function setArrayRepresentation(graph, id, elementType) {
  const convert = (value) => mapElements(value, (element) => convertirValor(element, elementType));
  return {
    ...graph,
    nodos: graph.nodos.map((node) => {
      if (node.id !== id) return node;
      return {
        ...node,
        config: { ...node.config, type: { ...node.config.type, array: elementType }, ...(node.config.value !== undefined && { value: convert(node.config.value) }) },
        ...(node.currentValue !== undefined && { currentValue: convert(node.currentValue) }),
      };
    }),
  };
}

const ELEMENT_MENU_BY_TYPE = { string: "-string", boolean: "-boolean" };

/**
 * The right-click menu of the ELEMENT of a typed array, or null when it has none of its own: an empty array has no
 * element, and only numeric, string and Boolean elements were measured (reports/2026-10-18-array-element-menus.md).
 * The index and the margin of the shell keep the array's menu.
 */
export function elementMenuRoot(node) {
  const elementType = node?.config?.type?.array;
  if (!node || isUndefinedArray(node.config?.type) || elementType === undefined) return null;
  if (node.tipo === "arr-const") return typeof elementType === "string" && esNumerico(elementType) ? "context.array-constant-element" : null;
  if (node.tipo !== "arr-control" && node.tipo !== "arr-indicator") return null;
  if (elementType in ELEMENT_MENU_BY_TYPE) return `context.panel-array-element${ELEMENT_MENU_BY_TYPE[elementType]}`;
  return typeof elementType === "string" && esNumerico(elementType) ? "context.panel-array-element" : null;
}

/**
 * The loose constant that stands for an element of `elementType` and holds `value`: `{ block, config }`, or null for
 * an element that has no constant to leave as (a cluster, an enum...: unmeasured).
 */
export function constantForElement(elementType, value) {
  if (elementType === "string") return { block: "str-const", config: { value: value ?? "" } };
  if (elementType === "boolean") return { block: "bool-const", config: { value: !!value } };
  if (typeof elementType !== "string" || !esNumerico(elementType)) return null;
  const isDefaultNumeric = elementType === DEFAULT_NUMERIC_REPRESENTATION;
  return { block: isDefaultNumeric ? "const" : "num-const", config: { ...(isDefaultNumeric ? {} : { type: elementType }), value: value ?? 0 } };
}

/**
 * The panel control or indicator that an element of `elementType` becomes when it is taken out of an array of
 * `arrayKind` (`arr-control` or `arr-indicator`): `{ block, config }`, or null for an element that has none (a
 * cluster, an enum...: unmeasured). The reverse of panelArrayFromElement.
 */
export function controlForElement(elementType, arrayKind) {
  const isControl = arrayKind === "arr-control";
  if (elementType === "string") return { block: isControl ? "str-control" : "str-indicator", config: undefined };
  if (elementType === "boolean") return { block: isControl ? "bool-control" : "bool-indicator", config: undefined };
  if (typeof elementType !== "string" || !esNumerico(elementType)) return null;
  return { block: isControl ? "control" : "indicator", config: elementType === DEFAULT_NUMERIC_REPRESENTATION ? undefined : { type: elementType } };
}

/**
 * The array `id` with no element again, as LabVIEW leaves an array whose element was dragged out, cut or deleted
 * (stage 2, Q5d; reports/2026-10-23-array-remove-element.md): its value is lost and its wires stay, to break.
 */
export const emptyArrayAgain = (graph, id) => ({
  ...graph,
  nodos: graph.nodos.map((node) => {
    if (node.id !== id) return node;
    const { currentValue, ...rest } = node;
    return { ...rest, config: { ...node.config, type: { array: VOID }, value: [] } };
  }),
});
