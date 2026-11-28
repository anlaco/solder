// The right-click menu of the Local Variable (DT-111 §7), its rows in LabVIEW's order (labview-captures/reports/
// 2026-11-28-local-variable-menus.md and -look.md Q5, Q7; the captures are local evidence and are never committed):
// Visible Items, Find, Select Item, Change To Read (Write on a reading local), Help, Examples, Description and Tip..., a separator,
// Add Breakpoint, a separator, the palette of the type, Create, a separator, Replace, a separator, Open Front Panel, a separator,
// Remove and Rewire, a separator, Properties. The rows are the inventory's (`context.local-variable.*`); this module says which
// are greyed, renamed or ticked and what the done ones do.
//
// A local that has no item (or whose item is gone) has Find greyed and no palette row, and its Create ▸ Constant, Control and
// Indicator are greyed (measured). Not measured: what Select Item shows when the panel has no labelled object (here the row is
// greyed), and the palette row of a type the report did not list (Path, refnums, Timestamp...: it says Numeric Palette).
//
// Pure functions over the diagram state of diagram-editing.mjs, like feedback-node-menus.mjs. What needs the other window (Find ▸
// Control, Open Front Panel, and Create ▸ Local Variable from the panel) is a `windowRequest` that the window carries out.

import * as Gr from "../../../core/model/graph.mjs";
import { isFreeLabel } from "../../../core/model/free-label.mjs";
import { LOCAL_VARIABLE, linkedObject, writesItsObject } from "../../../core/model/local-variable.mjs";
import { esArray, esCluster } from "../../../core/model/types.mjs";
import { MENU_ROOT, isLocalVariable, keepLocalsCentred } from "./local-variable-geometry.mjs";

const row = (name) => `${MENU_ROOT}.${name}`;
const SELECT_ITEM_ROW = row("select-item");
const nodeOf = (graph, id) => graph.nodos.find((candidate) => candidate.id === id);

export const isLocalVariableMenu = (root) => root === MENU_ROOT;

/** The palette row is named after the type of the object (measured: Numeric also for a DBL array, Boolean, String, and the cluster's own). */
const CLUSTER_PALETTE = "Cluster, Class, & Variant Palette";
const SCALAR_PALETTES = new Map([["boolean", "Boolean Palette"], ["string", "String Palette"]]);

function paletteLabel(type) {
  const element = esArray(type) ? type.array : type;
  if (esCluster(element)) return CLUSTER_PALETTE;
  return SCALAR_PALETTES.get(element) ?? "Numeric Palette";
}

// ——— Select Item ▸ ———

/**
 * The panel's controls and indicators that have a label text, sorted by character code (measured: "Text 2" before "bravo"), as the
 * rows of Select Item ▸. A cluster's elements are not offered, and an object with no label is absent (Q2).
 */
export function selectableObjects(graph) {
  const labelled = graph.nodos.filter((node) => node.panel && !isFreeLabel(node) && node.inside === undefined && node.label?.text);
  return labelled.sort((first, second) => (first.label.text < second.label.text ? -1 : first.label.text > second.label.text ? 1 : 0));
}

const selectItemRows = (graph) => selectableObjects(graph).map((object) => ({ id: `${SELECT_ITEM_ROW}.${object.name}`, etiqueta: object.label.text, estado: "built" }));

// ——— The variants and ticks of the open menu ———

/**
 * What the menu changes by the node: Change To Write on a reading local, the type's palette row, Select Item's rows, and what an
 * unbound local greys or hides (Find, the first four of Create) with the separator the palette row leaves moving to Create.
 */
export function menuVariants(d, ctx) {
  const node = nodeOf(d.g, d.menu.nodo);
  const object = linkedObject(d.g, node);
  const rows = selectItemRows(d.g);
  const variants = { rotulos: new Map(), desactivados: new Set(), ocultos: new Set(), separadores: new Map(), submenus: new Map([[SELECT_ITEM_ROW, rows]]) };
  if (!rows.length) variants.desactivados.add(SELECT_ITEM_ROW);
  if (!writesItsObject(node)) variants.rotulos.set(row("change-to-read"), "Change To Write");
  if (object) {
    variants.rotulos.set(row("type-palette"), paletteLabel(Gr.localVariableType(d.g, ctx.cat, node)));
    return variants;
  }
  for (const name of ["find", "create.constant", "create.control", "create.indicator", "create.channel-writer"]) variants.desactivados.add(row(name));
  variants.ocultos.add(row("type-palette"));
  variants.separadores.set(row("create"), true);
  return variants;
}

/** The rows ticked: Label while it shows, and the linked object in Select Item. */
export function menuMarks(d) {
  const node = nodeOf(d.g, d.menu.nodo);
  const marks = new Set();
  if (node.label) marks.add(row("visible-items.label"));
  const object = linkedObject(d.g, node);
  if (object) marks.add(`${SELECT_ITEM_ROW}.${object.name}`);
  return marks;
}

// ——— Edits ———

/**
 * Visible Items ▸ Label: hidden by default; shown, its text is the OVI's file name (look report Q7, `ovi-name` from the window). The
 * label is the node's own, drawn and moved as any other, so hiding it takes the text with it.
 */
