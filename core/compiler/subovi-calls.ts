// SubOVI calls (DT-045): the instance a subOVI node calls, the slots of its connector in the data space, and the call
// itself, each input written into its slot and each output read back.

import { connectorPorts } from "../model/graph.ts";
import { VARIANT, esArray, esCluster, inMemory, isCollection } from "../model/types.ts";
import { constantOf } from "./constants.ts";
import { flatDefault, isKeptFlat } from "./held-default.ts";
import { ins, opcode } from "./instructions.ts";
import { NULL_HANDLE, copyValueTo, isByReference, isHandle } from "./memory-ops.ts";
import { FIRST_COMPILED_FUNCTION, callScheduler } from "./runtime-functions.ts";
import { clusterLayout, valueTypeOf } from "./wasm-types.ts";
import type { Catalog, LoadedOvi, Port } from "../model/catalog-shapes.ts";
import type { DiagramNode, Graph, Value } from "../model/graph-shapes.ts";
import type { DataType } from "../model/types.ts";
import type { Clump, CompileError, ModuleState, NodeEmission, Temporal } from "./compiler-shapes.ts";
import type { PanelObjectEntry } from "./panel-registry.ts";
import type { Instruction } from "./wasm-encoder.ts";

/** A connector terminal's slot in a subOVI instance's data space, and the in-memory type of what it holds. */
export interface SubOVISlot {
  address: number;
  type: DataType | undefined;
}

/** A subOVI instance (see subOVIInstance): its slots, its place in the call chain, its lock, and how it is run. */
export interface SubOVIInstance {
  key: string;
  slots: Map<string, SubOVISlot>;
  chainIndex: number;
  callerCell: number;
  /** The scheduler's lock, or null when no two calls can be inside at once. */
  lock: number | null;
  /** The index of its function among the module's direct ones, when it never waits. */
  direct: number | null;
  /** The index of its plan, when it waits. */
  plan: number | null;
}

/** What compiling one OVI gives: its clumps and panel objects, or why it cannot be compiled. */
export type CompiledOVI = { errores: CompileError[] } | { errores?: undefined; clumps: Clump[]; controles: PanelObjectEntry[]; indicadores: PanelObjectEntry[] };

/** compileOVI, as subOVIInstance is given it. */
export type CompileCallee = (graph: Graph, cat: Catalog, module: ModuleState, asSubOVI: Map<string, SubOVISlot> | null, instanceKey: string, chainIndex: number) => CompiledOVI;

/**
 * The instance of a subOVI that a `subvi` node calls (DT-045): a non-reentrant OVI has one for all its callers; a
 * preallocated-clone reentrant OVI, one per call site. Each instance has its own data space —slots for its connector,
 * cells and buffers— and either a function that is called directly (it never waits) or a plan that the scheduler runs
 * (it waits). An instance that two calls could be inside at once has a lock of the scheduler (`lock`, DT-063 §2): any
 * non-reentrant one, since its call sites may run on different threads, and any that waits. `compileCallee` is compileOVI, passed in so that the two modules do not import each other.
 */
export function subOVIInstance(callee: LoadedOvi, node: DiagramNode, module: ModuleState, callerKey: string, compileCallee: CompileCallee): SubOVIInstance | { errores: CompileError[] } {
  const reentrant = callee.g.vi?.execution?.reentrancy === "preallocated";
  const calleeKey = callee.key ?? "";
  const key = reentrant ? `${calleeKey}@${callerKey}/${node.id}` : calleeKey;
  const existing = module.instances.get(key);
  if (existing) return existing;
  const slots = new Map<string, SubOVISlot>();
  const ports = connectorPorts(callee);
  for (const port of [...ports.in, ...ports.out]) {
    // A connector's terminals have their panel objects' types, never a pattern of the catalog.
    const type = inMemory(port.type as DataType | undefined);
    slots.set(port.name, { address: slotFor(type, module), type });
  }
  const callerCell = module.bufer(4, 4);
  const chainIndex = module.callChain.push({ name: oviNameOf(calleeKey), callerCell }) - 1;
  const compiled = compileCallee(callee.g, callee.cat, module, slots, key, chainIndex);
  if (compiled.errores) return { errores: compiled.errores.map((error) => ({ ...error, vi: calleeKey })) };
  const { clumps } = compiled;
  const waits = clumps.length > 1 || clumps.some((k) => k.largo);
  const instance: SubOVIInstance = {
    key, slots, chainIndex, callerCell,
    lock: waits || !reentrant ? module.lockCount++ : null,
    direct: waits ? null : module.directFunctions.push(clumps[0] ?? { locales: [], cuerpo: [] }) - 1,
    plan: waits ? module.planes.push(clumps) - 1 : null,
  };
  module.instances.set(key, instance);
  return instance;
}

/** The name of an OVI as an error source gives it: its file name, without the folders of its key. */
const oviNameOf = (key: string): string => key.split(/[\\/]/).pop() ?? key;

/** A slot of the data space for a value of type `t`: 8 bytes for a scalar, a cell for a string, a variant or an array, a buffer for a cluster. */
function slotFor(t: DataType | undefined, module: ModuleState): number {
  if (esCluster(t)) return module.bufer(clusterLayout(t).tam);
  if (isHandle(t)) return module.bufer(4, 4);
  return module.bufer(8);
}

