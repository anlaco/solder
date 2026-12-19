// The Local Variable (DT-111): a node linked to a control or indicator of its own OVI by the object's node name, which
// reads or writes the very value the object's terminal does. Measured in LabVIEW 2026 Q3:
// labview-captures/reports/2026-11-28-local-variable-behavior.md. A pure module, shared by the editor, the compiler
// and the tests.

import type { PortWithoutDirection } from "./catalog-shapes.ts";
import type { DiagramNode, Direction, Graph, NodeId } from "./graph-shapes.ts";

export const LOCAL_VARIABLE = "local-variable";

/** What breaks an OVI because of a local or a global node, as LabVIEW's Error List words it, and our own details. */
export interface VariableProblem {
  node: NodeId;
  text: string;
  details: string;
  onPanel?: boolean;
}

/** The one terminal of a local: an input when it writes, an output when it reads; its type is the linked object's. */
const VALUE_PORT: Readonly<PortWithoutDirection> = Object.freeze({ name: "value", label: "", type: Object.freeze({ var: "V" }) });

/** Whether a local writes its object (LabVIEW's default for one placed from the palette) or reads it. */
export const writesItsObject = (node: DiagramNode): boolean => node.config?.write !== false;

/** The local's ports in the direction `direction` ("in" or "out"), as the catalog's `puertos` asks for them. */
export function localVariablePorts(node: DiagramNode, direction: Direction): PortWithoutDirection[] {
  const hasValueHere = (direction === "in") === writesItsObject(node);
  return hasValueHere ? [{ ...VALUE_PORT }] : [];
}

/** The panel object a local is linked to, or undefined when it has no item or its item is not on the panel. */
export const linkedObject = (graph: Graph, node: DiagramNode): DiagramNode | undefined => (node.config?.link ? graph.nodos.find((candidate) => candidate.name === node.config!.link) : undefined);

/** The locals of an OVI, at any depth (a structure's frames hold their nodes in the same list). */
export const localsOf = (graph: Graph): DiagramNode[] => graph.nodos.filter((node) => node.tipo === LOCAL_VARIABLE);

/** The latch mechanical actions (Q6: actions 3 to 5 break a VI with a local; the three Switch actions are allowed). */
const isLatch = (mechanicalAction: unknown): boolean => typeof mechanicalAction === "string" && mechanicalAction.startsWith("latch");

/**
 * What breaks an OVI because of its locals, as LabVIEW's Error List words each item (Q6, Q7), with details in our own
 * words: `{ node, text, details, onPanel }`. `mechanicalActionOf(panelObject)` gives a Boolean control's mechanical
 * action; `isWired(node)` whether the local's terminal has a wire; `oviName` is the OVI's file name, which LabVIEW
 * quotes for a local with no item.
 */
export function localVariableProblems(
  graph: Graph,
  { oviName, mechanicalActionOf, isWired }: { oviName: string; mechanicalActionOf: (panelObject: DiagramNode) => unknown; isWired: (node: DiagramNode) => boolean },
): VariableProblem[] {
  const problems: VariableProblem[] = [];
  const latchedObjects = new Set<NodeId>();
  for (const local of localsOf(graph)) {
    const object = linkedObject(graph, local);
    if (!isWired(local)) {
      problems.push({ node: local.id, text: `Local Variable '${oviName}': This variable is not connected to anything.`, details: UNWIRED_DETAILS });
    }
    if (!object) {
      problems.push({ node: local.id, text: `Local Variable '${oviName}': No item with this name`, details: NO_ITEM_DETAILS });
      continue;
    }
    if (isLatch(mechanicalActionOf(object)) && !latchedObjects.has(object.id)) {
      latchedObjects.add(object.id);
      const label = object.label?.text ?? "";
      problems.push({ node: object.id, text: `Boolean '${label}': Boolean latch action is incompatible with local variables`, details: LATCH_DETAILS, onPanel: true });
    }
  }
  return problems;
}

const UNWIRED_DETAILS = "Nothing is wired to this local variable, so it does no work. Wire its terminal or delete it.";
const NO_ITEM_DETAILS = "This local variable names no control or indicator of the front panel. Choose one with Select Item.";
const LATCH_DETAILS =
  "A Boolean with a latch mechanical action goes back to its default when it is read, so a local variable would take " +
  "that reading from its terminal. Change the mechanical action to a switch, or remove the local variables.";
