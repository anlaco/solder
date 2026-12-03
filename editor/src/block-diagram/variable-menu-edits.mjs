// The edits that the menus of the Local Variable (DT-111 §7) and the Global Variable (DT-116 §9) share: both are one
// terminal that reads or writes an item, and LabVIEW gives them the same Visible Items ▸ Label, Change To Read / Write,
// Remove and Rewire and palette row of the item's type (labview-captures/reports/2026-11-28-local-variable-menus.md;
// -2026-11-29-global-variable-behavior.md Q8). Pure functions over a graph.

import * as Gr from "../../../core/model/graph.mjs";
import { esArray, esCluster } from "../../../core/model/types.mjs";

const nodeOf = (graph, id) => graph.nodos.find((candidate) => candidate.id === id);

/** The palette row is named after the item's type (measured on locals: Numeric also for a DBL array, Boolean, String, the cluster's own). */
const CLUSTER_PALETTE = "Cluster, Class, & Variant Palette";
const SCALAR_PALETTES = new Map([["boolean", "Boolean Palette"], ["string", "String Palette"]]);

export function paletteLabel(type) {
  const element = esArray(type) ? type.array : type;
  if (esCluster(element)) return CLUSTER_PALETTE;
  return SCALAR_PALETTES.get(element) ?? "Numeric Palette";
}

/** Labels sorted by character code, as both Select Item menus list them (measured: "Text 2" before "bravo"). */
export const byCharacterCode = (first, second) => (first < second ? -1 : first > second ? 1 : 0);

/** Visible Items ▸ Label: shows the node's own label with `text`, or hides it, taking the text with it. */
export function toggledLabel(graph, nodeId, text) {
  const toggled = (node) => {
    if (node.label) return Object.fromEntries(Object.entries(node).filter(([key]) => key !== "label" && key !== "etiqueta"));
    return { ...node, label: { text } };
  };
  return { ...graph, nodos: graph.nodos.map((node) => (node.id === nodeId ? toggled(node) : node)) };
}

/** Change To Read / Write: the other direction; the wire stays where it is and the typing marks it broken (measured on both). */
export const flippedDirection = (graph, nodeId) => Gr.fijarConfig(graph, nodeId, { write: nodeOf(graph, nodeId).config?.write === false });

/** A constant is a block of the catalog whose name says so (`num-const`, `str-const`, `cluster-constant`, `const`...). */
const isConstantNode = (node) => node.tipo === "const" || /-(const|constant)$/.test(node.tipo);

/**
 * Remove and Rewire (measured on locals, Q10): the node and its wire go, and a constant wired to it goes too; a control's
 * terminal stays. A constant that also feeds something else stays: what LabVIEW does there was not measured.
 */
export function removedAndRewired(graph, nodeId) {
  const wires = graph.cables.filter((wire) => wire.de.nodo === nodeId || wire.a.nodo === nodeId);
  const others = wires.map((wire) => (wire.de.nodo === nodeId ? wire.a.nodo : wire.de.nodo));
  const feedsOnlyThis = (id) => graph.cables.every((wire) => (wire.de.nodo !== id && wire.a.nodo !== id) || wires.includes(wire));
  const constants = others.filter((id) => id && nodeOf(graph, id) && isConstantNode(nodeOf(graph, id)) && feedsOnlyThis(id));
  return Gr.borrar(graph, [nodeId, ...new Set(constants)]);
}
