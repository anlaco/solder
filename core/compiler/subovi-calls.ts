// SubOVI calls (DT-045): the instance a subOVI node calls, the slots of its connector in the data space, and the call
// itself, each input written into its slot and each output read back.

import { connectorPorts } from "../model/graph.ts";
import { constantPathsOpened } from "../model/ovi-references.ts";
import { isLoadedOvi } from "../model/polymorphic.ts";
import { PREALLOCATED, SHARED_CLONE, isRecursive } from "../model/recursion.ts";
import { VARIANT, esArray, esCluster, inMemory, isCollection } from "../model/types.ts";
import { constantOf } from "./constants.ts";
import { flatDefault, isKeptFlat } from "./held-default.ts";
import { holding } from "./held-resources.ts";
import { HELD_KIND } from "./scheduler-scopes.ts";
import { ins, opcode } from "./instructions.ts";
import { bloqueCadena } from "./linear-memory.ts";
import { NULL_HANDLE, copyValueTo, isByReference, isHandle } from "./memory-ops.ts";
import { FIRST_COMPILED_FUNCTION, THREAD_GLOBALS, callMemory, callScheduler } from "./runtime-functions.ts";
import { VALUES, namedObjects, panelValuesFunction } from "./panel-values.ts";
import { claimFunctions, newCloneData, offsetIn, planCell, renewedWith, reserveInClone } from "./clone-data.ts";
import { groupOfPlan } from "./scheduler-layout.ts";
import { clusterLayout, valueTypeOf } from "./wasm-types.ts";
import type { Catalog, LoadedOvi, Port } from "../model/catalog-shapes.ts";
import type { DiagramNode, Graph, Value } from "../model/graph-shapes.ts";
import type { DataType } from "../model/types.ts";
import type { CloneData } from "./clone-data.ts";
import type { Clump, CompileError, FunctionBody, ModuleState, NodeEmission, Temporal } from "./compiler-shapes.ts";
import type { PanelObjectEntry } from "./panel-registry.ts";
import type { NamedObject } from "./panel-values.ts";
import type { SharedStorage } from "./subovi-panel.ts";
import type { CallSurroundings, Instruction, ValueType } from "./wasm-encoder.ts";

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
  /**
   * A call to it may park even when it is direct: it waits its turn at an OVI that serves one call at a time, or the debugger stops in one. The
   * call of a clone has to know, since its caller goes on from the park on data of its own (stackless.ts).
   */
  mayPark: boolean;
  /** The data of its clones, when it is a shared-clone OVI (DT-180): a call takes one, and its slots are places of it. */
  clone: CloneData | null;
  /**
   * The indices among the direct functions of two that only a reference uses (DT-181), each compiled the first time it is asked for: what puts every
   * control's default in its slot, and what makes a used clone new, null when there is nothing to do.
   */
  inputDefaults(): number | null;
  freshClone(): number | null;
  /** What Control Value:Set and the other methods reach by name (DT-184): the function (panel-values.ts), its place, and the objects; none unless the program has them. */
  panelValues(): number | null;
  values: number | null;
  named: NamedObject[];
  /** Some diagram calls it, so it cannot be run by a reference while the program goes on. */
  isCalled: boolean;
}

/** Whether a call to the instance may leave the caller's clump waiting: for its turn, for its clumps or for what is inside it. */
const callMayPark = ({ lock, plan, mayPark }: SubOVIInstance): boolean => lock !== null || plan !== null || mayPark;

/** What a constant of a node needs of the OVI it is in. */
export type ConstantPlaces = Pick<NodeEmission, "cadena" | "arrayConstante" | "clusterConstante" | "bufer" | "celda">;

/** What compiling one OVI gives: its clumps and panel objects, or why it cannot be compiled. */
export type CompiledOVI = { errores: CompileError[] } | { errores?: undefined; clumps: Clump[]; controles: PanelObjectEntry[]; indicadores: PanelObjectEntry[]; places: ConstantPlaces; calls: SubOVIInstance[]; reached: SharedStorage[] };

