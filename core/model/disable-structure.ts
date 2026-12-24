// The Diagram Disable and the Conditional Disable Structures (DT-150): frames of which one is compiled and the others are as if they
// were not there. What is active is decided here, on the graph, before the types that run and the compiler: `withActiveFrames` leaves
// each structure as a sequence of its one active frame, since LabVIEW holds its outputs until the frame ends and starts it when all its
// inputs are there (measured in LabVIEW 2026 Q3, labview-captures/reports/2026-12-24-disable-structures.md).

import type { ConditionalSymbols } from "./conditional-symbols.ts";
import type { DataType } from "./types.ts";
import type { DiagramNode, Frame, Graph, NodeId, SymbolCondition, TerminalEnd, Wire } from "./graph-shapes.ts";

export const DIAGRAM_DISABLE = "diagram-disable-structure";
export const CONDITIONAL_DISABLE = "conditional-disable-structure";

export const isDisableStructure = (node: DiagramNode | undefined): node is DiagramNode => node?.tipo === DIAGRAM_DISABLE || node?.tipo === CONDITIONAL_DISABLE;

/** The frames of a Disable structure (on a tunnel `marcos` is a count instead, never asked for here). */
export const disableFrames = (structure: DiagramNode): Frame[] => (Array.isArray(structure.config?.marcos) ? structure.config.marcos : []);

/** Whether a condition holds; a symbol nobody defined equals nothing (measured: FOO==1 is false, with no error). */
const holds = ({ symbol, operator, value }: SymbolCondition, symbols: ConditionalSymbols): boolean => {
  const isEqual = Object.hasOwn(symbols, symbol) && symbols[symbol] === value;
  return operator === "==" ? isEqual : !isEqual;
};

/** Whether the conditions of a frame hold together: each run of them joined by AND first, then those runs by OR (measured, reports/2026-12-24-elementary-math.md). */
export function conditionsHold(conditions: readonly SymbolCondition[], symbols: ConditionalSymbols): boolean {
  const alternatives: SymbolCondition[][] = [];
  conditions.forEach((condition, index) => {
    if (index === 0 || condition.join === "or") alternatives.push([condition]);
    else alternatives.at(-1)!.push(condition);
  });
  return alternatives.some((together) => together.every((condition) => holds(condition, symbols)));
}

/** The index of the frame that is compiled, or -1: the enabled one, or the first whose conditions hold and else the Default. */
export function activeFrameOf(structure: DiagramNode, symbols: ConditionalSymbols): number {
  const frames = disableFrames(structure);
  if (structure.tipo === DIAGRAM_DISABLE) return frames.findIndex((frame) => frame.enabled);
  const held = frames.findIndex((frame) => conditionsHold(frame.conditions ?? [], symbols));
  return held >= 0 ? held : frames.findIndex((frame) => frame.default);
}

/** What keeps a Disable structure from running, in our own words. */
export interface DisableProblem {
  node: NodeId;
  text: string;
}

/** A structure with no active frame, a condition left empty, or no Default, which LabVIEW asks for even when a condition holds. */
export function disableStructureProblems(g: Graph): DisableProblem[] {
  return g.nodos.filter(isDisableStructure).flatMap((structure) => {
    const frames = disableFrames(structure);
    const problem = (text: string): DisableProblem[] => [{ node: structure.id, text }];
    if (structure.tipo === DIAGRAM_DISABLE) return frames.some((frame) => frame.enabled) ? [] : problem("Diagram Disable Structure: no subdiagram is enabled.");
    if (frames.some((frame) => !frame.default && !frame.conditions?.length)) return problem("Conditional Disable Structure: a subdiagram has no condition.");
    return frames.some((frame) => frame.default) ? [] : problem("Conditional Disable Structure: it has no Default subdiagram.");
  });
}

/** For each node inside a Disable structure, however deep, the outermost one whose frame around it is not the active one: that one stays. */
function structuresLeavingOut(g: Graph, symbols: ConditionalSymbols): (node: DiagramNode) => DiagramNode | undefined {
  const byId = new Map(g.nodos.map((node) => [node.id, node]));
  const active = new Map(g.nodos.filter(isDisableStructure).map((structure) => [structure.id, activeFrameOf(structure, symbols)]));
  return (node) => {
    let outermost: DiagramNode | undefined;
    for (let inner: DiagramNode | undefined = node; inner?.dentro !== undefined; inner = byId.get(inner.dentro)) {
      const frame = active.get(inner.dentro);
      if (frame !== undefined && inner.marco !== undefined && inner.marco !== frame) outermost = byId.get(inner.dentro);
    }
    return outermost;
  };
}

/** What the transformation asks of whoever knows the catalog and the types of the whole diagram. */
export interface ActiveFramesContext {
  symbols: ConditionalSymbols;
  isPanelObject(node: DiagramNode): boolean;
  /** The type a tunnel gives, for the default it gives when the active frame does not wire it. */
  typeOfOutput(tunnel: DiagramNode): DataType | undefined;
}

/**
 * The graph with only the active frame of each Disable structure, which becomes a sequence of that one frame. A panel object whose terminal is in
 * another frame is still on the panel, with its value: its terminal stays, with no wire and marked `leftOut`, so that nothing reads nor writes it.
 */
export function withActiveFrames(g: Graph, { symbols, isPanelObject, typeOfOutput }: ActiveFramesContext): Graph {
  const structures = new Map(g.nodos.filter(isDisableStructure).map((structure) => [structure.id, activeFrameOf(structure, symbols)]));
  if (!structures.size) return g;
  const structureLeavingOut = structuresLeavingOut(g, symbols);
  const leftOut = new Set<NodeId>();
  const asSequence = (node: DiagramNode): DiagramNode => (structures.has(node.id) ? { ...node, tipo: "stacked-sequence", config: { marcos: [{}], activo: 0 } } : node);
  const inActiveFrame = (original: DiagramNode): DiagramNode => {
    const node = asSequence(original);
    if (node.dentro === undefined || !structures.has(node.dentro)) return node;
    if (node.tipo === "case-tunnel-out") return { ...node, tipo: "tunnel-out", config: node.config?.["use-default"] ? { "use-default": true, defaultType: typeOfOutput(node) } : {} };
    return node.marco === undefined ? node : { ...node, marco: 0 };
  };
  const nodos = g.nodos.flatMap((node): DiagramNode[] => {
    const structure = structureLeavingOut(node);
    if (!structure) return [inActiveFrame(node)];
    leftOut.add(node.id);
    return isPanelObject(node) ? [{ ...node, dentro: structure.id, marco: 0, config: { ...node.config, leftOut: true } }] : [];
  });
  const tunnels = new Map(g.nodos.filter((node) => node.tipo === "case-tunnel-out" && structures.has(node.dentro!)).map((node) => [node.id, `x-${structures.get(node.dentro!)}`]));
  const cables = g.cables.flatMap((wire): Wire[] => {
    if (leftOut.has(wire.de.nodo!) || leftOut.has(wire.a.nodo!)) return [];
    const port = tunnels.get(wire.a.nodo!);
    if (port === undefined) return [wire];
    // The other frames' wires into the tunnel go, those straight from an input tunnel too.
    return wire.a.puerto === port ? [{ ...wire, a: { ...wire.a, puerto: "x" } as TerminalEnd }] : [];
  });
  return { ...g, nodos, cables };
}
