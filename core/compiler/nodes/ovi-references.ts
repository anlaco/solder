// Programming ▸ Application Control's references to OVIs (DT-181): Static OVI Reference, Open OVI Reference, Close Reference and Call By
// Reference. The refnums are the runtime library's (native/solder-library/src/ovi_references.rs); a call is made here, as a subOVI's is
// (subovi-calls.ts), but on what the target the refnum names says (ovi-targets.ts) and not on an instance known when it is compiled.

import { connectorIndexOf, isOviReference, isStrictOviReference } from "../../model/ovi-references.ts";
import { isLoadedOvi } from "../../model/polymorphic.ts";
import { PATH, esCluster, inMemory } from "../../model/types.ts";
import { constantOf } from "../constants.ts";
import { i32Const, ins, opcode } from "../instructions.ts";
import { copyValueTo, isByReference } from "../memory-ops.ts";
import { NO_FUNCTION, NO_LOCK, REFERENCE, TARGET, connectorSignature } from "../ovi-targets.ts";
import { OPERATION, REQUEST, VALUES } from "../panel-values.ts";
import { holding } from "../held-resources.ts";
import { HELD, HELD_KIND, NO_SCOPE, SCOPE_BYTES } from "../scheduler-scopes.ts";
import { CLUMP_TYPE, THREAD_GLOBALS, callMemory, callRuntimeLibrary, callScheduler } from "../runtime-functions.ts";
import { onDataAt } from "../subovi-calls.ts";
import { clusterLayout, valueTypeOf } from "../wasm-types.ts";
import { errorPlace } from "./synchronization-emission.ts";
import type { Port } from "../../model/catalog-shapes.ts";
import type { DataType } from "../../model/types.ts";
import type { NodeEmission, NodeEmitter } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** What stands for the connector of a reference that is not strict. */
const NO_SIGNATURE = 0;
const WORD_BYTES = 4;
/** Open OVI Reference's inputs, in the catalog's order. */
const OPEN_INPUTS = { typeSpecifier: 1, path: 2, options: 3, errorIn: 5 };

export const signatureOf = (type: DataType): number => (isStrictOviReference(type) ? connectorSignature(type) : NO_SIGNATURE);
const get = (local: number) => ins("local.get", local);

function staticReference(node: NodeEmission): Instruction[] {
  const linked = node.cat.findSubOVI?.(node.nodo.config?.vi as string | undefined) ?? null;
  if (!isLoadedOvi(linked)) throw new Error(`The OVI "${node.nodo.config?.vi}" of the Static OVI Reference is not loaded, or is polymorphic.`);
  return [i32Const(node.oviReferences.staticRefnum(linked))];
}

function openReference(node: NodeEmission): Instruction[] {
  node.oviReferences.opensOthers();
  const errorOut = errorPlace(node);
  return [
    i32Const(node.oviReferences.table), ...node.entrada(OPEN_INPUTS.path), i32Const(node.logicalTIn(OPEN_INPUTS.path) === PATH ? 1 : 0), i32Const(signatureOf(node.logicalTOut(0))),
    ...node.entrada(OPEN_INPUTS.options), ...node.entrada(OPEN_INPUTS.errorIn), i32Const(errorOut), i32Const(node.chainIndex), callRuntimeLibrary("ovi_reference_open"),
    i32Const(errorOut),
  ];
}

function closeReference(node: NodeEmission): Instruction[] {
  const errorOut = errorPlace(node);
  return [
    i32Const(node.oviReferences.table), ...node.entrada(0), i32Const(isOviReference(node.logicalTIn(0)) ? 1 : 0), ...node.entrada(1), i32Const(errorOut), i32Const(node.chainIndex),
    callRuntimeLibrary("ovi_reference_close"), i32Const(errorOut),
  ];
}

/** The locals of a call while it is made: the library's reference, its target, and where the data of the clone it calls begin. */
export interface CallInProgress {
  reference: number;
  target: number;
  base: number;
}

/** A terminal of the connector as the call moves its value: its in-memory type and its place among the target's slots. */
export interface MovedTerminal {
  type: DataType;
  slotIndex: number;
}

