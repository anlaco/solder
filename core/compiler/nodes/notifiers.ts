// Programming ▸ Synchronization ▸ Notifier Operations (DT-170): the nine functions, computed inside the module by the runtime
// library (native/solder-library/src/notifier_exports.rs) on the Run's notifier table, with what they share with the queues'
// (synchronization-emission.ts). The outputs are left on the stack in the catalog's order. What a Wait remembers from one call
// to the next is in that table, by the address of its record, which is the node's own in each instance of its OVI.

import { arrayOf, inMemory, isNotifierRefnum } from "../../model/types.ts";
import { flattenInto } from "../flat-values.ts";
import { i32Const, ins } from "../instructions.ts";
import { callRuntimeLibrary } from "../runtime-functions.ts";
import { WAIT_RECORD, beginAndWait, carriedType, defaultElement, elementTypeId, errorPlace, loadWord, readElement, readList, word } from "./synchronization-emission.ts";
import type { DataType } from "../../model/types.ts";
import type { NodeEmission, NodeEmitter } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** The bits of a Wait's variant (wait_record.rs SEVERAL, WITH_HISTORY). */
const WAIT_KIND = { several: 1, history: 2 } as const;
const HOLDER = "a notifier";

/** The in-memory type of the notifications of the refnum of type `refnum`. */
function notificationType(refnum: DataType | undefined): DataType {
  if (!isNotifierRefnum(refnum)) throw new Error("the notifier input needs a notifier refnum");
  return carriedType(refnum.of, HOLDER);
}

/** Obtain Notifier: inputs name, notification data type, create if not found?, error in. */
function obtainNotifier(node: NodeEmission): Instruction[] {
  const [refnum, created, errorOut] = [word(node), word(node), errorPlace(node)];
  const notifier = node.logicalTOut(0);
  const notification = isNotifierRefnum(notifier) ? notifier.of : undefined;
  carriedType(notification, HOLDER);
  return [
    ...node.entrada(0), i32Const(elementTypeId(notification!)), ...node.entrada(2), ...node.entrada(3),
    i32Const(refnum), i32Const(created), i32Const(errorOut), i32Const(node.chainIndex), callRuntimeLibrary("notifier_obtain"),
    ...loadWord(refnum), ...loadWord(created), i32Const(errorOut),
  ];
}

/** Send Notification: inputs notifier, notification, error in. */
function sendNotification(node: NodeEmission): Instruction[] {
  const [notification, errorOut] = [node.celda(), errorPlace(node)];
  return [
    ...flattenInto(notificationType(node.logicalTIn(0)), node.entrada(1), notification, node.temporal),
    ...node.entrada(0), i32Const(notification), ...node.entrada(2), i32Const(errorOut), i32Const(node.chainIndex), callRuntimeLibrary("notifier_send"),
    ...node.entrada(0), i32Const(errorOut),
  ];
}

/** What the four Waits do over `record`: inputs 1 to 3 are ignore previous, timeout and error in; `refnum` is the notifier of a wait on one. */
function waitOver(node: NodeEmission, record: number, refnum: Instruction[], type: DataType, variant: number, timedOut: number, errorOut: number): Instruction[] {
  return beginAndWait(node, "notifier_wait", record, [
    i32Const(record), ...refnum, ...node.entrada(1), ...node.entrada(2), ...node.entrada(3), i32Const(timedOut), i32Const(errorOut),
    i32Const(variant), defaultElement(node, type), i32Const(node.chainIndex),
  ]);
}

/** Wait on Notification, or with Notifier History. */
function waitOnNotification(node: NodeEmission, history: number): Instruction[] {
  const [record, timedOut, errorOut] = [node.bufer(WAIT_RECORD.bytes), word(node), errorPlace(node)];
  const type = notificationType(node.logicalTIn(0));
  return [
    ...waitOver(node, record, node.entrada(0), type, history, timedOut, errorOut),
    ...node.entrada(0), ...readElement(node, type, record + WAIT_RECORD.valueCell), ...loadWord(timedOut), i32Const(errorOut),
  ];
}

