// Programming ▸ Synchronization ▸ Queue Operations (DT-130): the nine functions, computed inside the module by the
// runtime library (native/solder-library/src/queue_exports.rs) on the Run's queue table. An element crosses as its flat
// bytes (flat-values.mjs) in a cell of the node's record, so a queue holds any type; a wait parks the clump on the
// scheduler's `park_queue` (queue-waits.mjs) and its step reads how it ended. Each output gets a place of its own and
// they are left on the stack in the catalog's order.

import { ERROR, esCluster, inMemory, isQueueRefnum } from "../../model/types.mjs";
import { defaultFlatBytes, flattenInto, isFlattenable, unflattenFrom, unflattenListFrom } from "../flat-values.mjs";
import { i32Const, ins } from "../instructions.mjs";
import { callRuntimeLibrary, callScheduler } from "../runtime-functions.mjs";
import { clusterLayout } from "../wasm-types.mjs";

/** A queue node's record: native/solder-library/src/queue_exports.rs (its element cell, then what its step keeps). */
const QUEUE_RECORD_BYTES = 28;
/** The record's first word is the cell of its element's flat bytes (queue_run.rs ELEMENT_CELL). */
const ELEMENT_CELL = 0;
/** Get Queue Status's four numbers, I32s side by side (queue_exports.rs `queue_status`). */
const STATUS_NUMBERS = { maxSize: 0, count: 4, pendingRemove: 8, pendingInsert: 12 };
const ERROR_BYTES = () => clusterLayout(ERROR).tam;
const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** The element type of the queue wired to input `index` (its logical type, before memory layout). */
function elementType(node, index) {
  const queue = node.logicalTIn(index);
  if (!isQueueRefnum(queue) || queue.of === undefined) throw new Error("the queue input needs a queue refnum");
  if (!isFlattenable(inMemory(queue.of))) throw new Error("a queue of this element type is not compiled yet");
  return queue.of;
}

/**
 * A number for an element type, the same for the same type: Obtain Queue of an existing name compares it (FNV-1a over
 * the type's description, as only equality matters).
 */
export function elementTypeId(type) {
  let hash = FNV_OFFSET;
  for (const byte of new TextEncoder().encode(JSON.stringify(type))) hash = Math.imul(hash ^ byte, FNV_PRIME) >>> 0;
  return hash | 0;
}

/** A place for a value of in-memory type `type`: a cell for a string or an array, a cluster's own bytes. */
const placeFor = (node, type) => (esCluster(type) ? node.bufer(clusterLayout(type).tam) : node.celda());

/** A word of the node's own, for a Boolean or I32 output the library writes. */
const word = (node) => node.bufer(4);
const loadWord = (place) => [i32Const(place), ins("i32.load")];
/** The value of in-memory type `type` read from the flat bytes in the cell `cell`. */
const readElement = (node, type, cell) => unflattenFrom(type, cell, placeFor(node, type), node.temporal);
/** The 1D array of in-memory element type `type` read from the list in the cell `cell`. */
function readList(node, type, cell) {
  const arrayType = { array: type };
  return unflattenListFrom(arrayType, cell, node.celda(), node.temporal);
}

/** A constant cell holding the flat bytes of the default value of `type`. */
const defaultElement = (node, type) => i32Const(node.cadena(defaultFlatBytes(type)));

export function obtainQueue(node) {
  const [refnum, created, errorOut] = [word(node), word(node), node.bufer(ERROR_BYTES())];
  const element = node.logicalTOut(0).of;
  if (!isFlattenable(inMemory(element))) throw new Error("a queue of this element type is not compiled yet");
  return [
    ...node.entrada(0), i32Const(elementTypeId(element)), ...node.entrada(2), ...node.entrada(3), ...node.entrada(4),
    i32Const(refnum), i32Const(created), i32Const(errorOut), i32Const(node.chainIndex), callRuntimeLibrary("queue_obtain"),
    ...loadWord(refnum), ...loadWord(created), i32Const(errorOut),
  ];
}

/**
 * The steps of a function that may wait over its record: `_begin` with `beginArguments` (the record first); if it
 * answers that it waits, the park, and `_step` with how the wait ended. A wait ends once (queue-waits.mjs).
 */
