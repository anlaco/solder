// The Global Variable (DT-116): a node linked to a global, an `.ovi` of kind global (a front panel with no block
// diagram), and to one of its panel objects by the object's label. Measured in LabVIEW 2026 Q3:
// labview-captures/reports/2026-11-29-global-variable-behavior.md and -global-variable-errors-races.md. A pure module,
// shared by the editor, the compiler and the tests.

export const GLOBAL_VARIABLE = "global-variable";

/** The `kind` of an `.ovi` that is a global; an OVI with no kind is a standard one. */
export const GLOBAL_KIND = "global";

/** Whether the OVI `g` is a global. */
export const isGlobal = (g) => g?.vi?.kind === GLOBAL_KIND;

/** The one terminal of a global node: an input when it writes, an output when it reads; its type is the item's. */
const VALUE_PORT = Object.freeze({ name: "value", label: "", type: Object.freeze({ var: "V" }) });

/** Whether a global node writes its item (LabVIEW's default for a new node, stage 1 Q7) or reads it. */
export const writesItsItem = (node) => node.config?.write !== false;

/** The node's ports in the direction `direction` ("in" or "out"), as the catalog's `puertos` asks for them. */
export function globalVariablePorts(node, direction) {
  const hasValueHere = (direction === "in") === writesItsItem(node);
  return hasValueHere ? [{ ...VALUE_PORT }] : [];
}

/** The global nodes of an OVI, at any depth (a structure's frames hold their nodes in the same list). */
export const globalsOf = (graph) => graph.nodos.filter((node) => node.tipo === GLOBAL_VARIABLE);

/** The top-level panel objects of global `{ g, cat }`: its controls and indicators, never a cluster's elements (Q2). */
const panelObjectsOf = ({ g, cat }) => g.nodos.filter((node) => cat.bloque(node.tipo)?.panel && node.label?.text !== undefined);

/** The panel object of global `global` whose label is `item`, or undefined (a renamed item is not followed, stage 2 Q1c). */
export const itemObject = (global, item) => (item == null ? undefined : panelObjectsOf(global).find((node) => node.label.text === item));

/** The labels Select Item lists for a global: every top-level object, sorted by character code (stage 1 Q2). */
export const selectableItems = (global) =>
  panelObjectsOf(global)
    .map((node) => node.label.text)
    .sort((first, second) => (first < second ? -1 : first > second ? 1 : 0));

/** The name LabVIEW gives an untitled global, which an unbound node's error quotes (stage 2 Q1a). */
const UNTITLED_GLOBAL_NAME = "Global 1";

/** A global's name as LabVIEW's Error List quotes it: its file name. */
const globalName = (path) => (path == null ? UNTITLED_GLOBAL_NAME : String(path).split(/[\\/]/).pop());

/**
 * What breaks an OVI because of its global nodes, as LabVIEW's Error List words each item (stage 2 Q1), with details in
 * our own words: `{ node, text, details }`. `globalOf(node)` gives the node's global as `{ g, cat }`, or null when its
 * file is missing; `isWired(node)` whether its terminal has a wire.
 */
export function globalVariableProblems(graph, { globalOf, isWired }) {
  const problems = [];
  for (const node of globalsOf(graph)) {
    const path = node.config?.global ?? null;
    const prefix = `Global Variable '${globalName(path)}'`;
    if (!isWired(node)) problems.push({ node: node.id, text: `${prefix}: This variable is not connected to anything.`, details: UNWIRED_DETAILS });
    if (path == null) continue;
    const global = globalOf(node);
    if (!global) problems.push({ node: node.id, text: `${prefix}: Global OVI is missing`, details: MISSING_DETAILS });
    else if (!itemObject(global, node.config?.item)) problems.push({ node: node.id, text: `${prefix}: No item with this name`, details: NO_ITEM_DETAILS });
  }
  return problems;
}

const UNWIRED_DETAILS = "Nothing is wired to this global variable, so it does no work. Wire its terminal or delete it.";
const NO_ITEM_DETAILS = "This global variable names no control or indicator of its global. Choose one with Select Item.";
const MISSING_DETAILS = "The global this node uses was not found where the OVI keeps it: it was moved, renamed or deleted.";
