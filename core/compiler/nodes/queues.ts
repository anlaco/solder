// Programming ▸ Synchronization ▸ Queue Operations (DT-130): the nine functions, computed inside the module by the
// runtime library (native/solder-library/src/queue_exports.rs) on the Run's queue table. An element crosses as its flat
// bytes (flat-values.ts) in a cell of the node's record, so a queue holds any type; a wait parks the clump on the
// scheduler's `park_queue` (queue-waits.ts) and its step reads how it ended. Each output gets a place of its own and
// they are left on the stack in the catalog's order.

import { ERROR, esArray, esCluster, inMemory, isQueueRefnum, withoutElementNames } from "../../model/types.ts";
import { defaultFlatBytes, flattenInto, isFlattenable, unflattenFrom, unflattenListFrom } from "../flat-values.ts";
import { i32Const, ins } from "../instructions.ts";
import { callRuntimeLibrary, callScheduler } from "../runtime-functions.ts";
import { clusterLayout } from "../wasm-types.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { ArrayType, DataType } from "../../model/types.ts";
import type { NodeEmitter } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** A queue node's record: native/solder-library/src/queue_exports.rs (its element cell, then what its step keeps). */
const QUEUE_RECORD_BYTES = 28;
/** The record's first word is the cell of its element's flat bytes (queue_run.rs ELEMENT_CELL). */
const ELEMENT_CELL = 0;
/** Get Queue Status's four numbers, I32s side by side (queue_exports.rs `queue_status`). */
const STATUS_NUMBERS: Record<"maxSize" | "count" | "pendingRemove" | "pendingInsert", number> = { maxSize: 0, count: 4, pendingRemove: 8, pendingInsert: 12 };
const ERROR_BYTES = () => clusterLayout(ERROR).tam;
const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** The element type of the queue wired to input `index` (its logical type, before memory layout). */
function elementType(node: NodeEmission, index: number): DataType {
  const queue = node.logicalTIn(index);
  if (!isQueueRefnum(queue) || queue.of === undefined) throw new Error("the queue input needs a queue refnum");
  if (!isFlattenable(inMemory(queue.of))) throw new Error("a queue of this element type is not compiled yet");
  return queue.of;
}

/**
 * A number for an element type, the same for the same type: Obtain Queue of an existing name compares it (FNV-1a over
 * the type's description without its elements' names, which wires do not compare either; only equality matters).
 */
export function elementTypeId(type: DataType): number {
  let hash = FNV_OFFSET;
  for (const byte of new TextEncoder().encode(JSON.stringify(withoutElementNames(type)))) hash = Math.imul(hash ^ byte, FNV_PRIME) >>> 0;
  return hash | 0;
}

/** A place for a value of in-memory type `type`: a cell for a string or an array, a cluster's own bytes. */
const placeFor = (node: NodeEmission, type: DataType) => (esCluster(type) ? node.bufer(clusterLayout(type).tam) : node.celda());

/** A word of the node's own, for a Boolean or I32 output the library writes. */
const word = (node: NodeEmission) => node.bufer(4);
const loadWord = (place: number): Instruction[] => [i32Const(place), ins("i32.load")];
/** The value of in-memory type `type` read from the flat bytes in the cell `cell`. */
const readElement = (node: NodeEmission, type: DataType, cell: number) => unflattenFrom(type, cell, placeFor(node, type), node.temporal);
/** The 1D array of in-memory element type `type` read from the list in the cell `cell`. */
function readList(node: NodeEmission, type: DataType, cell: number): Instruction[] {
  if (esArray(type)) throw new Error("A list of queue elements that are arrays cannot be compiled yet: an array of arrays has no type.");
  const arrayType: ArrayType = { array: type };
  return unflattenListFrom(arrayType, cell, node.celda(), node.temporal);
}

/** A constant cell holding the flat bytes of the default value of `type`. */
const defaultElement = (node: NodeEmission, type: DataType) => i32Const(node.cadena(defaultFlatBytes(type)));

/** Obtain Queue: the queue of its name, or a new one (queue_exports.rs `queue_obtain`). */
export function obtainQueue(node: NodeEmission): Instruction[] {
  const [refnum, created, errorOut] = [word(node), word(node), node.bufer(ERROR_BYTES())];
  const queue = node.logicalTOut(0);
  const element = isQueueRefnum(queue) ? queue.of : undefined;
  if (element === undefined || !isFlattenable(inMemory(element))) throw new Error("a queue of this element type is not compiled yet");
  return [
    ...node.entrada(0), i32Const(elementTypeId(element)), ...node.entrada(2), ...node.entrada(3), ...node.entrada(4),
    i32Const(refnum), i32Const(created), i32Const(errorOut), i32Const(node.chainIndex), callRuntimeLibrary("queue_obtain"),
    ...loadWord(refnum), ...loadWord(created), i32Const(errorOut),
  ];
}

/**
 * The steps of a function that may wait over its record: `_begin` with `beginArguments` (the record first); if it
 * answers that it waits, the park, and `_step` with how the wait ended. A wait ends once (queue-waits.ts).
 */