function toggledLabel(graph, nodeId, oviName) {
  const toggled = (node) => {
    if (node.label) return Object.fromEntries(Object.entries(node).filter(([key]) => key !== "label" && key !== "etiqueta"));
    return { ...node, label: { text: oviName } };
  };
  return { ...graph, nodos: graph.nodos.map((node) => (node.id === nodeId ? toggled(node) : node)) };
}

/** Change To Read / Write: the other direction, the same centre; the wire stays where it is and the typing marks it broken (Q1). */
const flippedDirection = (graph, nodeId) => Gr.fijarConfig(graph, nodeId, { write: !writesItsObject(nodeOf(graph, nodeId)) });

/** A constant is a block of the catalog whose name says so (`num-const`, `str-const`, `cluster-constant`, `const`...). */
const isConstantNode = (node) => node.tipo === "const" || /-(const|constant)$/.test(node.tipo);

/**
 * Remove and Rewire (Q10): the local and its wire go, and a constant wired to it goes too; a control's terminal stays. A constant
 * that also feeds something else stays: what LabVIEW does there was not measured.
 */
function removedAndRewired(graph, nodeId) {
  const wires = graph.cables.filter((wire) => wire.de.nodo === nodeId || wire.a.nodo === nodeId);
  const others = wires.map((wire) => (wire.de.nodo === nodeId ? wire.a.nodo : wire.de.nodo));
  const feedsOnlyThis = (id) => graph.cables.every((wire) => (wire.de.nodo !== id && wire.a.nodo !== id) || wires.includes(wire));
  const constants = others.filter((id) => id && nodeOf(graph, id) && isConstantNode(nodeOf(graph, id)) && feedsOnlyThis(id));
  return Gr.borrar(graph, [nodeId, ...new Set(constants)]);
}

/** Find ▸ Terminal: the object's terminal and its label are selected on the diagram (Q3). */
function terminalSelected(d, object) {
  return { ...d, menu: null, accion: null, edicion: null, seleccion: [object.id, ...(object.label ? [`${object.id}#etiqueta`] : [])] };
}

/**
 * What the row `id` of the open menu does, as the new state; `null` when the row is not one of this module's. Each edit changes the
 * graph once, so each is one step of undo. `ctx.oviName` is the name Label shows.
 */
export function menuCommand(d, id, ctx) {
  const node = d.menu && nodeOf(d.g, d.menu.nodo);
  if (!isLocalVariable(node) || !id.startsWith(`${MENU_ROOT}.`)) return null;
  const closed = (g) => ({ ...d, g, menu: null });
  const object = linkedObject(d.g, node);
  if (id === row("visible-items.label")) return closed(toggledLabel(d.g, node.id, ctx?.oviName ?? ""));
  if (id === row("change-to-read")) return closed(flippedDirection(d.g, node.id));
  if (id === row("remove-and-rewire")) return { ...closed(removedAndRewired(d.g, node.id)), seleccion: [] };
  if (id === row("find.terminal") && object) return terminalSelected(d, object);
  const itemName = id.startsWith(`${SELECT_ITEM_ROW}.`) ? id.slice(SELECT_ITEM_ROW.length + 1) : undefined;
  if (itemName === undefined || !selectableObjects(d.g).some((candidate) => candidate.name === itemName)) return null;
  return closed(keepLocalsCentred(d.g, Gr.fijarConfig(d.g, node.id, { link: itemName })));
}

// ——— Create ▸ Local Variable on a control or indicator ———

const CREATE_LOCAL_ROW_END = ".create.local-variable";
export const isCreateLocalRow = (id) => id.endsWith(CREATE_LOCAL_ROW_END);

/** What Create ▸ Local Variable makes: linked to the object by its node name, and writing, even for an indicator (look report Q5). */
export const createdLocalConfig = (object) => ({ link: object.name, write: true });

/**
 * Create ▸ Local Variable on the diagram terminal of a control or indicator: the local hangs from the cursor (`pickUp`) until the
 * next click, which centres it. From the panel (`canvas` "panel") the other window does that: see `windowRequest`.
 */
export function createLocalCommand(d, id, pickUp) {
  if (!d.menu || d.menu.canvas === "panel" || !isCreateLocalRow(id)) return null;
  const object = nodeOf(d.g, d.menu.nodo);
  return object?.panel && object.name ? pickUp({ ...d, menu: null }, LOCAL_VARIABLE, createdLocalConfig(object)) : null;
}

// ——— What the other window must do ———

/**
 * The commands of this module's menus that are not an edit of the graph: they bring the other window forward. Returns
 * `{ kind: "find-control", object }` (the Front Panel, with the object selected), `{ kind: "show-panel" }` (Open Front Panel),
 * `{ kind: "create-local", config }` (from the panel's menu: the Block Diagram, with the local hanging from the cursor), or null.
 */
export function windowRequest(d, id) {
  const node = d.menu && nodeOf(d.g, d.menu.nodo);
  if (!node) return null;
  if (d.menu.canvas === "panel" && isCreateLocalRow(id) && node.name) return { kind: "create-local", config: createdLocalConfig(node) };
  if (!isLocalVariable(node) || !id.startsWith(`${MENU_ROOT}.`)) return null;
  if (id === row("open-front-panel")) return { kind: "show-panel" };
  const object = linkedObject(d.g, node);
  return id === row("find.control") && object ? { kind: "find-control", object: object.id } : null;
}
