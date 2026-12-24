// The changes to a Formula Node's terminals (DT-152), which keep each wire with its terminal: a port is named by the terminal's place in its
// side's list, so what is after one that goes is renumbered. As LabVIEW does (measured, labview-captures/reports/
// 2026-12-24-formula-node-look-editing.md C): a terminal changed from input to output stays where it is and its wire is left broken.

import { formulaOf, formulaPort, terminalOfPort } from "./formula-node.ts";
import type { DiagramNode, Direction, FormulaConfig, FormulaTerminal, Graph, NodeId, TerminalEnd, WireEnd } from "../graph-shapes.ts";

/** Which terminal of a node: its direction and its place in that list. */
export interface TerminalPlace {
  dir: Direction;
  index: number;
}

type PlaceOfPort = (node: DiagramNode, port: string) => [number, number];
type Side = NonNullable<FormulaTerminal["side"]>;

const listOf = (dir: Direction): "inputs" | "outputs" => (dir === "in" ? "inputs" : "outputs");
export const sideOf = (terminal: FormulaTerminal, dir: Direction): Side => terminal.side ?? (dir === "in" ? "left" : "right");
/** The terminal a port is, `output-1`. */
export const placeOfPort = (port: string): TerminalPlace => ({ dir: port.startsWith("input") ? "in" : "out", index: terminalOfPort(port) });

export const terminalAt = (node: DiagramNode, { dir, index }: TerminalPlace): FormulaTerminal | undefined => formulaOf(node)[listOf(dir)][index];

function withFormula(g: Graph, id: NodeId, change: (formula: FormulaConfig) => FormulaConfig): Graph {
  return { ...g, nodos: g.nodos.map((node) => (node.id === id ? { ...node, config: { ...node.config, formula: change(formulaOf(node)) } } : node)) };
}

const nodeOf = (g: Graph, id: NodeId): DiagramNode => {
  const node = g.nodos.find((candidate) => candidate.id === id);
  if (!node) throw new Error(`The Formula Node ${id} is not in the diagram.`);
  return node;
};

export const withText = (g: Graph, id: NodeId, text: string): Graph => withFormula(g, id, (formula) => ({ ...formula, text }));

export const withScrollbar = (g: Graph, id: NodeId, isShown: boolean): Graph =>
  withFormula(g, id, ({ scrollbar: _was, ...formula }) => (isShown ? { ...formula, scrollbar: true } : formula));

/** A new terminal with no name yet, and its place. */
export function withTerminalAdded(g: Graph, id: NodeId, dir: Direction, side: Side, at: number): { g: Graph; place: TerminalPlace } {
  const place = { dir, index: formulaOf(nodeOf(g, id))[listOf(dir)].length };
  return { g: withFormula(g, id, (formula) => ({ ...formula, [listOf(dir)]: [...formula[listOf(dir)], { name: "", side, at }] })), place };
}

/** The terminal with `changes`: its name, or where it is. */
export const withTerminalChanged = (g: Graph, id: NodeId, { dir, index }: TerminalPlace, changes: Partial<FormulaTerminal>): Graph =>
  withFormula(g, id, (formula) => ({ ...formula, [listOf(dir)]: formula[listOf(dir)].map((terminal, k) => (k === index ? { ...terminal, ...changes } : terminal)) }));

/** The node without the terminal: its wire is left broken and those of the ones after it follow them. */
export function withoutTerminal(g: Graph, id: NodeId, { dir, index }: TerminalPlace, placeOf: PlaceOfPort): Graph {
  const node = nodeOf(g, id);
  const moved = (end: WireEnd, endDir: Direction): WireEnd => {
    if (end.nodo !== id || endDir !== dir) return end;
    const own = terminalOfPort(end.puerto!);
    if (own === index) return { suelto: placeOf(node, end.puerto!) };
    return own < index ? end : ({ ...end, puerto: formulaPort(dir, own - 1) } as TerminalEnd);
  };
  const cables = g.cables.map((wire) => ({ ...wire, de: moved(wire.de, "out"), a: moved(wire.a, "in") }));
  return withFormula({ ...g, cables }, id, (formula) => ({ ...formula, [listOf(dir)]: formula[listOf(dir)].filter((_, k) => k !== index) }));
}

/** An input made an output, or the other way round, where it was. */
export function withDirectionChanged(g: Graph, id: NodeId, place: TerminalPlace, placeOf: PlaceOfPort): Graph {
  const terminal = terminalAt(nodeOf(g, id), place);
  if (!terminal) return g;
  const other: Direction = place.dir === "in" ? "out" : "in";
  const kept = { ...terminal, side: sideOf(terminal, place.dir) };
  return withFormula(withoutTerminal(g, id, place, placeOf), id, (formula) => ({ ...formula, [listOf(other)]: [...formula[listOf(other)], kept] }));
}
