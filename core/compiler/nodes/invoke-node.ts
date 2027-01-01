// The Invoke Node (DT-184). Run OVI is a Call By Reference with no terminals, or an asynchronous call when it does not wait; Control Value:Set, Get and
// Reinitialize All go through a function of the OVI named (panel-values.ts), on the clone of the reference. What each may do is the
// runtime library's (native/solder-library/src/invoke_node.rs).

import { METHOD, isTreeMethod, methodOf } from "../../model/invoke-node.ts";
import { i32Const, ins } from "../instructions.ts";
import { REFERENCE, TARGET } from "../ovi-targets.ts";
import { OPERATION, REQUEST } from "../panel-values.ts";
import { callRuntimeLibrary, callScheduler } from "../runtime-functions.ts";
import { SCOPE } from "../scheduler-scopes.ts";
import { startCall } from "./asynchronous-calls.ts";
import { CALL_KIND, askPanel, field, makeCall, newCall, prepareTarget, scopeOfRun, withItsValues } from "./ovi-references.ts";
import { errorPlace } from "./synchronization-emission.ts";
import { treeMethod } from "./tree-methods.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** The inputs, in the order of invokeNodePorts: the reference and the error, and then the method's. */
const INPUTS = { reference: 0, errorIn: 1, first: 2, second: 3 };
const OPERATIONS: Readonly<Record<string, number>> = { [METHOD.reinitializeAll]: OPERATION.reinitialize, [METHOD.setValue]: OPERATION.set, [METHOD.getValue]: OPERATION.get };

export function invokeNode(node: NodeEmission): Instruction[] {
  const method = methodOf(node.nodo)?.name;
  if (method === METHOD.reinitialize) return reinitializeControl(node);
  if (method === METHOD.run) return runOvi(node);
  if (method === METHOD.abort) return abortOvi(node);
  if (isTreeMethod(method)) return treeMethod(node);
  return throughThePanel(node, OPERATIONS[method ?? ""]);
}

/** Reinitialize To Default of the control or the indicator it is linked to: inputs and outputs, the error. */
function reinitializeControl(node: NodeEmission): Instruction[] {
  const [incoming, errorOut] = [node.temporal("i32"), errorPlace(node)];
  return [
    ...node.entrada(0), ins("local.set", incoming), ins("local.get", incoming), i32Const(errorOut), callRuntimeLibrary("invoke_may_go_on"),
    ins("if"), ...node.reinitialize(String(node.nodo.config?.link), node), ins("end"), i32Const(errorOut),
  ];
}

/** The library's arguments of every method: the table, the refnum of the local `refnum`; and the errors, after its own. */
const errorsOf = (node: NodeEmission, errorOut: number): Instruction[] => [...node.entrada(INPUTS.errorIn), i32Const(errorOut), i32Const(node.chainIndex)];

function runOvi(node: NodeEmission): Instruction[] {
  node.oviReferences.reachesPanels();
  const [refnum, base, errorOut, call] = [node.temporal("i32"), node.temporal("i32"), errorPlace(node), newCall(node)];
  const request = node.bufer(REQUEST.bytes);
  const get = (local: number) => ins("local.get", local);
  return [
    ...node.entrada(INPUTS.reference), ins("local.set", refnum),
    i32Const(node.oviReferences.table), get(refnum), ...node.entrada(INPUTS.second), ...errorsOf(node, errorOut), callRuntimeLibrary("invoke_run_begin"), ins("local.tee", call.reference),
    ins("if"),
    ...node.entrada(INPUTS.first), ins("if"),
    ...makeCall(node, call, CALL_KIND.byReference, { before: withItsValues(node, call, request), wired: [], takesDefaults: false, outputs: [], after: [get(call.reference), callRuntimeLibrary("invoke_run_ended")], isRun: true, delivered: 0 }), ...saysStopped(node, errorOut),
    ins("else"), ...startCall(node.oviReferences.asynchronousCall(), call.reference, base, []), ins("end"),
    ins("end"),
    get(refnum), i32Const(errorOut),
  ];
}

/** Who waited for a run that Abort OVI stopped is told. */
function saysStopped(node: NodeEmission, errorOut: number): Instruction[] {
  if (!node.stopsRuns) return [];
  return [i32Const(scopeOfRun(node)), ins("i32.atomic.load", SCOPE.aborted), ins("if"), i32Const(errorOut), i32Const(node.chainIndex), callRuntimeLibrary("invoke_was_stopped"), ins("end")];
}

/** Abort OVI: the clump waits until what it stopped has ended, and goes no further if it is part of it. */
function abortOvi(node: NodeEmission): Instruction[] {
  node.oviReferences.stopsRuns();
  const [refnum, errorOut] = [node.temporal("i32"), errorPlace(node)];
  return [
    ...node.entrada(INPUTS.reference), ins("local.set", refnum),
    i32Const(node.oviReferences.table), ins("local.get", refnum), ...errorsOf(node, errorOut), callRuntimeLibrary("invoke_abort"),
    ins("if"), callScheduler("park_queue"), ins("drop"), ins("end"),
    ins("local.get", refnum), i32Const(errorOut),
  ];
}

function throughThePanel(node: NodeEmission, operation: number): Instruction[] {
  node.oviReferences.reachesPanels();
  const [refnum, errorOut, call] = [node.temporal("i32"), errorPlace(node), newCall(node)];
  const [request, flat] = [node.bufer(REQUEST.bytes), node.celda()];
  const inRequest = (offset: number): Instruction[] => [i32Const(request), ins("i32.load", offset)];
  const isReinitialize = operation === OPERATION.reinitialize;
  const got = node.celda();
  return [
    ...node.entrada(INPUTS.reference), ins("local.set", refnum),
    i32Const(request), i32Const(operation), ins("i32.store", REQUEST.operation), i32Const(request), i32Const(flat), ins("i32.store", REQUEST.flat),
    i32Const(node.oviReferences.table), ins("local.get", refnum), ...(isReinitialize ? [i32Const(0)] : node.entrada(INPUTS.first)), ...(operation === OPERATION.set ? node.entrada(INPUTS.second) : [i32Const(0)]),
    i32Const(request), ...errorsOf(node, errorOut), callRuntimeLibrary("invoke_panel_begin"), ins("local.tee", call.reference),
    ins("if"),
    ...field(call.reference, REFERENCE.target), ins("local.set", call.target), ...inRequest(REQUEST.clone), ins("local.set", call.base),
    ...inRequest(REQUEST.isNew), ins("if"), ...prepareTarget(node, call, TARGET.freshClone), ins("end"),
    ...askPanel(node, call, request),
    ins("end"),
    ...(operation === OPERATION.get ? [ins("local.get", call.reference), i32Const(request), i32Const(got), callRuntimeLibrary("invoke_value_got")] : []),
    ins("local.get", call.reference), ins("if"), ins("local.get", call.reference), i32Const(CALL_KIND.byReference), ...inRequest(REQUEST.clone), i32Const(0), callRuntimeLibrary("ovi_reference_end"), ins("end"),
    ins("local.get", refnum), i32Const(errorOut), ...(operation === OPERATION.get ? [i32Const(got)] : []),
  ];
}
