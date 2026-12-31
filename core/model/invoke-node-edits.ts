// The edits of an Invoke Node that change its terminals (DT-184): another method, another class, a link to a panel object, and the class it takes
// from the reference wired to it, as LabVIEW's takes it ("App" becomes "VI" once a reference to a VI is wired).

import { APPLICATION_CLASS } from "./ovi-server-reference.ts";
import { INVOKE_NODE, OVI_CLASS, METHODS, invokeConfig, invokeNodePorts, isLinkedInvoke, linkedClassOf } from "./invoke-node.ts";
import { movedWires } from "./moved-terminals.ts";
import { esRefnum } from "./types.ts";
import type { Catalog, ResolvedTypes } from "./catalog-shapes.ts";
import type { DiagramNode, Graph } from "./graph-shapes.ts";
import type { PlaceOf } from "./moved-terminals.ts";

/** `g` with another configuration in the node `id`; a wire stays on the terminal of the same name and side, or gets a loose end. */
function withConfig(g: Graph, id: string, config: ReturnType<typeof invokeConfig>, placeOf?: PlaceOf): Graph {
  const node = g.nodos.find((candidate) => candidate.id === id)!;
  const changed = { ...node, config: { ...node.config, ...config } } as DiagramNode;
  const { in: inputs, out: outputs } = invokeNodePorts(changed);
  const names = new Set([...inputs, ...outputs].map(({ name }) => name));
  return { ...g, nodos: g.nodos.map((candidate) => (candidate === node ? changed : candidate)), cables: movedWires(g, node, (port) => (names.has(port) ? port : undefined), placeOf) };
}

const classOf = (g: Graph, id: string): string => String(g.nodos.find((node) => node.id === id)!.config?.class);
/** The method the node keeps in `className`: its own, if that class has it too. */
const methodIn = (g: Graph, id: string, className: string): string | null => {
  const method = g.nodos.find((node) => node.id === id)!.config?.method as string | null;
  return METHODS[className]?.some(({ name }) => name === method) ? method : null;
};

/** Select Method ▸. */
export function selectMethod(g: Graph, id: string, method: string, placeOf?: PlaceOf): Graph {
  return withConfig(g, id, invokeConfig(classOf(g, id), method, (g.nodos.find((node) => node.id === id)!.config?.link as string | null) ?? null), placeOf);
}

/** Select Class ▸, and what a reference does as it is wired. A method the new class has not is let go. */
export function selectClass(g: Graph, id: string, className: string, placeOf?: PlaceOf): Graph {
  return withConfig(g, id, invokeConfig(className, methodIn(g, id, className)), placeOf);
}

/** Link to ▸ a panel object, by its node name. */
export function linkInvokeTo(g: Graph, id: string, link: string, placeOf?: PlaceOf): Graph {
  const className = linkedClassOf(g.nodos.find(({ name }) => name === link)!.tipo);
  return withConfig(g, id, invokeConfig(className, methodIn(g, id, className), link), placeOf);
}

/** The class that the reference wired to the node gives it, undefined when none is, or it is one of something with no methods here. */
function wiredClass(g: Graph, cat: Catalog, node: DiagramNode, resolved: ResolvedTypes): string | undefined {
  const wire = g.cables.find(({ a }) => a.nodo === node.id && a.puerto === "reference");
  const type = wire?.de.nodo === undefined ? undefined : resolved.salidas.get(`${wire.de.nodo}.${wire.de.puerto}`);
  if (!esRefnum(type)) return undefined;
  const isKnown = type.refnum === OVI_CLASS || type.refnum === APPLICATION_CLASS || Object.hasOwn(cat.properties?.classes ?? {}, type.refnum);
  return isKnown ? type.refnum : undefined;
}

/** `g` with every Invoke Node of the class of the reference wired to it; `g` itself when each is. */
export function withInvokeClassesFollowed(g: Graph, cat: Catalog, resolved: ResolvedTypes, placeOf?: PlaceOf): Graph {
  return g.nodos.filter((node) => node.tipo === INVOKE_NODE && !isLinkedInvoke(node)).reduce((current, node) => {
    const className = wiredClass(g, cat, node, resolved);
    return className === undefined || className === node.config?.class ? current : selectClass(current, node.id as string, className, placeOf);
  }, g);
}
