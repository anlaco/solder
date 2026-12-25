// What Create SubOVI takes out of a diagram, what stays, and what crosses the border between the two (DT-164 §3), as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-25-create-subvi-1-basic.md and -2-hard-cases.md). It builds nothing: create-subovi.ts makes the two diagrams from it.

import { ambitoDe, conContenido, conectado, marcoDe } from "./graph.ts";
import { EVENT_STRUCTURE } from "./event-structure.ts";
import type { Catalog } from "./catalog-shapes.ts";
import type { DiagramNode, Graph, NodeId, TerminalEnd, WireId } from "./graph-shapes.ts";

/** A value that comes in: its source in the caller, and where it goes among what is taken out. */
export interface Input {
  source: TerminalEnd;
  sinks: TerminalEnd[];
}

/** A value that goes out: its source, which is taken out or is that of an input that only passes through, and where it goes in the caller. */
export interface Output {
  source: TerminalEnd;
  sinks: TerminalEnd[];
  /** The indicator selected with the code, which gives the output its name (measured). */
  indicator?: DiagramNode;
  /** A wire's own output is named by its type, whatever name its value has (measured). */
  isUnnamed?: boolean;
}

export interface Boundary {
  /** Every node that goes, with what the structures among them hold. */
  taken: ReadonlySet<NodeId>;
  /** Those of them that are in no other: the ones selected. */
  roots: DiagramNode[];
  /** What was selected and stays in the caller: terminals of the panel and references. */
  staying: DiagramNode[];
  /** Where the call goes: the structure and the frame, if it is in one. */
  scope: Scope;
  /** The middle of what the call takes the place of, when that is a wire. */
  middle?: { x: number; y: number };
  inputs: Input[];
  outputs: Output[];
}

/** A structure and its frame, as the nodes in it say them; nothing for the diagram itself. */
export type Scope = Pick<DiagramNode, "dentro" | "marco" | "region">;

export type Refusal = "nothing" | "several-scopes";

/** The blocks whose value is of the OVI they are in: they stay, and the value goes through the connector (measured). */
const REFERENCES_OF_THIS_OVI = new Set(["control-reference", "vi-server-reference"]);
export const isReferenceOfThisOvi = (node: DiagramNode): boolean => REFERENCES_OF_THIS_OVI.has(node.tipo);
const LOOPS = new Set(["for-loop", "while-loop"]);

export const terminalKey = ({ nodo, puerto }: TerminalEnd): string => `${nodo}.${puerto}`;

/** What leaves the diagram and what crosses, for the nodes `selected`; or why there is nothing to take out. */
export function boundaryOf(g: Graph, cat: Catalog, selected: Iterable<NodeId>): Boundary | { refused: Refusal } {
  const byId = new Map(g.nodos.map((node) => [node.id, node]));
  const isBorder = (node: DiagramNode): boolean => !!cat.bloque(node.tipo).borde || node.tipo === "loop-iteration";
  const all = conContenido(g, [...selected].filter((id) => byId.has(id)));
  // A tunnel, a shift register or an iteration terminal without its structure is no part to take out: alone, nothing happens (measured).
  const roots = g.nodos.filter((node) => all.has(node.id) && !all.has(node.dentro as NodeId) && !isBorder(node));
  if (!roots.length) return { refused: "nothing" };
  if (roots.some((node) => node.dentro !== roots[0].dentro || node.marco !== roots[0].marco)) return { refused: "several-scopes" };
  const stays = (node: DiagramNode): boolean => !!cat.bloque(node.tipo).panel || isReferenceOfThisOvi(node);
  const [staying, leaving] = [roots.filter(stays), roots.filter((node) => !stays(node))];
  const taken = conContenido(g, leaving.map((node) => node.id));
  const [{ dentro, marco }] = roots;
  const region = roots.every((node) => node.region === roots[0].region) ? roots[0].region : undefined;
  return { taken, roots: leaving, staying, scope: { dentro, marco, region }, ...crossings(g, taken, new Set(staying.map((node) => node.id)), byId) };
}

function crossings(g: Graph, taken: ReadonlySet<NodeId>, staying: ReadonlySet<NodeId>, byId: ReadonlyMap<NodeId, DiagramNode>): Pick<Boundary, "inputs" | "outputs"> {
  const [inputs, outputs] = [new Map<string, Input>(), new Map<string, Output>()];
  const at = <Crossing extends Input | Output>(crossingsOf: Map<string, Crossing>, source: TerminalEnd): Crossing => {
    const key = terminalKey(source);
    if (!crossingsOf.has(key)) crossingsOf.set(key, { source, sinks: [] } as unknown as Crossing);
    return crossingsOf.get(key)!;
  };
  // A control or a reference that was selected comes in even with nothing wired to it (measured on a lone control).
  for (const { de, a } of g.cables.filter(conectado)) {
    const isIndicator = staying.has(a.nodo);
    const [comesFromInside, goesInside] = [taken.has(de.nodo), taken.has(a.nodo) || isIndicator];
    if (!comesFromInside && (goesInside || staying.has(de.nodo))) at(inputs, de);
    if (!comesFromInside && taken.has(a.nodo)) at(inputs, de).sinks.push(a);
    // One output for each source, however many places it goes to; the indicators that were selected, one each (measured).
    if (isIndicator) outputs.set(`${terminalKey(de)}>${a.nodo}`, { source: de, sinks: [a], indicator: byId.get(a.nodo) });
    else if (!goesInside && (comesFromInside || staying.has(de.nodo))) at(outputs, de).sinks.push(a);
  }
  return { inputs: [...inputs.values()], outputs: [...outputs.values()] };
}