export const movedTerminal = (port: Port): MovedTerminal => ({ type: inMemory(port.type as DataType), slotIndex: connectorIndexOf(port.name) });
export const field = (record: number, offset: number): Instruction[] => [get(record), ins("i32.load", offset)];
/** The address of the slot of a terminal in the OVI called. */
export const slotAddress = ({ target, base }: CallInProgress, { slotIndex }: MovedTerminal): Instruction[] => [...field(target, TARGET.slots), ins("i32.load", slotIndex * WORD_BYTES), get(base), ins("i32.add")];

/** What to do when a target has a function at the place `offset` of its record, on the data of the clone called, and otherwise. */
function whenTargetHas(target: number, offset: number, body: Instruction[], otherwise: Instruction[] = []): Instruction[] {
  return [...field(target, offset), i32Const(NO_FUNCTION), ins("i32.ne"), ins("if"), ...body, ...(otherwise.length ? [ins("else"), ...otherwise] : []), ins("end")];
}

/** Calls a function of the target's that prepares its clone, and never parks; nothing when it has none. */
export function prepareTarget(node: NodeEmission, { target, base }: CallInProgress, offset: number): Instruction[] {
  const { before, after } = onDataAt(base, node.temporal("i32"));
  return whenTargetHas(target, offset, [...before, ...field(target, offset), ins("call_indirect", CLUMP_TYPE), ...after]);
}

/** Runs the OVI: its function by the module's table, or its group of clumps. Which OVI it is is not known here, so its function is called as one that may park. */
function runTarget(node: NodeEmission, { target, base }: CallInProgress): Instruction[] {
  const { before, after } = onDataAt(base, node.temporal("i32"));
  const call: Instruction = { ...ins("call_indirect", CLUMP_TYPE), around: { before: [...before, ...field(target, TARGET.direct)], after } };
  return whenTargetHas(target, TARGET.direct, [call], [...field(target, TARGET.group), get(base), ins("i32.add"), ins("i32.load"), callScheduler("run_group"), ins("drop")]);
}

/** Runs the OVI as what Abort OVI can stop: its group of clumps in a scope of its own (scheduler-scopes.ts), which the reference knows while it runs. */
function runStoppable(node: NodeEmission, { reference, target, base }: CallInProgress): Instruction[] {
  const scope = scopeOfRun(node);
  const knownAs = (known: number) => [get(reference), i32Const(known), callRuntimeLibrary("invoke_run_in_scope")];
  return [
    i32Const(scope), callScheduler("begin_scope"), ...knownAs(scope),
    ...field(target, TARGET.group), get(base), ins("i32.add"), ins("i32.load"), i32Const(scope), callScheduler("run_in_scope"), ins("drop"),
    ...knownAs(NO_SCOPE),
  ];
}

/**
 * `run`, which runs the OVI as a program of its own: what is obtained in it, by it or by what it calls, is released when it ends, as LabVIEW does with
 * the top level of each run (DT-190). A Call By Reference is none: what it obtains is its caller's.
 */
function runAsOwner(node: NodeEmission, { reference }: CallInProgress, run: Instruction[]): Instruction[] {
  const [owner, before] = [node.temporal("i32"), node.temporal("i32")];
  const held = holding(node, HELD_KIND.owner, [[get(owner)]]);
  return [
    callRuntimeLibrary("run_owner_begun"), ins("local.tee", owner), callScheduler("own_from_now"), ins("local.set", before), ...held.taken,
    ...run,
    ...held.letGo, get(before), callScheduler("own_from_now"), ins("drop"), get(reference), get(owner), callRuntimeLibrary("run_owner_ended"),
  ];
}

/** The scope of what the node runs: one, since a node runs one thing at a time. */
const scopes = new WeakMap<NodeEmission, number>();
export function scopeOfRun(node: NodeEmission): number {
  const scope = scopes.get(node) ?? node.bufer(SCOPE_BYTES);
  scopes.set(node, scope);
  return scope;
}

export function writeInput(node: NodeEmission, call: CallInProgress, terminal: MovedTerminal, value: Instruction[]): Instruction[] {
  if (isByReference(terminal.type)) return copyValueTo(terminal.type, value, slotAddress(call, terminal), node.temporal);
  return [...slotAddress(call, terminal), ...value, ins(opcode(`${valueTypeOf(terminal.type)}.store`))];
}

