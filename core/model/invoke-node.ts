// The Invoke Node (DT-184): one method of a class. An OVI's takes a reference to it (DT-181); a panel object's is linked to it, as an implicit Property Node is
// (DT-072). Its terminals come from the method: a row for the method itself, which is an output when it gives a value, and one for each parameter.

import { listClassOf } from "./list-controls.ts";
import { APPLICATION_CLASS, OVI_CLASS } from "./ovi-server-reference.ts";
import { TREE_CLASS, TREE_METHODS } from "./tree-methods.ts";
import { VARIANT } from "./types.ts";
import type { Port, Ports } from "./catalog-shapes.ts";
import type { DiagramNode, Graph } from "./graph-shapes.ts";
import type { DataType } from "./types.ts";

export const INVOKE_NODE = "invoke-node";
export { OVI_CLASS };
/** The class of a node from the palette, until it is wired or another is chosen (measured: "App", with no method). */
export const UNSET_CLASS = APPLICATION_CLASS;
/** The class of a node linked to a panel object that has no methods of its own here: the one whose methods every panel object has. */
export const CONTROL_CLASS = "Control";

export const METHOD = {
  run: "Run OVI", abort: "Abort OVI", setValue: "Control Value:Set", getValue: "Control Value:Get", reinitializeAll: "Default Values:Reinitialize All To Default", reinitialize: "Reinitialize To Default",
} as const;

export interface MethodParameter {
  name: string;
  label: string;
  type: DataType;
  /** What it is when nothing is wired to it; one with none is required. */
  default?: number;
}

export interface Method {
  name: string;
  /** What the node shows in the method's own row. */
  label: string;
  parameters: MethodParameter[];
  /** The type of what the method gives, in its own row. */
  gives?: DataType;
}

const CONTROL_NAME: MethodParameter = { name: "control-name", label: "Control Name", type: "string" };

const REINITIALIZE: Method = { name: METHOD.reinitialize, label: "Reinit To Default", parameters: [] };

/** The methods that run, by class, measured on 2026-12-31 (labview-captures/reports/2026-12-31-invoke-node.md). */
export const METHODS: Readonly<Record<string, readonly Method[]>> = {
  [OVI_CLASS]: [
    { name: METHOD.run, label: "Run OVI", parameters: [{ name: "wait-until-done", label: "Wait Until Done", type: "boolean", default: 1 }, { name: "auto-dispose-ref", label: "Auto Dispose Ref", type: "boolean", default: 0 }] },
    { name: METHOD.abort, label: "Abort OVI", parameters: [] },
    { name: METHOD.setValue, label: "Ctrl Val.Set", parameters: [CONTROL_NAME, { name: "value", label: "Value", type: VARIANT }] },
    { name: METHOD.getValue, label: "Ctrl Val.Get", parameters: [CONTROL_NAME], gives: VARIANT },
    { name: METHOD.reinitializeAll, label: "Default Vals.Reinit All", parameters: [] },
  ],
  [CONTROL_CLASS]: [REINITIALIZE],
  [TREE_CLASS]: [...TREE_METHODS, REINITIALIZE],
};

/** The class of a node linked to the panel object of type `block`: its own when that has methods that run. */
export const linkedClassOf = (block: string): string => (listClassOf(block) === TREE_CLASS ? TREE_CLASS : CONTROL_CLASS);

/** Whether `method` can run with a reference: Reinitialize To Default only runs linked to its object. */
export const runsByReference = (method: string): boolean => method !== METHOD.reinitialize;

const TREE_METHOD_NAMES = new Set(TREE_METHODS.map(({ name }) => name));
export const isTreeMethod = (method: string | undefined): boolean => method !== undefined && TREE_METHOD_NAMES.has(method);

export const METHOD_RESULT_PORT = "method";

/** The method of an Invoke Node, or undefined when it has none, or one that does not run. */
export const methodOf = (node: DiagramNode): Method | undefined => METHODS[String(node.config?.class)]?.find(({ name }) => name === node.config?.method);

export const isInvokeOf = (node: DiagramNode, ...methods: string[]): boolean => node.tipo === INVOKE_NODE && methods.includes(String(node.config?.method));

/** Whether it is linked to a panel object, and so has no reference (LabVIEW's implicit node). */
export const isLinkedInvoke = (node: DiagramNode): boolean => node.tipo === INVOKE_NODE && (typeof node.config?.link === "string" || node.config?.class === CONTROL_CLASS);

/** The configuration of a node of `className` with `method`, or with none if that class does not have it. */
export const invokeConfig = (className: string, method: string | null, link: string | null = null) => ({ class: className, method, link });

/** The ports of an Invoke Node: the reference's, unless it is linked to a panel object, the error's and the method's. */
export function invokeNodePorts(node: DiagramNode): Ports {
  const method = methodOf(node);
  const hasReference = !isLinkedInvoke(node);
  const reference: DataType = { refnum: String(node.config?.class ?? UNSET_CLASS) };
  const parameters = (method?.parameters ?? []).map(({ name, label, type, default: unwired }): Port => ({ name, label, type, dir: "in", ...(unwired !== undefined && { optional: true, default: unwired }) }));
  return {
    in: [...(hasReference ? [{ name: "reference", label: "reference", type: reference, dir: "in" } as Port] : []), { name: "error-in", label: "error in (no error)", type: "error", default: 0, dir: "in" }, ...parameters],
    out: [
      ...(hasReference ? [{ name: "reference-out", label: "reference out", type: reference, dir: "out" } as Port] : []), { name: "error-out", label: "error out", type: "error", dir: "out" },
      ...(method?.gives ? [{ name: METHOD_RESULT_PORT, label: method.label, type: method.gives, dir: "out" } as Port] : []),
    ],
  };
}

/** The Invoke Nodes that cannot run: with no method, with one that is not built, or of a panel object that is not there. */
export function invokeNodeProblems(graph: Graph): { node: string; text: string }[] {
  return graph.nodos.filter(({ tipo }) => tipo === INVOKE_NODE).flatMap((node) => {
    const problem = problemOf(node, graph);
    return problem ? [{ node: node.id as string, text: problem }] : [];
  });
}

/** A chart's history is not its default's place. */
export const canReinitialize = (object: DiagramNode): boolean => object.tipo !== "waveform-chart";

function problemOf(node: DiagramNode, graph: Graph): string | null {
  if (!node.config?.method) return "Invoke Node: no method is selected.";
  if (!methodOf(node)) return `The method "${node.config.method}" of the Invoke Node cannot run yet.`;
  if (!isLinkedInvoke(node)) return runsByReference(String(node.config.method)) ? null : `Invoke Node: ${node.config.method} cannot be called by a reference yet.`;
  const object = graph.nodos.find(({ name }) => name === node.config?.link);
  if (!object) return "Invoke Node: it is linked to no control or indicator.";
  if (isTreeMethod(String(node.config.method)) && linkedClassOf(object.tipo) !== TREE_CLASS) return `Invoke Node: the method "${node.config.method}" is a Tree's, and it is linked to something else.`;
  return canReinitialize(object) ? null : "Invoke Node: Reinitialize To Default of a chart cannot run yet.";
}
