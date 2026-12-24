// Adding and removing the stacked elements of a shift register's left terminal (DT-149 §3), as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-24-stacked-shift-registers.md Q5, Q6): a wire stays with its element, which becomes
// one turn older or newer; the wires of an element that goes are left broken.

import { elementOfPort, portOnElement, registerElements, withRegisterElements } from "./shift-register.ts";
import type { DiagramNode, Graph, NodeId, TerminalEnd, Wire, WireEnd } from "./graph-shapes.ts";

/** Where the loose end of a wire that loses its terminal goes. */
type PlaceOfPort = (left: DiagramNode, port: string) => [number, number];

const leftOf = (g: Graph, leftId: NodeId): DiagramNode => {
  const left = g.nodos.find((node) => node.id === leftId);
  if (!left) throw new Error(`The shift register ${leftId} is not in the diagram.`);
  return left;
};

/** Each end on the terminal `leftId` as `change` gives it, from the element it is on. */
function withChangedEnds(g: Graph, leftId: NodeId, change: (end: TerminalEnd, element: number) => WireEnd): Wire[] {
  const changed = (end: WireEnd): WireEnd => (end.nodo === leftId ? change(end as TerminalEnd, elementOfPort(end.puerto!)) : end);
  return g.cables.map((wire) => (wire.de.nodo === leftId || wire.a.nodo === leftId ? { ...wire, de: changed(wire.de), a: changed(wire.a) } : wire));
}

const withStack = (g: Graph, leftId: NodeId, count: number, cables: Wire[]): Graph => ({ ...g, cables, nodos: g.nodos.map((node) => (node.id === leftId ? withRegisterElements(node, count) : node)) });

/** `count` new elements before the one at `position`; at the end when it is past the last. */
export function insertElements(g: Graph, leftId: NodeId, position: number, count = 1): Graph {
  const cables = withChangedEnds(g, leftId, (end, element) => (element < position ? end : { ...end, puerto: portOnElement(end.puerto, element + count) }));
  return withStack(g, leftId, registerElements(leftOf(g, leftId)) + count, cables);
}

/** The terminal without the element at `position`; the only one there is stays. */
export function removeElement(g: Graph, leftId: NodeId, position: number, placeOf: PlaceOfPort): Graph {
  const left = leftOf(g, leftId);
  if (registerElements(left) === 1) return g;
  const cables = withChangedEnds(g, leftId, (end, element) => {
    if (element === position) return { suelto: placeOf(left, end.puerto) };
    return element < position ? end : { ...end, puerto: portOnElement(end.puerto, element - 1) };
  });
  return withStack(g, leftId, registerElements(left) - 1, cables);
}

/** Whether an element has a wire on either side. */
export const isElementWired = (g: Graph, leftId: NodeId, element: number): boolean =>
  g.cables.some(({ de, a }) => [de, a].some((end) => end.nodo === leftId && elementOfPort(end.puerto!) === element));

/**
 * The left registers with some of their elements started and not all, which LabVIEW refuses to run (Q2): the loop
 * would start with some values given and some left from its last run.
 */
export function partlyInitializedRegisters(g: Graph): DiagramNode[] {
  return g.nodos.filter((node) => {
    const elements = node.tipo === "shift-register-left" ? registerElements(node) : 1;
    if (elements === 1) return false;
    const started = new Set(g.cables.filter((wire) => wire.a.nodo === node.id).map((wire) => wire.a.puerto)).size;
    return started > 0 && started < elements;
  });
}

export const PARTLY_INITIALIZED_REASON = "Shift Register: some of its elements have an initial value and others do not. Wire one to every element, or to none.";
