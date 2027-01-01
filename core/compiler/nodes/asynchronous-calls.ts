// Programming ▸ Application Control's asynchronous calls (DT-182): Start Asynchronous Call, Wait On Asynchronous Call and the node that makes the
// call, which only the compiler puts in a diagram (asynchronous-calls.ts). What a reference keeps of its calls, and who waits for them, is the
// runtime library's (native/solder-library/src/asynchronous_calls.rs).

import { MAKE_ASYNCHRONOUS_CALL } from "../asynchronous-calls.ts";
import type { AsynchronousCall } from "../asynchronous-calls.ts";
import { offsetIn, planCell } from "../clone-data.ts";
import { appendFlatInto, flattenInto } from "../flat-values.ts";
import { i32Const, ins, opcode } from "../instructions.ts";
import { copyValueTo, isByReference } from "../memory-ops.ts";
import { REFERENCE } from "../ovi-targets.ts";
import { REQUEST } from "../panel-values.ts";
import { callRuntimeLibrary, callScheduler } from "../runtime-functions.ts";
import { CALL_BY_REFERENCE, START_ASYNCHRONOUS_CALL, WAIT_ON_ASYNCHRONOUS_CALL, callByReferencePorts } from "../../model/ovi-references.ts";
import { esCluster, inMemory } from "../../model/types.ts";
import { clusterLayout, valueTypeOf } from "../wasm-types.ts";
import { CALL_KIND, beginCall, field, makeCall, movedTerminal, newCall, signatureOf, slotAddress, withItsValues, writeInput } from "./ovi-references.ts";
import { WAIT_RECORD, beginAndWait, defaultElement, errorPlace, readElement, word } from "./synchronization-emission.ts";
import type { ClusterType, DataType } from "../../model/types.ts";
import type { NodeEmission, NodeEmitter } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

const WORD_BYTES = 4;
const SCALAR_BYTES = 8;
/** The timeout of a Wait whose menu has given it none. */
const NO_TIMEOUT = -1;
/** A connector's terminals go behind the reference and the error. */
const FIRST_CONNECTOR_PORT = 2;

const get = (local: number) => ins("local.get", local);
const load = (type: DataType): Instruction => ins(opcode(`${valueTypeOf(type)}.load`));

/** Leaves the call of `reference` going on its own in a clone of the OVI that makes it, whose inputs `inputs` writes. */
export function startCall({ clone, plan, places }: AsynchronousCall, reference: number, base: number, inputs: Instruction[]): Instruction[] {
  const inClone = (place: number): Instruction[] => [get(base), i32Const(offsetIn(clone, place)), ins("i32.add")];
  return [
    i32Const(clone.classAddress), callScheduler("acquire_clone"), ins("local.set", base),
    ...inClone(places.reference), get(reference), ins("i32.store"), ...inputs,
    ...inClone(planCell(clone, plan)), ins("i32.load"), i32Const(clone.classAddress), ...field(reference, REFERENCE.holdsRun), callScheduler("start_detached"),
  ];
}

/** Start Asynchronous Call: inputs reference, error in and the connector's; outputs reference out and error out. */
function startAsynchronousCall(node: NodeEmission): Instruction[] {
  const asynchronousCall = node.oviReferences.asynchronousCall();
  const { clone, places, wired } = asynchronousCall;
  const [refnum, reference, base, errorOut] = [node.temporal("i32"), node.temporal("i32"), node.temporal("i32"), errorPlace(node)];
  const inClone = (place: number): Instruction[] => [get(base), i32Const(offsetIn(clone, place)), ins("i32.add")];
  const inputs = wired.flatMap((terminal, index) => {
    const port = terminal + FIRST_CONNECTOR_PORT;
    const type = node.tIn(port);
    const place = inClone(places.inputs[index]);
    return isByReference(type) ? copyValueTo(type, node.entrada(port), place, node.temporal) : [...place, ...node.entrada(port), ins(opcode(`${valueTypeOf(type)}.store`))];
  });
  return [
    ...node.entrada(0), ins("local.set", refnum),
    ...beginCall(node, [get(refnum)], CALL_KIND.started, errorOut), ins("local.tee", reference), ins("if"),
    ...startCall(asynchronousCall, reference, base, inputs), ins("end"),
    get(refnum), i32Const(errorOut),
  ];
}