function beginAndWait(node, prefix, record, beginArguments) {
  // A park point takes its own statement, nothing under it on the stack (stackless.mjs).
  const how = node.temporal("i32");
  return [
    ...beginArguments, callRuntimeLibrary(`${prefix}_begin`), ins("if"),
    callScheduler("park_queue"), ins("local.set", how),
    i32Const(record), ins("local.get", how), callRuntimeLibrary(`${prefix}_step`), ins("drop"),
    ins("end"),
  ];
}

/** Enqueue Element, or At Opposite End: inputs queue, element, timeout, error in. */
export function enqueueElement(node, atFront) {
  const record = node.bufer(QUEUE_RECORD_BYTES);
  const type = inMemory(elementType(node, 0));
  const [timedOut, errorOut] = [word(node), node.bufer(ERROR_BYTES())];
  const begin = [
    i32Const(record), ...node.entrada(0), ...node.entrada(2), ...node.entrada(3), i32Const(timedOut), i32Const(errorOut), i32Const(atFront ? 1 : 0), i32Const(node.chainIndex),
  ];
  return [...flattenInto(type, node.entrada(1), record + ELEMENT_CELL, node.temporal), ...beginAndWait(node, "queue_enqueue", record, begin), ...node.entrada(0), ...loadWord(timedOut), i32Const(errorOut)];
}

/** Dequeue Element, or Preview Queue Element: inputs queue, timeout, error in. */
export function removeElement(node, preview) {
  const record = node.bufer(QUEUE_RECORD_BYTES);
  const type = inMemory(elementType(node, 0));
  const [timedOut, errorOut] = [word(node), node.bufer(ERROR_BYTES())];
  const begin = [
    i32Const(record), ...node.entrada(0), ...node.entrada(1), ...node.entrada(2), i32Const(timedOut), i32Const(errorOut), i32Const(preview ? 1 : 0), defaultElement(node, type), i32Const(node.chainIndex),
  ];
  return [...beginAndWait(node, "queue_remove", record, begin), ...node.entrada(0), ...readElement(node, type, record + ELEMENT_CELL), ...loadWord(timedOut), i32Const(errorOut)];
}

/** Lossy Enqueue Element: inputs queue, element, error in. */
export function lossyEnqueueElement(node) {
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
export function flushQueue(node) {
  const type = inMemory(elementType(node, 0));
  const [remaining, errorOut] = [node.celda(), node.bufer(ERROR_BYTES())];
  return [
    ...node.entrada(0), ...node.entrada(1), i32Const(remaining), i32Const(errorOut), i32Const(node.chainIndex), callRuntimeLibrary("queue_flush"),
    ...node.entrada(0), ...readList(node, type, remaining), i32Const(errorOut),
  ];
}

/** Get Queue Status: inputs queue, return elements?, error in. */
export function getQueueStatus(node) {
  const type = inMemory(elementType(node, 0));
  const [numbers, elements, name, errorOut] = [node.bufer(16), node.celda(), node.celda(), node.bufer(ERROR_BYTES())];
  const number = (field) => [i32Const(numbers + STATUS_NUMBERS[field]), ins("i32.load")];
  return [
    ...node.entrada(0), ...node.entrada(1), ...node.entrada(2), i32Const(numbers), i32Const(elements), i32Const(name), i32Const(errorOut), i32Const(node.chainIndex),
    callRuntimeLibrary("queue_status"),
    ...number("maxSize"), ...readList(node, type, elements), i32Const(name), ...number("count"), ...node.entrada(0), ...number("pendingRemove"), ...number("pendingInsert"), i32Const(errorOut),
  ];
}

/** Release Queue: inputs queue, force destroy?, error in. */
export function releaseQueue(node) {
  const type = inMemory(elementType(node, 0));
  const [name, remaining, errorOut] = [node.celda(), node.celda(), node.bufer(ERROR_BYTES())];
  return [
    ...node.entrada(0), ...node.entrada(1), ...node.entrada(2), i32Const(name), i32Const(remaining), i32Const(errorOut), i32Const(node.chainIndex),
    callRuntimeLibrary("queue_release"),
    i32Const(name), ...readList(node, type, remaining), i32Const(errorOut),
  ];
}

/** The emitters of the queue functions, by block, for node-table.mjs. */
export const QUEUE_EMITTERS = {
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
