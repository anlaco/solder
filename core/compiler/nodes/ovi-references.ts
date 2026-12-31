// Programming ▸ Application Control's references to OVIs (DT-181): Static OVI Reference, Open OVI Reference, Close Reference and Call By
// Reference. The refnums are the runtime library's (native/solder-library/src/ovi_references.rs); a call is made here, as a subOVI's is
// (subovi-calls.ts), but on what the target the refnum names says (ovi-targets.ts) and not on an instance known when it is compiled.

import { connectorIndexOf, isOviReference, isStrictOviReference } from "../../model/ovi-references.ts";
import { isLoadedOvi } from "../../model/polymorphic.ts";
import { PATH, esCluster, inMemory } from "../../model/types.ts";
import { constantOf } from "../constants.ts";
import { i32Const, ins, opcode } from "../instructions.ts";
import { copyValueTo, isByReference } from "../memory-ops.ts";
import { NO_FUNCTION, REFERENCE, TARGET, connectorSignature } from "../ovi-targets.ts";
import { CLUMP_TYPE, callRuntimeLibrary, callScheduler } from "../runtime-functions.ts";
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

const signatureOf = (type: DataType): number => (isStrictOviReference(type) ? connectorSignature(type) : NO_SIGNATURE);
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
interface CallInProgress {
  reference: number;
  target: number;
  base: number;
}

/** A terminal of the connector as the call moves its value: its in-memory type and its place among the target's slots. */
interface MovedTerminal {
  type: DataType;
  slotIndex: number;
}

const movedTerminal = (port: Port): MovedTerminal => ({ type: inMemory(port.type as DataType), slotIndex: connectorIndexOf(port.name) });
const field = (record: number, offset: number): Instruction[] => [get(record), ins("i32.load", offset)];
/** The address of the slot of a terminal in the OVI called. */
const slotAddress = ({ target, base }: CallInProgress, { slotIndex }: MovedTerminal): Instruction[] => [...field(target, TARGET.slots), ins("i32.load", slotIndex * WORD_BYTES), get(base), ins("i32.add")];

/** What to do when a target has a function at the place `offset` of its record, on the data of the clone called, and otherwise. */
function whenTargetHas(target: number, offset: number, body: Instruction[], otherwise: Instruction[] = []): Instruction[] {
  return [...field(target, offset), i32Const(NO_FUNCTION), ins("i32.ne"), ins("if"), ...body, ...(otherwise.length ? [ins("else"), ...otherwise] : []), ins("end")];
}

/** Calls a function of the target's that prepares its clone, and never parks; nothing when it has none. */
function prepareTarget(node: NodeEmission, { target, base }: CallInProgress, offset: number): Instruction[] {
  const { before, after } = onDataAt(base, node.temporal("i32"));
  return whenTargetHas(target, offset, [...before, ...field(target, offset), ins("call_indirect", CLUMP_TYPE), ...after]);
}

/** Runs the OVI: its function by the module's table, or its group of clumps. Which OVI it is is not known here, so its function is called as one that may park. */
function runTarget(node: NodeEmission, { target, base }: CallInProgress): Instruction[] {
  const { before, after } = onDataAt(base, node.temporal("i32"));
  const call: Instruction = { ...ins("call_indirect", CLUMP_TYPE), around: { before: [...before, ...field(target, TARGET.direct)], after } };
  return whenTargetHas(target, TARGET.direct, [call], [...field(target, TARGET.group), get(base), ins("i32.add"), ins("i32.load"), callScheduler("run_group"), ins("drop")]);
}

function writeInput(node: NodeEmission, call: CallInProgress, terminal: MovedTerminal, value: Instruction[]): Instruction[] {
  if (isByReference(terminal.type)) return copyValueTo(terminal.type, value, slotAddress(call, terminal), node.temporal);
  return [...slotAddress(call, terminal), ...value, ins(opcode(`${valueTypeOf(terminal.type)}.store`))];
}

/** Call By Reference: inputs reference, error in and the connector's; outputs reference out, error out and the connector's. */
function callByReference(node: NodeEmission): Instruction[] {
  const [connectorInputs, connectorOutputs] = [node.cat.puertos(node.nodo).in.slice(2), node.cat.puertos(node.nodo).out.slice(2)];
  const [refnum, errorOut] = [node.temporal("i32"), errorPlace(node)];
  const call: CallInProgress = { reference: node.temporal("i32"), target: node.temporal("i32"), base: node.temporal("i32") };
  const wired = connectorInputs.flatMap((port, index) => (node.cableada(index + 2) ? writeInput(node, call, movedTerminal(port), node.entrada(index + 2)) : []));
  const takesDefaults = connectorInputs.some((_, index) => !node.cableada(index + 2));
  const outputs = connectorOutputs.map((port) => outputOf(node, movedTerminal(port)));
  return [
    ...node.entrada(0), ins("local.set", refnum),
    i32Const(node.oviReferences.table), get(refnum), i32Const(signatureOf(node.logicalTIn(0))), ...node.entrada(1), i32Const(errorOut), i32Const(node.chainIndex),
    callRuntimeLibrary("ovi_reference_begin"), ins("local.set", call.reference),
    get(call.reference), ins("if"),
    ...field(call.reference, REFERENCE.lock), callScheduler("enter_subvi"), ins("drop"),
    ...field(call.reference, REFERENCE.target), ins("local.set", call.target),
    get(call.reference), callRuntimeLibrary("ovi_reference_enter"), ins("local.set", call.base),
    ...field(call.reference, REFERENCE.isNew), ins("if"), ...prepareTarget(node, call, TARGET.freshClone), get(call.reference), i32Const(0), ins("i32.store", REFERENCE.isNew), ins("end"),
    ...field(call.target, TARGET.callerCell), get(call.base), ins("i32.add"), i32Const(node.chainIndex), ins("i32.store"),
    ...(takesDefaults ? prepareTarget(node, call, TARGET.inputDefaults) : []), ...wired,
    ...runTarget(node, call),
    ...outputs.flatMap(({ read }) => read(call)),
    ...field(call.reference, REFERENCE.lock), callScheduler("leave_subvi"), get(call.reference), callRuntimeLibrary("ovi_reference_end"),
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