/** Makes the call that a Start Asynchronous Call left in this clone, and delivers its outputs. */
function makeAsynchronousCall(node: NodeEmission): Instruction[] {
  const { type, wired } = node.nodo.config as unknown as { type: DataType; wired: number[] };
  const ports = callByReferencePorts({ ...node.nodo, tipo: CALL_BY_REFERENCE });
  const [connectorInputs, connectorOutputs] = [ports.in.slice(FIRST_CONNECTOR_PORT), ports.out.slice(FIRST_CONNECTOR_PORT)];
  if (signatureOf(type) === 0) throw new Error("An asynchronous call needs a strict reference.");
  const given = wired.map((terminal) => movedTerminal(connectorInputs[terminal]));
  const placeOf = (input: DataType): number => (esCluster(input) ? node.bufer(clusterLayout(input).tam) : isByReference(input) ? node.celda() : node.bufer(SCALAR_BYTES));
  const places = { reference: node.bufer(WORD_BYTES, WORD_BYTES), inputs: given.map((input) => placeOf(input.type)) };
  node.oviReferences.takesCallAt(places);
  const [call, outputs] = [newCall(node), node.celda()];
  const inputs = given.flatMap((terminal, index) => {
    const place = i32Const(places.inputs[index]);
    return writeInput(node, call, terminal, isByReference(terminal.type) ? [place] : [place, load(terminal.type)]);
  });
  const flattened = connectorOutputs.map(movedTerminal).flatMap((terminal, index) => {
    const value = [...slotAddress(call, terminal), ...(isByReference(terminal.type) ? [] : [load(terminal.type)])];
    return (index === 0 ? flattenInto : appendFlatInto)(terminal.type, value, outputs, node.temporal);
  });
  return [
    i32Const(places.reference), ins("i32.load"), ins("local.set", call.reference),
    ...makeCall(node, call, CALL_KIND.started, { before: connectorInputs.length === 0 ? withItsValues(node, call, node.bufer(REQUEST.bytes)) : [], wired: inputs, takesDefaults: wired.length < connectorInputs.length, outputs: flattened, after: [get(call.reference), callRuntimeLibrary("invoke_run_ended")], isRun: true, delivered: outputs }),
  ];
}

/** Wait On Asynchronous Call: inputs reference and error in; outputs reference out, error out and the connector's. */
function waitOnAsynchronousCall(node: NodeEmission): Instruction[] {
  const [record, errorOut] = [node.bufer(WAIT_RECORD.bytes), errorPlace(node)];
  const outputTypes = node.cat.puertos(node.nodo).out.slice(FIRST_CONNECTOR_PORT).map(({ type }) => inMemory(type as DataType));
  // The outputs of a call come together, as the fields of a cluster.
  const together: ClusterType = { cluster: outputTypes.map((type, index) => ({ name: `output ${index}`, type })) };
  const [refnum, values] = [node.temporal("i32"), node.temporal("i32")];
  const outputs = outputTypes.map((type, index) => [get(values), i32Const(clusterLayout(together).campos[index].off), ins("i32.add"), ...(isByReference(type) ? [] : [load(type)])]);
  return [
    ...node.entrada(0), ins("local.set", refnum),
    ...beginAndWait(node, "asynchronous_wait", record, [
      i32Const(record), get(refnum), i32Const(signatureOf(node.logicalTIn(0))), i32Const(Number(node.nodo.config?.timeout ?? NO_TIMEOUT)), ...node.entrada(1), i32Const(errorOut), i32Const(word(node)), defaultElement(node, together), i32Const(node.chainIndex),
    ]),
    ...(outputs.length ? [...readElement(node, together, record + WAIT_RECORD.valueCell), ins("local.set", values)] : []),
    get(refnum), i32Const(errorOut), ...outputs.flat(),
  ];
}

/** The emitters of these nodes, by block, for node-table.ts. */
export const ASYNCHRONOUS_CALL_EMITTERS: Record<string, NodeEmitter> = {
  [START_ASYNCHRONOUS_CALL]: startAsynchronousCall,
  [WAIT_ON_ASYNCHRONOUS_CALL]: waitOnAsynchronousCall,
  [MAKE_ASYNCHRONOUS_CALL]: makeAsynchronousCall,
};