/** compileOVI, as subOVIInstance is given it. */
export type CompileCallee = (graph: Graph, cat: Catalog, module: ModuleState, asSubOVI: Map<string, SubOVISlot> | null, instanceKey: string, chainIndex: number) => CompiledOVI;

/**
 * The instance of a subOVI that a `subvi` node calls (DT-045): a non-reentrant OVI has one for all its callers; a
 * preallocated-clone reentrant OVI, one per call site; a shared-clone one (DT-180), one whose data are a clone's. Each instance has its own data space —slots for its connector,
 * cells and buffers— and either a function that is called directly (it never waits) or a plan that the scheduler runs
 * (it waits). An instance that two calls could be inside at once has a lock of the scheduler (`lock`, DT-063 §2): any
 * non-reentrant one, since its call sites may run on different threads, and any that waits. `compileCallee` is compileOVI, passed in so that the two modules do not import each other.
 */
export function subOVIInstance(callee: LoadedOvi, node: DiagramNode, module: ModuleState, callerKey: string, compileCallee: CompileCallee): SubOVIInstance | { errores: CompileError[] } {
  const instance = compiledInstance(callee, `${callerKey}/${node.id}`, module, compileCallee);
  if (!("errores" in instance)) instance.isCalled = true;
  return instance;
}

/**
 * The instance of `callee` that the call site `callSite` calls, or, with none, that references to it call (DT-181): of a preallocated-clone
 * OVI that is one with clones, since each reference has its own and how many there will be is not known.
 */
export function compiledInstance(callee: LoadedOvi, callSite: string | null, module: ModuleState, compileCallee: CompileCallee): SubOVIInstance | { errores: CompileError[] } {
  module.references.known.set(callee.key ?? "", callee);
  bringOpened(callee.g, callee.cat, module);
  return instanceOf(callee, callSite, module, compileCallee);
}

/** `compiledInstance`, of an OVI that no reference can name: one of the program that is, or one the compiler makes (asynchronous-calls.ts). */
export function instanceOf(callee: LoadedOvi, callSite: string | null, module: ModuleState, compileCallee: CompileCallee): SubOVIInstance | { errores: CompileError[] } {
  const reentrancy = callee.g.vi?.execution?.reentrancy;
  const calleeKey = callee.key ?? "";
  const isOneForEachCall = reentrancy === PREALLOCATED && callSite !== null;
  const key = reentrancy === PREALLOCATED ? `${calleeKey}@${callSite ?? "references"}` : calleeKey;
  const existing = module.instances.get(key);
  if (existing) return existing;
  // Whose data it runs on: its own clones', its caller's when each call site has an instance, else the module's.
  const callerClone = module.clone;
  const ownClone = reentrancy === SHARED_CLONE || (reentrancy === PREALLOCATED && !isOneForEachCall) ? newCloneData(module) : null;
  module.clone = ownClone ?? (isOneForEachCall ? callerClone : null);
  const compiledBefore = { plans: module.planes.length, direct: module.directFunctions.length };
  try {
    const instance = newInstance(callee, key, ownClone, module);
    module.instances.set(key, instance);
    const compiled = compileCallee(callee.g, callee.cat, module, instance.slots, key, instance.chainIndex);
    if (compiled.errores) return { errores: compiled.errores.map((error) => ({ ...error, vi: calleeKey })) };
    instance.mayPark = compiled.calls.some(callMayPark);
    // What Abort OVI can stop is a group of its own, never a part of the clump that runs it (DT-189).
    const isStoppable = module.references.stoppable?.has(calleeKey) ?? false;
    placeFunctions(instance, compiled.clumps, module, { serializes: reentrancy !== PREALLOCATED && !ownClone, isStoppable });
    claimFunctions(module, module.clone, compiledBefore);
    Object.assign(instance, functionsForReferences(callee, instance, compiled, module));
    return instance;
  } finally {
    module.clone = callerClone;
  }
}

/** The OVIs that `graph` opens by a Path Constant are of the program (DT-181), when they exist. */
export function bringOpened(graph: Graph, cat: Catalog, module: ModuleState): void {
  for (const path of constantPathsOpened(graph)) {
    const opened = cat.findGlobal?.(path) ?? null;
    if (isLoadedOvi(opened)) module.references.known.set(opened.key ?? "", opened);
  }
}