/** Stores the value that `value` leaves on the stack into `slot`: a scalar, or a copy of a string, array or cluster. */
export function storeInSlot(t: DataType, slot: SubOVISlot, value: Instruction[], temporal: Temporal): Instruction[] {
  if (isByReference(t)) return copyValueTo(t, value, [ins("i32.const", slot.address)], temporal);
  return [ins("i32.const", slot.address), ...value, ins(opcode(`${valueTypeOf(t)}.store`))];
}

/** Leaves on the stack the value in `slot`: a scalar, or the address of the string, array or cluster. */
const loadFromSlot = (t: DataType, slot: SubOVISlot): Instruction[] => (isByReference(t) ? [ins("i32.const", slot.address)] : [ins("i32.const", slot.address), ins(opcode(`${valueTypeOf(t)}.load`))]);

/**
 * A control inside a subOVI: a connector control reads the value the caller left
 * in its slot; any other one gives its default value, as nobody can set it.
 */
export function subOVIControl(node: NodeEmission, slot: SubOVISlot | undefined): Instruction[] {
  const t = node.tOut(0);
  return slot ? loadFromSlot(t, slot) : defaultValueCode(node, node.logicalTOut(0), node.nodo.config?.value);
}

/** The instructions that leave `value`, of the diagram's type `type`, as a constant of the module. */
export function defaultValueCode(node: NodeEmission, type: DataType, value: Value | undefined): Instruction[] {
  if (value !== undefined && isKeptFlat(type, value)) return flatDefault(node, type, value);
  const t = inMemory(type);
  if (t === "string") return [ins("i32.const", node.cadena(String(value ?? "")))];
  // A variant control starts with the one that holds nothing (DT-147 §4), a map's or a set's with an empty one.
  if (t === VARIANT || isCollection(t)) return [ins("i32.const", NULL_HANDLE)];
  if (esArray(t)) return [ins("i32.const", node.arrayConstante(t, value ?? []))];
  if (esCluster(t)) {
    const buffer = node.bufer(clusterLayout(t).tam);
    node.clusterConstante(t, value ?? {}, buffer);
    return [ins("i32.const", buffer)];
  }
  return constantOf(t, value === true ? 1 : (value ?? 0));
}

/**
 * A call to a subOVI (DT-045): each input into its slot —an unwired one, with the
 * default value of the subOVI's control—, the call, and each output read back. A
 * string, array or cluster output is copied into the caller's own buffer, since
 * the next call overwrites the slot. An instance with a lock is entered before its
 * inputs are written and left after its outputs are read, so that a parallel
 * call to the same instance cannot touch its slots in between.
 */
/** A slot the instance has for a port of the node: the callee's connector has every port the node shows. */
function slotOf(instance: SubOVIInstance, port: Port): SubOVISlot {
  const slot = instance.slots.get(port.calleeName ?? port.name);
  if (!slot) throw new Error(`The subOVI has no terminal "${port.calleeName ?? port.name}".`);
  return slot;
}

/**
 * A subOVI node's port's in-memory type: its callee's panel object's, never a pattern; one that cannot be resolved
 * has stopped the compilation before this.
 */
function portType(port: Port): DataType {
  const type = inMemory(port.type as DataType | undefined);
  if (type === undefined) throw new Error(`The type of the subOVI's terminal "${port.name}" is not resolved.`);
  return type;
}

export function callSubOVI(node: NodeEmission, instance: SubOVIInstance): Instruction[] {
  const laidOut = (ports: Port[]) => ports.map((port) => ({ ...port, type: portType(port), logicalType: port.type as DataType }));
  const inputs = laidOut(node.cat.puertos(node.nodo).in);
  const outputs = laidOut(node.cat.puertos(node.nodo).out);
  const locked = instance.lock !== null;
  // A non-reentrant OVI serves one call at a time (DT-045): the call enters (waiting while another one
  // is inside) before it writes its inputs, runs the subOVI, reads its outputs and leaves. Writing the
  // inputs before waiting let a second call overwrite the first one's (bug #30); so did calling a subOVI
  // that never waits with no lock at all, from two threads of the pool.
  const lock = instance.lock ?? 0;
  const code = locked ? [ins("i32.const", lock), callScheduler("enter_subvi"), ins("drop")] : [];
  code.push(ins("i32.const", instance.callerCell), ins("i32.const", node.chainIndex), ins("i32.store"));
  inputs.forEach((port, i) => {
    const slot = slotOf(instance, port);
    const value = node.cableada(i) ? node.entrada(i) : defaultValueCode(node, port.logicalType, port.defaultValue);
    code.push(...storeInSlot(port.type, slot, value, node.temporal));
  });
  if (instance.direct !== null) code.push(ins("call", FIRST_COMPILED_FUNCTION + instance.direct));
  else code.push(ins("i32.const", instance.plan ?? 0), callScheduler("run_plan"), ins("drop"));
  for (const port of outputs) code.push(...readOutput(node, port.type, slotOf(instance, port)));
  if (locked) code.push(ins("i32.const", lock), callScheduler("leave_subvi"));
  return code;
}

/** An output of the subOVI read from its slot: a scalar left on the stack, else copied into a place of the node's own. */
function readOutput(node: NodeEmission, type: DataType, slot: SubOVISlot): Instruction[] {
  if (!isByReference(type)) return loadFromSlot(type, slot);
  const own = esCluster(type) ? node.bufer(clusterLayout(type).tam) : node.celda();
  return [...copyValueTo(type, loadFromSlot(type, slot), [ins("i32.const", own)], node.temporal), ins("i32.const", own)];
}