/** Wait on Notification from Multiple, or with Notifier History: the refnums go in the record and come back as those that answered. */
function waitOnSeveral(node: NodeEmission, history: number): Instruction[] {
  const [record, timedOut, errorOut] = [node.bufer(WAIT_RECORD.bytes), word(node), errorPlace(node)];
  const refnums = node.logicalTIn(0);
  const refnum = typeof refnums === "object" && "array" in refnums ? refnums.array : undefined;
  const type = notificationType(refnum);
  const refnumInMemory = inMemory(refnum!);
  return [
    ...flattenInto(arrayOf(refnumInMemory), node.entrada(0), record + WAIT_RECORD.refnumsCell, node.temporal),
    ...waitOver(node, record, [i32Const(0)], type, WAIT_KIND.several | history, timedOut, errorOut),
    ...readList(node, refnumInMemory, record + WAIT_RECORD.refnumsCell), ...readList(node, type, record + WAIT_RECORD.valueCell), ...loadWord(timedOut), i32Const(errorOut),
  ];
}

/** Cancel Notification: inputs notifier, error in. */
function cancelNotification(node: NodeEmission): Instruction[] {
  const type = notificationType(node.logicalTIn(0));
  const [notification, errorOut] = [node.celda(), errorPlace(node)];
  return [
    ...node.entrada(0), ...node.entrada(1), i32Const(notification), i32Const(errorOut), defaultElement(node, type), i32Const(node.chainIndex), callRuntimeLibrary("notifier_cancel"),
    ...node.entrada(0), ...readElement(node, type, notification), i32Const(errorOut),
  ];
}

/** Get Notifier Status: inputs notifier, error in. */
function getNotifierStatus(node: NodeEmission): Instruction[] {
  const type = notificationType(node.logicalTIn(0));
  const [name, notification, waiting, errorOut] = [node.celda(), node.celda(), word(node), errorPlace(node)];
  return [
    ...node.entrada(0), ...node.entrada(1), i32Const(name), i32Const(notification), i32Const(waiting), i32Const(errorOut), defaultElement(node, type), i32Const(node.chainIndex),
    callRuntimeLibrary("notifier_status"),
    i32Const(name), ...node.entrada(0), ...readElement(node, type, notification), ...loadWord(waiting), i32Const(errorOut),
  ];
}

/** Release Notifier: inputs notifier, force destroy?, error in. */
function releaseNotifier(node: NodeEmission): Instruction[] {
  const type = notificationType(node.logicalTIn(0));
  const [name, notification, errorOut] = [node.celda(), node.celda(), errorPlace(node)];
  return [
    ...node.entrada(0), ...node.entrada(1), ...node.entrada(2), i32Const(name), i32Const(notification), i32Const(errorOut), defaultElement(node, type), i32Const(node.chainIndex),
    callRuntimeLibrary("notifier_release"),
    i32Const(name), ...readElement(node, type, notification), i32Const(errorOut),
  ];
}

/** The emitters of the notifier functions, by block, for node-table.ts. */
export const NOTIFIER_EMITTERS: Record<string, NodeEmitter> = {
  "obtain-notifier": obtainNotifier,
  "send-notification": sendNotification,
  "wait-on-notification": (node) => waitOnNotification(node, 0),
  "wait-on-notification-with-notifier-history": (node) => waitOnNotification(node, WAIT_KIND.history),
  "wait-on-notification-from-multiple": (node) => waitOnSeveral(node, 0),
  "wait-on-notification-from-multiple-with-notifier-history": (node) => waitOnSeveral(node, WAIT_KIND.history),
  "cancel-notification": cancelNotification,
  "get-notifier-status": getNotifierStatus,
  "release-notifier": releaseNotifier,
};