/** The instance of `callee` before it is compiled: its slots, its place in the call chain and, when it is recursive, its plan. */
function newInstance(callee: LoadedOvi, key: string, clone: CloneData | null, module: ModuleState): SubOVIInstance {
  const slots = new Map<string, SubOVISlot>();
  const ports = connectorPorts(callee);
  for (const port of [...ports.in, ...ports.out]) {
    // A connector's terminals have their panel objects' types, never a pattern of the catalog.
    const type = inMemory(port.type as DataType | undefined);
    slots.set(port.name, { address: slotFor(type, module), type });
  }
  // What calls itself is called before it is known whether it waits: it runs as one that does, on the heap and not on the
  // thread's stack, however deep it goes (DT-180).
  const plan = isRecursive(callee) ? module.planes.push([]) - 1 : null;
  if (plan !== null && clone) planCell(clone, plan);
  return { key, slots, ...chainEntry(oviNameOf(callee.key ?? ""), module), lock: null, direct: null, plan, mayPark: true, clone, inputDefaults: () => null, freshClone: () => null, panelValues: () => null, values: placeForValues(module), named: [], isCalled: false };
}

/** The place of panel-values.ts in an instance; a clone that a new reference takes begins with its defaults. */
function placeForValues(module: ModuleState): number | null {
  if (!module.references.reachesPanels) return null;
  const place = module.bufer(VALUES.bytes, VALUES.bytes);
  renewedWith(module, () => [ins("i32.const", place + VALUES.areThere), ins("i32.const", 0), ins("i32.store")]);
  return place;
}

/** The functions that only a reference to the OVI uses, compiled when they are first asked for. */
function functionsForReferences(callee: LoadedOvi, instance: SubOVIInstance, { places, reached }: Extract<CompiledOVI, { places: ConstantPlaces }>, module: ModuleState): Pick<SubOVIInstance, "inputDefaults" | "freshClone" | "panelValues" | "named"> {
  const { clone, values } = instance;
  const compiledOnce = (compile: () => FunctionBody): (() => number | null) => {
    let index: number | null | undefined;
    return () => {
      if (index !== undefined) return index;
      const compiledFor = module.clone;
      module.clone = clone;
      const body = compile();
      module.clone = compiledFor;
      index = body.cuerpo.length === 0 ? null : module.directFunctions.push({ ...body, ...(clone && { clone }), neverParks: true }) - 1;
      return index;
    };
  };
  const inputDefaults = (): FunctionBody => {
    const locales: ValueType[] = [];
    const node = { ...places, temporal: (type: ValueType) => locales.push(type) - 1 };
    const cuerpo = connectorPorts(callee).in.flatMap((port) => storeInSlot(portType(port), slotOf(instance, port), defaultValueCode(node, port.type as DataType, port.defaultValue), node.temporal));
    return { locales, cuerpo };
  };
  const panelValues = values === null ? () => null : compiledOnce(() => panelValuesFunction(reached, values, places));
  return { panelValues, named: values === null ? [] : namedObjects(reached), inputDefaults: compiledOnce(inputDefaults), freshClone: compiledOnce(() => clone?.renewal ?? { locales: [], cuerpo: [] }) };
}

/**
 * An OVI's place in the call chain: an index of the module's table (call-chain.ts), or, in a clone, the place of an entry
 * of its own, [name][its caller's place]: two clones of an OVI have different callers.
 */
function chainEntry(name: string, module: ModuleState): { chainIndex: number; callerCell: number } {
  if (!module.clone) {
    const callerCell = module.staticBuffer(4, 4);
    return { chainIndex: module.callChain.push({ name, callerCell }) - 1, callerCell };
  }
  const chainIndex = reserveInClone(module.clone, 8, 4);
  module.constantes.push({ celda: chainIndex, bytes: bloqueCadena(name) });
  module.cloneNames.set(chainIndex, name);
  return { chainIndex, callerCell: chainIndex + 4 };
}