function beginAndWait(node: NodeEmission, prefix: string, record: number, beginArguments: Instruction[]): Instruction[] {
  // A park point takes its own statement, nothing under it on the stack (stackless.ts).
  const how = node.temporal("i32");
  return [
    ...beginArguments, callRuntimeLibrary(`${prefix}_begin`), ins("if"),
    callScheduler("park_queue"), ins("local.set", how),
    i32Const(record), ins("local.get", how), callRuntimeLibrary(`${prefix}_step`), ins("drop"),
    ins("end"),
  ];
}

/** Enqueue Element, or At Opposite End: inputs queue, element, timeout, error in. */
export function enqueueElement(node: NodeEmission, atFront: boolean): Instruction[] {
  const record = node.bufer(QUEUE_RECORD_BYTES);
  const type = inMemory(elementType(node, 0));
  const [timedOut, errorOut] = [word(node), node.bufer(ERROR_BYTES())];
  const begin = [
    i32Const(record), ...node.entrada(0), ...node.entrada(2), ...node.entrada(3), i32Const(timedOut), i32Const(errorOut), i32Const(atFront ? 1 : 0), i32Const(node.chainIndex),
  ];
  return [...flattenInto(type, node.entrada(1), record + ELEMENT_CELL, node.temporal), ...beginAndWait(node, "queue_enqueue", record, begin), ...node.entrada(0), ...loadWord(timedOut), i32Const(errorOut)];
}

/** Dequeue Element, or Preview Queue Element: inputs queue, timeout, error in. */
export function removeElement(node: NodeEmission, preview: boolean): Instruction[] {
  const record = node.bufer(QUEUE_RECORD_BYTES);
  const type = inMemory(elementType(node, 0));
  const [timedOut, errorOut] = [word(node), node.bufer(ERROR_BYTES())];
  const begin = [
    i32Const(record), ...node.entrada(0), ...node.entrada(1), ...node.entrada(2), i32Const(timedOut), i32Const(errorOut), i32Const(preview ? 1 : 0), defaultElement(node, type), i32Const(node.chainIndex),
  ];
  return [...beginAndWait(node, "queue_remove", record, begin), ...node.entrada(0), ...readElement(node, type, record + ELEMENT_CELL), ...loadWord(timedOut), i32Const(errorOut)];
}

/** Lossy Enqueue Element: inputs queue, element, error in. */
export function lossyEnqueueElement(node: NodeEmission): Instruction[] {
  const record = node.bufer(QUEUE_RECORD_BYTES);
  const type = inMemory(elementType(node, 0));
  const [overflowCell, overflowed, errorOut] = [node.celda(), word(node), node.bufer(ERROR_BYTES())];
  return [
    ...flattenInto(type, node.entrada(1), record + ELEMENT_CELL, node.temporal),
    i32Const(record), ...node.entrada(0), ...node.entrada(2), i32Const(overflowCell), i32Const(overflowed), i32Const(errorOut), defaultElement(node, type), i32Const(node.chainIndex),
    callRuntimeLibrary("queue_lossy"),
    ...node.entrada(0), ...readElement(node, type, overflowCell), ...loadWord(overflowed), i32Const(errorOut),
  ];
}

/** Flush Queue: inputs queue, error in. */
export function flushQueue(node: NodeEmission): Instruction[] {
  const type = inMemory(elementType(node, 0));
  const [remaining, errorOut] = [node.celda(), node.bufer(ERROR_BYTES())];
  return [
    ...node.entrada(0), ...node.entrada(1), i32Const(remaining), i32Const(errorOut), i32Const(node.chainIndex), callRuntimeLibrary("queue_flush"),
    ...node.entrada(0), ...readList(node, type, remaining), i32Const(errorOut),
  ];
}

/** Get Queue Status: inputs queue, return elements?, error in. */
export function getQueueStatus(node: NodeEmission): Instruction[] {
  const type = inMemory(elementType(node, 0));
  const [numbers, elements, name, errorOut] = [node.bufer(16), node.celda(), node.celda(), node.bufer(ERROR_BYTES())];
  const number = (field: keyof typeof STATUS_NUMBERS) => [i32Const(numbers + STATUS_NUMBERS[field]), ins("i32.load")];
  return [
    ...node.entrada(0), ...node.entrada(1), ...node.entrada(2), i32Const(numbers), i32Const(elements), i32Const(name), i32Const(errorOut), i32Const(node.chainIndex),
    callRuntimeLibrary("queue_status"),
    ...number("maxSize"), ...readList(node, type, elements), i32Const(name), ...number("count"), ...node.entrada(0), ...number("pendingRemove"), ...number("pendingInsert"), i32Const(errorOut),
  ];
}

/** Release Queue: inputs queue, force destroy?, error in. */
export function releaseQueue(node: NodeEmission): Instruction[] {
  const type = inMemory(elementType(node, 0));
  const [name, remaining, errorOut] = [node.celda(), node.celda(), node.bufer(ERROR_BYTES())];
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

export const QUEUE_FUNCTIONS = new Set(Object.keys(QUEUE_EMITTERS));