/** Which node calls (native/solder-library/src/ovi_references.rs STARTED). */
export const CALL_KIND = { byReference: 0, started: 1 } as const;
type CallKind = (typeof CALL_KIND)[keyof typeof CALL_KIND];
/** What stands for the caller of an OVI that nobody waits for (error_out.rs NO_CALLER). */
const NO_CALLER = -1;
/** What the library gives instead of a clone to a call that is not to be made (NO_CALL). */
const NO_CALL = -1;

/** The library's first step of a call by the refnum that `refnum` leaves: its `Reference`, 0 when no call is made. */
export const beginCall = (node: NodeEmission, refnum: Instruction[], kind: CallKind, errorOut: number): Instruction[] => [
  i32Const(node.oviReferences.table), ...refnum, i32Const(signatureOf(node.logicalTIn(0))), i32Const(kind), ...node.entrada(1), i32Const(errorOut), i32Const(node.chainIndex),
  callRuntimeLibrary("ovi_reference_begin"),
];

/** What differs between the calls made through a reference: the wired inputs, whether the others take their defaults, and what is done with the outputs. */
interface CallContents {
  /** Done before anything goes in, and once everything is out: what may not be done with the panel of the OVI held (`withPanelHeld`). */
  before?: Instruction[];
  after?: Instruction[];
  wired: Instruction[];
  takesDefaults: boolean;
  outputs: Instruction[];
  /** What it runs can be stopped (DT-189): a run by Run OVI, whether it is waited for or not. */
  isRun?: boolean;
  /** The cell where `outputs` leaves their flat bytes, of a call that was started; 0 for one that is waited for. */
  delivered: number;
}

/** Makes the call that `call.reference` lets: waits for its turn, takes a clone, writes the inputs, runs the OVI and takes the outputs. */
export function makeCall(node: NodeEmission, call: CallInProgress, kind: CallKind, { before = [], wired, takesDefaults, outputs, after = [], isRun = false, delivered }: CallContents): Instruction[] {
  const [lock, isNew] = [node.temporal("i32"), node.bufer(WORD_BYTES, WORD_BYTES)];
  const whenLocked = (body: Instruction[]) => [get(lock), i32Const(NO_LOCK), ins("i32.ne"), ins("if"), ...body, ins("end")];
  const heldCall = holding(node, HELD_KIND.call, [[get(call.reference)], [i32Const(kind)], [i32Const(NO_CALL)]]);
  const heldLock = holding(node, HELD_KIND.lock, [[get(lock)]]);
  return [
    ...heldCall.taken,
    ...field(call.reference, kind === CALL_KIND.started ? REFERENCE.startedLock : REFERENCE.lock), ins("local.set", lock), ...whenLocked([get(lock), callScheduler("enter_subvi"), ins("drop"), ...heldLock.taken]),
    ...field(call.reference, REFERENCE.target), ins("local.set", call.target),
    get(call.reference), i32Const(kind), i32Const(isNew), callRuntimeLibrary("ovi_reference_enter"), ins("local.set", call.base), ...heldCall.changed(HELD.third, [get(call.base)]),
    get(call.base), i32Const(NO_CALL), ins("i32.ne"), ins("if"),
    i32Const(isNew), ins("i32.load"), ins("if"), ...prepareTarget(node, call, TARGET.freshClone), ins("end"),
    ...field(call.target, TARGET.callerCell), get(call.base), ins("i32.add"), i32Const(kind === CALL_KIND.started ? NO_CALLER : node.chainIndex), ins("i32.store"),
    ...before, ...withPanelHeld(call, [...(takesDefaults ? prepareTarget(node, call, TARGET.inputDefaults) : []), ...wired, ...valuesAreThere(call)]),
    ...(isRun ? runAsOwner(node, call, node.stopsRuns ? runStoppable(node, call) : runTarget(node, call)) : runTarget(node, call)),
    ...withPanelHeld(call, outputs), ...after, ins("end"),
    ...whenLocked([...heldLock.letGo, get(lock), callScheduler("leave_subvi")]), ...heldCall.letGo, get(call.reference), i32Const(kind), get(call.base), i32Const(delivered), callRuntimeLibrary("ovi_reference_end"),
  ];
}