/** Create SubOVI from Selected Wires: each source comes in once and goes out to the wires selected of it; its other branches stay as they are (measured). */
export function boundaryOfWires(g: Graph, cat: Catalog, wires: Iterable<WireId>, middle: { x: number; y: number }): Boundary | { refused: Refusal } {
  const selected = new Set(wires);
  const chosen = g.cables.filter(conectado).filter((wire) => selected.has(wire.id));
  if (!chosen.length) return { refused: "nothing" };
  const scopes = chosen.map(({ de }): Scope => ({ dentro: ambitoDe(g, cat, de.nodo, de.puerto, "out"), marco: marcoDe(g, cat, de.nodo, de.puerto, "out") }));
  if (scopes.some(({ dentro, marco }) => dentro !== scopes[0].dentro || marco !== scopes[0].marco)) return { refused: "several-scopes" };
  const outputs = new Map<string, Output>();
  for (const { de, a } of chosen) {
    const key = terminalKey(de);
    outputs.set(key, { source: de, sinks: [...(outputs.get(key)?.sinks ?? []), a], isUnnamed: true });
  }
  return { taken: new Set(), roots: [], staying: [], scope: scopes[0], middle, inputs: [...outputs.values()].map(({ source }) => ({ source, sinks: [] })), outputs: [...outputs.values()] };
}

/** The node of the scope of `scope` that `node` is or is in, or undefined when it is of another. */
function inScope(byId: ReadonlyMap<NodeId, DiagramNode>, node: DiagramNode | undefined, scope: Scope): DiagramNode | undefined {
  let current = node;
  while (current && current.dentro !== scope.dentro) current = byId.get(current.dentro as NodeId);
  return current;
}

/**
 * Whether a value that leaves what is taken out comes back into it, in the same scope: a call cannot wait for what it gives itself. By a shift register or a
 * Feedback Node it comes back at the next turn, and that is no cycle (measured).
 */
export function hasCycle(g: Graph, { roots, scope, inputs, outputs }: Boundary): boolean {
  const byId = new Map(g.nodos.map((node) => [node.id, node]));
  const outside = (id: NodeId): DiagramNode | undefined => inScope(byId, byId.get(id), scope);
  const next = new Map<NodeId, Set<NodeId>>();
  for (const { de, a } of g.cables.filter(conectado)) {
    const [from, to] = [outside(de.nodo), outside(a.nodo)];
    if (!from || !to || from === to || to.tipo === "feedback-node") continue;
    next.set(from.id, (next.get(from.id) ?? new Set()).add(to.id));
  }
  const own = new Set(roots.map((node) => node.id));
  const sources = new Set(inputs.map(({ source }) => outside(source.nodo)?.id));
  const reached = new Set<NodeId>();
  const waiting = outputs.flatMap(({ sinks }) => sinks.map((sink) => outside(sink.nodo))).filter((node) => node && node.tipo !== "feedback-node").map((node) => node!.id);
  while (waiting.length) {
    const id = waiting.pop()!;
    if (reached.has(id) || own.has(id)) continue;
    reached.add(id);
    waiting.push(...(next.get(id) ?? []));
  }
  return [...reached].some((id) => sources.has(id));
}

/** What LabVIEW warns of before it goes on, since the program may not do the same (measured). */
export interface Warnings {
  /** The terminals of the panel in a loop that is taken out: their value comes in, or goes out, once. */
  terminalsInLoops: DiagramNode[];
  hasEventStructure: boolean;
}

export function warningsOf(g: Graph, cat: Catalog, { taken }: Boundary): Warnings {
  const byId = new Map(g.nodos.map((node) => [node.id, node]));
  const isInTakenLoop = (node: DiagramNode): boolean => {
    const holder = byId.get(node.dentro as NodeId);
    return !!holder && taken.has(holder.id) && (LOOPS.has(holder.tipo) || isInTakenLoop(holder));
  };
  const inside = g.nodos.filter((node) => taken.has(node.id));
  return { terminalsInLoops: inside.filter((node) => cat.bloque(node.tipo).panel && isInTakenLoop(node)), hasEventStructure: inside.some((node) => node.tipo === EVENT_STRUCTURE) };
}

