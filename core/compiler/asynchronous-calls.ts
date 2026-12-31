// The OVI that makes an asynchronous call (DT-182). Start Asynchronous Call does not wait: it leaves what it was given in a clone of an OVI that
// the compiler makes, and the scheduler runs that clone on its own. All there is in it is one node, `make-asynchronous-call`
// (nodes/asynchronous-calls.ts), which makes the call as a Call By Reference would and delivers the outputs. So the wait for a turn, the clones,
// their number and the threads are what any shared-clone OVI has (DT-180), and none of it is written again.
//
// One is compiled for each connector and set of wired inputs: the inputs with no wire take the called OVI's defaults.

import { isStrictOviReference, callByReferencePorts, isConnectorPort } from "../model/ovi-references.ts";
import { SHARED_CLONE } from "../model/recursion.ts";
import { instanceOf } from "./subovi-calls.ts";
import type { Block, Catalog, Ports } from "../model/catalog-shapes.ts";
import type { DiagramNode, Graph } from "../model/graph-shapes.ts";
import type { CloneData } from "./clone-data.ts";
import type { CompileError, ModuleState } from "./compiler-shapes.ts";
import type { AsynchronousCallPlaces } from "./ovi-targets.ts";
import type { CompileCallee } from "./subovi-calls.ts";

/** The one node of the OVI that makes a call. No file has it: only the catalog below knows it. */
export const MAKE_ASYNCHRONOUS_CALL = "make-asynchronous-call";
const NODE_ID = "call";
const BLOCK: Block = { cat: "application-control", desc: "Makes an asynchronous call (DT-182)", in: [], out: [], "side-effect": true };
const NO_PORTS: Ports = { in: [], out: [] };

/** An OVI that makes calls, compiled: whose clones it runs on, its plan, and where a clone takes what it is given. */
export interface AsynchronousCall {
  clone: CloneData;
  plan: number;
  places: AsynchronousCallPlaces;
  /** The indices, among the node's connector inputs, of those it is given, in the order of `places.inputs`. */
  wired: number[];
}

/** The catalog of the program, with the block that only this OVI has. */
const catalogWithCall = (cat: Catalog): Catalog => ({
  ...cat,
  bloque: (type) => (type === MAKE_ASYNCHRONOUS_CALL ? BLOCK : cat.bloque(type)),
  tiene: (type) => type === MAKE_ASYNCHRONOUS_CALL || cat.tiene(type),
  puertos: (node) => (node.tipo === MAKE_ASYNCHRONOUS_CALL ? NO_PORTS : cat.puertos(node)),
});

/** The OVI that makes the call of the Start Asynchronous Call `node`, whose wired ports are `wiredPorts`; or why it cannot be compiled. */
export function asynchronousCallOf(node: DiagramNode, wiredPorts: Set<string>, cat: Catalog, module: ModuleState, compileCallee: CompileCallee): AsynchronousCall | { errores: CompileError[] } {
  const type = node.config?.type;
  if (!isStrictOviReference(type)) throw new Error("A Start Asynchronous Call has no strict reference.");
  const wired = callByReferencePorts(node).in.filter(({ name }) => isConnectorPort(name)).flatMap(({ name }, index) => (wiredPorts.has(name) ? [index] : []));
  const key = `asynchronous call ${JSON.stringify([type.connector, wired])}`;
  const config = { type, wired } as DiagramNode["config"];
  const g: Graph = { nodos: [{ id: NODE_ID, tipo: MAKE_ASYNCHRONOUS_CALL, config }], cables: [], siguiente: 1, vi: { execution: { reentrancy: SHARED_CLONE } } };
  const instance = instanceOf({ key, g, cat: catalogWithCall(cat) }, null, module, compileCallee);
  if ("errores" in instance) return { errores: instance.errores.map(({ motivo }) => ({ nodo: node.id, motivo })) };
  const places = module.references.asynchronousCalls.get(key);
  if (!instance.clone || instance.plan === null || !places) throw new Error("What makes an asynchronous call runs on a clone, as clumps.");
  return { clone: instance.clone, plan: instance.plan, places, wired };
}