/** Makes sure that the controls of the OVI have their values before it runs: what was set, or their defaults the first time. */
export function withItsValues(node: NodeEmission, call: CallInProgress, request: number): Instruction[] {
  return [i32Const(request), i32Const(OPERATION.begin), ins("i32.store", REQUEST.operation), ...askPanel(node, call, request)];
}

/** Calls the OVI's function with the request at `request`. */
export const askPanel = (node: NodeEmission, call: CallInProgress, request: number): Instruction[] => [i32Const(request), ins("global.set", THREAD_GLOBALS.resumeValue), ...prepareTarget(node, call, TARGET.panelValues)];

/** `body`, which never parks, with nobody else in the panel of the OVI: a Control Value:Set may come from another thread while a call puts its inputs there. */
function withPanelHeld({ target, base }: CallInProgress, body: Instruction[]): Instruction[] {
  const place = [...field(target, TARGET.values), get(base), ins("i32.add")];
  const calling = (name: string) => [...field(target, TARGET.values), ins("if"), ...place, callMemory(name), ins("end")];
  return body.length ? [...calling("lock"), ...body, ...calling("unlock")] : [];
}

/** What a call leaves in the controls it does not fill are its defaults, so nobody has to put them there again (panel-values.ts). */
const valuesAreThere = ({ target, base }: CallInProgress): Instruction[] => [
  ...field(target, TARGET.values), ins("if"), ...field(target, TARGET.values), get(base), ins("i32.add"), i32Const(1), ins("i32.store", VALUES.areThere), ins("end"),
];

export const newCall = (node: NodeEmission): CallInProgress => ({ reference: node.temporal("i32"), target: node.temporal("i32"), base: node.temporal("i32") });

/** Call By Reference: inputs reference, error in and the connector's; outputs reference out, error out and the connector's. */
function callByReference(node: NodeEmission): Instruction[] {
  const [connectorInputs, connectorOutputs] = [node.cat.puertos(node.nodo).in.slice(2), node.cat.puertos(node.nodo).out.slice(2)];
  const [refnum, errorOut] = [node.temporal("i32"), errorPlace(node)];
  const call = newCall(node);
  const wired = connectorInputs.flatMap((port, index) => (node.cableada(index + 2) ? writeInput(node, call, movedTerminal(port), node.entrada(index + 2)) : []));
  const takesDefaults = connectorInputs.some((_, index) => !node.cableada(index + 2));
  const outputs = connectorOutputs.map((port) => outputOf(node, movedTerminal(port)));
  return [
    ...node.entrada(0), ins("local.set", refnum),
    ...beginCall(node, [get(refnum)], CALL_KIND.byReference, errorOut), ins("local.set", call.reference),
    get(call.reference), ins("if"),
    ...makeCall(node, call, CALL_KIND.byReference, { wired, takesDefaults, outputs: outputs.flatMap(({ read }) => read(call)), delivered: 0 }),
    ins("else"), ...outputs.flatMap(({ clear }) => clear), ins("end"),
    get(refnum), i32Const(errorOut), ...outputs.map(({ value }) => value),
  ];
}

/** An output of the call: how it is read from its slot into a place of the node's own, how it is made its type's default, and the value left. */
interface OutputOfCall {
  read(call: CallInProgress): Instruction[];
  clear: Instruction[];
  value: Instruction;
}

function outputOf(node: NodeEmission, terminal: MovedTerminal): OutputOfCall {
  const { type } = terminal;
  if (isByReference(type)) {
    const own = esCluster(type) ? node.bufer(clusterLayout(type).tam) : node.celda();
    const copy = (value: Instruction[]) => copyValueTo(type, value, [i32Const(own)], node.temporal);
    return { read: (call) => copy(slotAddress(call, terminal)), clear: copy(constantOf(type, 0)), value: i32Const(own) };
  }
  const local = node.temporal(valueTypeOf(type));
  return { read: (call) => [...slotAddress(call, terminal), ins(opcode(`${valueTypeOf(type)}.load`)), ins("local.set", local)], clear: [...constantOf(type, 0), ins("local.set", local)], value: get(local) };
}

/** The emitters of these four nodes, by block, for node-table.ts. */
export const OVI_REFERENCE_EMITTERS: Record<string, NodeEmitter> = {
  "static-ovi-reference": staticReference,
  "open-ovi-reference": openReference,
  "close-reference": closeReference,
  "call-by-reference": callByReference,
};
