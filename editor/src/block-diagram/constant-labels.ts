// Visible Items ▸ Label of a constant (labview-captures/reports/2027-01-02-constant-labels.md): hidden until it is asked for, then empty and with the
// caret in it; left empty, there is none. Hidden again it keeps its text, which still names the constant's data: a user event is called by it
// (DT-185) and a Bundle's element too (DT-161). The same for every constant whose menu was measured.

import * as Et from "../common/labels.mjs";
import type { DiagramNode, Graph, NodeId } from "../../../core/model/graph-shapes.ts";

/** The menus of the constants that have the row. VISA's has it too, and its label was not measured: taken for the same. */
const MENUS = new Set([
  "context.numeric-constant", "context.string-constant", "context.boolean-constant", "context.enum-constant", "context.ring-constant", "context.array-constant", "context.cluster-constant",
  "context.path-constant", "context.empty-path-constant", "context.not-a-path-constant", "context.visa-constant",
]);
const ROW = ".visible-items.label";

/** The diagram's state as far as this file goes. */
interface DiagramState {
  g: Graph;
  menu: { raiz: string; nodo: NodeId } | null;
}

/** Whether the label of a constant, or of any node with one, is drawn. */
export const isLabelHidden = (node: DiagramNode): boolean => node.label?.hidden === true;

const nodeOf = (d: DiagramState): DiagramNode | undefined => (d.menu && MENUS.has(d.menu.raiz) ? d.g.nodos.find(({ id }) => id === d.menu!.nodo) : undefined);
const changed = (g: Graph, node: DiagramNode): Graph => ({ ...g, nodos: g.nodos.map((other) => (other.id === node.id ? node : other)) });

/** The row's tick. */
export function menuMarks(d: DiagramState): string[] {
  const node = nodeOf(d);
  return node?.label && !isLabelHidden(node) ? [`${d.menu!.raiz}${ROW}`] : [];
}

/** The row picked: shows the label or hides it. Null for any other row. */
export function menuCommand(d: DiagramState, id: string): object | null {
  const node = nodeOf(d);
  if (!node || id !== `${d.menu!.raiz}${ROW}`) return null;
  if (!node.label) {
    const labelled = { ...node, label: { text: "" } };
    return { ...d, g: changed(d.g, labelled), menu: null, seleccion: [], edicion: { ...Et.editar(labelled), nuevo: true } };
  }
  // One that is shown again is not being typed.
  const label = isLabelHidden(node) ? { text: node.label.text } : { text: node.label.text, hidden: true };
  return { ...d, g: changed(d.g, { ...node, label }), menu: null };
}

/** What a constant keeps when its label stops being typed: none when nothing is in it. */
export function withoutEmptyLabel(g: Graph, id: NodeId): Graph {
  const node = g.nodos.find((candidate) => candidate.id === id);
  if (!node?.label || node.label.text !== "" || !isConstant(node)) return g;
  const { label: _label, ...unlabelled } = node;
  return changed(g, unlabelled);
}

export const isConstant = ({ tipo }: DiagramNode): boolean => tipo === "const" || /-(const|constant)$/.test(tipo);

/** Where the label of a constant goes until it is moved: on top of its box, by its left edge (measured). */
export const labelPlace = (_box: unknown, size: { alto: number }): [number, number] => [0, -size.alto];
