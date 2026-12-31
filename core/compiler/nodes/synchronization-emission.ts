// What the nodes of queues (queues.ts, DT-130), of notifiers and of occurrences (notifiers.ts, occurrences.ts, DT-170) share: a value crosses to the runtime
// library (native/solder-library) as its flat bytes (flat-values.ts) in a cell, so both hold any type; each output gets a
// place of its own; and a wait parks the clump on the scheduler's `park_queue` (queue-waits.ts) and reads how it ended.

import { ERROR, esArray, esCluster, inMemory, withoutElementNames } from "../../model/types.ts";
import { defaultFlatBytes, isFlattenable, unflattenFrom, unflattenListFrom } from "../flat-values.ts";
import { i32Const, ins } from "../instructions.ts";
import { callRuntimeLibrary, callScheduler } from "../runtime-functions.ts";
import { clusterLayout } from "../wasm-types.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { ArrayType, DataType } from "../../model/types.ts";
import type { Instruction } from "../wasm-encoder.ts";

/**
 * The record of a node that may wait (native/solder-library/src/wait_record.rs): the cell of the flat bytes it waits for or
 * inserts, and the cell of the refnums of a wait on several notifiers; the rest is the library's.
 */
export const WAIT_RECORD = { valueCell: 0, refnumsCell: 28, bytes: 32 } as const;

/** A place for the node's error out. */
export const errorPlace = (node: NodeEmission) => node.bufer(clusterLayout(ERROR).tam);

const FNV_OFFSET = 0x811c9dc5;
const FNV_PRIME = 0x01000193;

/** The in-memory type of the values that `holder` ("a queue") holds, the data type `type` of its refnum. */
export function carriedType(type: DataType | undefined, holder: string): DataType {
  if (type === undefined || !isFlattenable(inMemory(type))) throw new Error(`${holder} of this type is not compiled yet`);
  return inMemory(type);
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
/** For JSON.stringify: a type read from a file may have its keys in another order than the same one made here. */
const keysInOrder = (_key: string, value: unknown): unknown => (isRecord(value) ? Object.fromEntries(Object.entries(value).sort(([one], [other]) => (one < other ? -1 : 1))) : value);

/**
 * A number for an element type, the same for the same type: Obtain Queue and Obtain Notifier of an existing name compare
 * it (FNV-1a over the type's description without its elements' names, which wires do not compare either; only equality
 * matters).
 */
export function elementTypeId(type: DataType): number {
  let hash = FNV_OFFSET;
  for (const byte of new TextEncoder().encode(JSON.stringify(withoutElementNames(type), keysInOrder))) hash = Math.imul(hash ^ byte, FNV_PRIME) >>> 0;
  return hash | 0;
}

/** A place for a value of in-memory type `type`: a cell for a string or an array, a cluster's own bytes. */
const placeFor = (node: NodeEmission, type: DataType) => (esCluster(type) ? node.bufer(clusterLayout(type).tam) : node.celda());

/** A word of the node's own, for a Boolean or I32 output the library writes. */
export const word = (node: NodeEmission) => node.bufer(4);
export const loadWord = (place: number): Instruction[] => [i32Const(place), ins("i32.load")];
/** The value of in-memory type `type` read from the flat bytes in the cell `cell`. */
export const readElement = (node: NodeEmission, type: DataType, cell: number) => unflattenFrom(type, cell, placeFor(node, type), node.temporal);
/** The 1D array of in-memory element type `type` read from the list in the cell `cell`. */
export function readList(node: NodeEmission, type: DataType, cell: number): Instruction[] {
  if (esArray(type)) throw new Error("A list of values that are arrays cannot be compiled yet: an array of arrays has no type.");
  const arrayType: ArrayType = { array: type };
  return unflattenListFrom(arrayType, cell, node.celda(), node.temporal);
}

/** A constant cell holding the flat bytes of the default value of `type`. */
export const defaultElement = (node: NodeEmission, type: DataType) => i32Const(node.cadena(defaultFlatBytes(type)));

/**
 * The steps of a function that may wait over its record: `_begin` with `beginArguments` (the record first); if it
 * answers that it waits, the park, and `_step` with how the wait ended. A wait ends once (queue-waits.ts).
 */
export function beginAndWait(node: NodeEmission, prefix: string, record: number, beginArguments: Instruction[]): Instruction[] {
  // A park point takes its own statement, nothing under it on the stack (stackless.ts).
  const how = node.temporal("i32");
  return [
    ...beginArguments, callRuntimeLibrary(`${prefix}_begin`), ins("if"),
    callScheduler("park_queue"), ins("local.set", how),
    i32Const(record), ins("local.get", how), callRuntimeLibrary(`${prefix}_step`), ins("drop"),
    ins("end"),
  ];
}
