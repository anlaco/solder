// Programming ▸ Synchronization ▸ Queue Operations (DT-130): the nine functions, computed inside the module by the
// runtime library (native/solder-library/src/queue_exports.rs) on the Run's queue table, with
// what they share with the notifiers' (synchronization-emission.ts). The outputs are left on the stack in the catalog's order.

import { isQueueRefnum } from "../../model/types.ts";
import { flattenInto } from "../flat-values.ts";
import { i32Const, ins } from "../instructions.ts";
import { callRuntimeLibrary } from "../runtime-functions.ts";
import { WAIT_RECORD, beginAndWait, carriedType, defaultElement, elementTypeId, errorPlace, loadWord, readElement, readList, word } from "./synchronization-emission.ts";
import type { DataType } from "../../model/types.ts";
import type { NodeEmission, NodeEmitter } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** Get Queue Status's four numbers, I32s side by side (queue_exports.rs `queue_status`). */
const STATUS_NUMBERS: Record<"maxSize" | "count" | "pendingRemove" | "pendingInsert", number> = { maxSize: 0, count: 4, pendingRemove: 8, pendingInsert: 12 };

/** The in-memory element type of the queue wired to input 0. */
function elementType(node: NodeEmission): DataType {
  const queue = node.logicalTIn(0);
  if (!isQueueRefnum(queue)) throw new Error("the queue input needs a queue refnum");
  return carriedType(queue.of, "a queue");
}

/** Obtain Queue: the queue of its name, or a new one (queue_exports.rs `queue_obtain`). */
export function obtainQueue(node: NodeEmission): Instruction[] {
  const [refnum, created, errorOut] = [word(node), word(node), errorPlace(node)];
  const queue = node.logicalTOut(0);
  const element = isQueueRefnum(queue) ? queue.of : undefined;
  carriedType(element, "a queue");
  return [
    ...node.entrada(0), i32Const(elementTypeId(element!)), ...node.entrada(2), ...node.entrada(3), ...node.entrada(4),
    i32Const(refnum), i32Const(created), i32Const(errorOut), i32Const(node.chainIndex), callRuntimeLibrary("queue_obtain"),
    ...loadWord(refnum), ...loadWord(created), i32Const(errorOut),
  ];
}

/** Enqueue Element, or At Opposite End: inputs queue, element, timeout, error in. */
export function enqueueElement(node: NodeEmission, atFront: boolean): Instruction[] {
  const record = node.bufer(WAIT_RECORD.bytes);
  const type = elementType(node);
  const [timedOut, errorOut] = [word(node), errorPlace(node)];
  const begin = [
    i32Const(record), ...node.entrada(0), ...node.entrada(2), ...node.entrada(3), i32Const(timedOut), i32Const(errorOut), i32Const(atFront ? 1 : 0), i32Const(node.chainIndex),
  ];
  return [...flattenInto(type, node.entrada(1), record + WAIT_RECORD.valueCell, node.temporal), ...beginAndWait(node, "queue_enqueue", record, begin), ...node.entrada(0), ...loadWord(timedOut), i32Const(errorOut)];
}

/** Dequeue Element, or Preview Queue Element: inputs queue, timeout, error in. */
export function removeElement(node: NodeEmission, preview: boolean): Instruction[] {
  const record = node.bufer(WAIT_RECORD.bytes);
  const type = elementType(node);
  const [timedOut, errorOut] = [word(node), errorPlace(node)];
  const begin = [
    i32Const(record), ...node.entrada(0), ...node.entrada(1), ...node.entrada(2), i32Const(timedOut), i32Const(errorOut), i32Const(preview ? 1 : 0), defaultElement(node, type), i32Const(node.chainIndex),
  ];
  return [...beginAndWait(node, "queue_remove", record, begin), ...node.entrada(0), ...readElement(node, type, record + WAIT_RECORD.valueCell), ...loadWord(timedOut), i32Const(errorOut)];
}

/** Lossy Enqueue Element: inputs queue, element, error in. */
export function lossyEnqueueElement(node: NodeEmission): Instruction[] {
  const record = node.bufer(WAIT_RECORD.bytes);
  const type = elementType(node);
  const [overflowCell, overflowed, errorOut] = [node.celda(), word(node), errorPlace(node)];
  return [
    ...flattenInto(type, node.entrada(1), record + WAIT_RECORD.valueCell, node.temporal),
    i32Const(record), ...node.entrada(0), ...node.entrada(2), i32Const(overflowCell), i32Const(overflowed), i32Const(errorOut), defaultElement(node, type), i32Const(node.chainIndex),
    callRuntimeLibrary("queue_lossy"),
    ...node.entrada(0), ...readElement(node, type, overflowCell), ...loadWord(overflowed), i32Const(errorOut),
  ];
}

/** Flush Queue: inputs queue, error in. */
export function flushQueue(node: NodeEmission): Instruction[] {
  const type = elementType(node);
  const [remaining, errorOut] = [node.celda(), errorPlace(node)];
  return [
    ...node.entrada(0), ...node.entrada(1), i32Const(remaining), i32Const(errorOut), i32Const(node.chainIndex), callRuntimeLibrary("queue_flush"),
    ...node.entrada(0), ...readList(node, type, remaining), i32Const(errorOut),
  ];
}

/** Get Queue Status: inputs queue, return elements?, error in. */
export function getQueueStatus(node: NodeEmission): Instruction[] {
  const type = elementType(node);
  const [numbers, elements, name, errorOut] = [node.bufer(16), node.celda(), node.celda(), errorPlace(node)];
  const number = (field: keyof typeof STATUS_NUMBERS) => [i32Const(numbers + STATUS_NUMBERS[field]), ins("i32.load")];
  return [
    ...node.entrada(0), ...node.entrada(1), ...node.entrada(2), i32Const(numbers), i32Const(elements), i32Const(name), i32Const(errorOut), i32Const(node.chainIndex),
    callRuntimeLibrary("queue_status"),
    ...number("maxSize"), ...readList(node, type, elements), i32Const(name), ...number("count"), ...node.entrada(0), ...number("pendingRemove"), ...number("pendingInsert"), i32Const(errorOut),
  ];
}

/** Release Queue: inputs queue, force destroy?, error in. */
export function releaseQueue(node: NodeEmission): Instruction[] {
  const type = elementType(node);
  const [name, remaining, errorOut] = [node.celda(), node.celda(), errorPlace(node)];
  return [
    ...node.entrada(0), ...node.entrada(1), ...node.entrada(2), i32Const(name), i32Const(remaining), i32Const(errorOut), i32Const(node.chainIndex),
    callRuntimeLibrary("queue_release"),
    i32Const(name), ...readList(node, type, remaining), i32Const(errorOut),
  ];
}

/** The emitters of the queue functions, by block, for node-table.ts. */
export const QUEUE_EMITTERS: Record<string, NodeEmitter> = {
  "obtain-queue": obtainQueue,
  "enqueue-element": (node) => enqueueElement(node, false),
  "enqueue-element-at-opposite-end": (node) => enqueueElement(node, true),
  "lossy-enqueue-element": lossyEnqueueElement,
  "dequeue-element": (node) => removeElement(node, false),
  "preview-queue-element": (node) => removeElement(node, true),
  "flush-queue": flushQueue,
  "get-queue-status": getQueueStatus,
  "release-queue": releaseQueue,
};