/**
 * How the instance is run, once its clumps are known: called directly, or by the scheduler when it waits. Inside a clone
 * nobody else is, so nothing there has a lock.
 */
function placeFunctions(instance: SubOVIInstance, clumps: Clump[], module: ModuleState, { serializes, isStoppable }: { serializes: boolean; isStoppable: boolean }): void {
  const waits = isStoppable || instance.plan !== null || clumps.length > 1 || clumps.some((clump) => clump.largo);
  if (!module.clone && (waits || serializes)) instance.lock = module.lockCount++;
  if (instance.plan !== null) module.planes[instance.plan].push(...clumps);
  else if (waits) instance.plan = module.planes.push(clumps) - 1;
  else instance.direct = module.directFunctions.push({ ...(clumps[0] ?? { locales: [], cuerpo: [] }), ...(instance.clone && !instance.mayPark && { neverParks: true }) }) - 1;
}

/** The name of an OVI as an error source gives it: its file name, without the folders of its key. */
const oviNameOf = (key: string): string => key.split(/[\\/]/).pop() ?? key;

/** A slot of the data space for a value of type `t`: 8 bytes for a scalar, a cell for a string, a variant or an array, a buffer for a cluster. */
function slotFor(t: DataType | undefined, module: ModuleState): number {
  if (esCluster(t)) return module.bufer(clusterLayout(t).tam);
  if (isHandle(t)) return module.bufer(4, 4);
  return module.bufer(8);
}

/** Leaves the address of `place`: one of the module's or of the running clone, or of the clone in the local `clone`. */
const addressOf = (place: number, clone: CalledClone | null): Instruction[] =>
  clone ? [ins("local.get", clone.base), ins("i32.const", offsetIn(clone.data, place)), ins("i32.add")] : [ins("i32.const", place)];

/** The clone a call has taken: whose it is, and the local with where its data begin. */
interface CalledClone {
  data: CloneData;
  base: number;
}

/** Stores the value that `value` leaves on the stack into `slot`: a scalar, or a copy of a string, array or cluster. */
export function storeInSlot(t: DataType, slot: SubOVISlot, value: Instruction[], temporal: Temporal, clone: CalledClone | null = null): Instruction[] {
  if (isByReference(t)) return copyValueTo(t, value, addressOf(slot.address, clone), temporal);
  return [...addressOf(slot.address, clone), ...value, ins(opcode(`${valueTypeOf(t)}.store`))];
}

/** Leaves on the stack the value in `slot`: a scalar, or the address of the string, array or cluster. */
const loadFromSlot = (t: DataType, slot: SubOVISlot, clone: CalledClone | null = null): Instruction[] => (isByReference(t) ? addressOf(slot.address, clone) : [...addressOf(slot.address, clone), ins(opcode(`${valueTypeOf(t)}.load`))]);

/**
 * A control inside a subOVI: a connector control reads the value the caller left
 * in its slot; any other one gives its default value, as nobody can set it.
 */
export function subOVIControl(node: NodeEmission, slot: SubOVISlot | undefined): Instruction[] {
  const t = node.tOut(0);
  return slot ? loadFromSlot(t, slot) : defaultValueCode(node, node.logicalTOut(0), node.nodo.config?.value);
}

/** The instructions that leave `value`, of the diagram's type `type`, as a constant of the module. */
export function defaultValueCode(node: ConstantPlaces & Pick<NodeEmission, "temporal">, type: DataType, value: Value | undefined): Instruction[] {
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
  const taken = instance.clone && { data: instance.clone, base: node.temporal("i32") };
  // A non-reentrant OVI serves one call at a time (DT-045): the call enters (waiting while another one
  // is inside) before it writes its inputs, runs the subOVI, reads its outputs and leaves. Writing the
  // inputs before waiting let a second call overwrite the first one's (bug #30); so did calling a subOVI
  // that never waits with no lock at all, from two threads of the pool. A shared-clone one gives each call a clone.
  const code: Instruction[] = [];
  const heldLock = holding(node, HELD_KIND.lock, [[ins("i32.const", instance.lock ?? 0)]]);
  const heldClone = holding(node, HELD_KIND.clone, taken ? [[ins("i32.const", taken.data.classAddress)], [ins("local.get", taken.base)]] : []);
  if (instance.lock !== null) code.push(ins("i32.const", instance.lock), callScheduler("enter_subvi"), ins("drop"), ...heldLock.taken);
  if (taken) code.push(ins("i32.const", taken.data.classAddress), callScheduler("acquire_clone"), ins("local.set", taken.base), ...heldClone.taken);
  code.push(...addressOf(instance.callerCell, taken), ins("i32.const", node.chainIndex), ins("i32.store"));
  const held = (name: string): Instruction[] => (instance.values === null ? [] : [...addressOf(instance.values, taken), callMemory(name)]);
  code.push(...held("lock"));
  inputs.forEach((port, i) => {
    const value = node.cableada(i) ? node.entrada(i) : defaultValueCode(node, port.logicalType, port.defaultValue);
    code.push(...storeInSlot(port.type, slotOf(instance, port), value, node.temporal, taken));
  });
  if (instance.values !== null) code.push(...addressOf(instance.values + VALUES.areThere, taken), ins("i32.const", 1), ins("i32.store"));
  code.push(...held("unlock"));
  code.push(...runInstance(node, instance, taken));
  code.push(...held("lock"));
  for (const port of outputs) code.push(...readOutput(node, port.type, slotOf(instance, port), taken));
  code.push(...held("unlock"));
  if (taken) code.push(...heldClone.letGo, ins("i32.const", taken.data.classAddress), ins("local.get", taken.base), callScheduler("release_clone"));
  if (instance.lock !== null) code.push(...heldLock.letGo, ins("i32.const", instance.lock), callScheduler("leave_subvi"));
  return code;
}

/**
 * Leaves the group of clumps of an instance that waits: the one its clone has, or its caller's clone when its data are there. One with a lock runs on the
 * module's own data, so its group is the module's, whoever calls it.
 */
function groupOfInstance(node: NodeEmission, { plan, lock }: SubOVIInstance, taken: CalledClone | null): Instruction[] {
  if (plan === null) throw new Error("A subOVI that is not called directly has no plan.");
  if (taken) return [...addressOf(planCell(taken.data, plan), taken), ins("i32.load")];
  return lock === null ? node.groupReference(plan) : [ins("i32.const", groupOfPlan(plan))];
}

/** Runs the instance: a direct call, or its group of clumps, that the caller waits for. A direct call to a clone changes whose data the thread is on, and back. */
function runInstance(node: NodeEmission, instance: SubOVIInstance, taken: CalledClone | null): Instruction[] {
  const { direct } = instance;
  if (direct === null) {
    return [...groupOfInstance(node, instance, taken), callScheduler("run_group"), ins("drop")];
  }
  const call = ins("call", FIRST_COMPILED_FUNCTION + direct);
  if (!taken) return [call];
  const around = onDataAt(taken.base, node.temporal("i32"));
  return instance.mayPark ? [{ ...call, around }] : [...around.before, call, ...around.after];
}

/** What a call needs around it to run on the data that begin where the local `base` says; the caller's own wait in the local `callersBase`. */
export const onDataAt = (base: number, callersBase: number): CallSurroundings => ({
  before: [ins("global.get", THREAD_GLOBALS.dataBase), ins("local.set", callersBase), ins("local.get", base), ins("global.set", THREAD_GLOBALS.dataBase)],
  after: [ins("local.get", callersBase), ins("global.set", THREAD_GLOBALS.dataBase)],
});

/** An output of the subOVI read from its slot: a scalar left on the stack, else copied into a place of the node's own. */
function readOutput(node: NodeEmission, type: DataType, slot: SubOVISlot, taken: CalledClone | null): Instruction[] {
  if (!isByReference(type)) return loadFromSlot(type, slot, taken);
  const own = esCluster(type) ? node.bufer(clusterLayout(type).tam) : node.celda();
  return [...copyValueTo(type, loadFromSlot(type, slot, taken), [ins("i32.const", own)], node.temporal), ins("i32.const", own)];
}
