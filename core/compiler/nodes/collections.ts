// Maps and sets (DT-179): in memory a cell with the address of a tree that is counted and shared, as a variant. Every function is the runtime library's
// (native/solder-library/src/collection_exports.rs). A key or a value goes in and out by the address of a place in memory, next to the bytes of its
// type, so what is inside is copied and compared in one piece of code, whatever its type.

import { esCluster, inMemory, isMap, isSet, typesInCollection } from "../../model/types.ts";
import { typeBytesOf } from "../constants.ts";
import { i32Const, ins, opcode } from "../instructions.ts";
import { NULL_HANDLE, isByReference } from "../memory-ops.ts";
import { callRuntimeLibrary } from "../runtime-functions.ts";
import { clusterLayout, valueTypeOf } from "../wasm-types.ts";
import type { DataType } from "../../model/types.ts";
import type { NodeEmission, NodeEmitter } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** What Insert Into Map says of the key, in the bits of one word (collection_exports.rs). */
const [WAS_THERE, IS_UNCHANGED] = [1, 2];
const SCALAR_BYTES = 8;
const NO_TYPE = i32Const(NULL_HANDLE);

const get = (local: number): Instruction => ins("local.get", local);
const set = (local: number): Instruction => ins("local.set", local);

/** The types of the keys and the values of the collection of type `type`, as the instructions that leave their bytes; a set has none of the second. */
function typesOf(type: DataType): { key: DataType; value?: DataType; bytes: Instruction[] } {
  if (!isSet(type) && !isMap(type)) throw new Error("A function of maps and sets was given neither.");
  const [key, value] = typesInCollection(type);
  return { key, value, bytes: [typeBytesOf(key), value === undefined ? NO_TYPE : typeBytesOf(value)] };
}

/** The value of the diagram's type `type` that comes in through `input`, in a place of memory: `store` puts it there, `address` leaves where. */
function placed(node: NodeEmission, input: number, type: DataType): { store: Instruction[]; address: Instruction } {
  const layout = inMemory(type);
  const address = node.temporal("i32");
  if (isByReference(layout)) return { store: [...node.entrada(input), set(address)], address: get(address) };
  const place = node.bufer(SCALAR_BYTES);
  return { store: [i32Const(place), ...node.entrada(input), ins(opcode(`${valueTypeOf(layout)}.store`))], address: i32Const(place) };
}

/** A place of the node's own for a value of the diagram's type `type` that the library writes, and what leaves that value. */
function placeFor(node: NodeEmission, type: DataType): { address: Instruction; load: Instruction[] } {
  const layout = inMemory(type);
  if (!isByReference(layout)) {
    const place = i32Const(node.bufer(SCALAR_BYTES));
    return { address: place, load: [place, ins(opcode(`${valueTypeOf(layout)}.load`))] };
  }
  const place = i32Const(esCluster(layout) ? node.bufer(clusterLayout(layout).tam) : node.celda());
  return { address: place, load: [place] };
}

/** Build Map and Build Set: each key put into an empty one in turn, so the first of those alike stays and the last value (measured). */
const build = (partsOfRow: number): NodeEmitter => (node) => {
  const { key, value, bytes: [keyType, valueType] } = typesOf(node.logicalTOut(0));
  const out = i32Const(node.celda());
  const code = [out, callRuntimeLibrary("collection_clear")];
  const inputs = node.cat.puertos(node.nodo).in.length;
  for (let input = 0; input < inputs; input += partsOfRow) {
    const newKey = placed(node, input, key);
    const newValue = value === undefined ? null : placed(node, input + 1, value);
    code.push(...newKey.store, ...(newValue?.store ?? []), out, keyType, newKey.address, valueType, newValue?.address ?? NO_TYPE, out, callRuntimeLibrary("collection_insert"), ins("drop"));
  }
  return [...code, out];
};

/** Insert Into Map (map, key, value) and Insert Into Set (set, element). */
const insert: NodeEmitter = (node) => {
  const { key, value, bytes: [keyType, valueType] } = typesOf(node.logicalTIn(0));
  const [out, said] = [i32Const(node.celda()), node.temporal("i32")];
  const newKey = placed(node, 1, key);
  const newValue = value === undefined ? null : placed(node, 2, value);
  const bit = (mask: number): Instruction[] => [get(said), i32Const(mask), ins("i32.and"), i32Const(0), ins("i32.ne")];
  return [
    ...newKey.store, ...(newValue?.store ?? []), ...node.entrada(0), keyType, newKey.address, valueType, newValue?.address ?? NO_TYPE, out,
    callRuntimeLibrary("collection_insert"), set(said), out, ...bit(WAS_THERE), ...(newValue ? bit(IS_UNCHANGED) : []),
  ];
};

/** Remove From Map (map, key) and Remove From Set (set, element), which say that the key was not there. */
const remove: NodeEmitter = (node) => {
  const { key, value, bytes: [keyType, valueType] } = typesOf(node.logicalTIn(0));
  const [out, isThere] = [i32Const(node.celda()), node.temporal("i32")];
  const oldKey = placed(node, 1, key);
  const removed = value === undefined ? null : placeFor(node, value);
  return [
    ...oldKey.store, ...node.entrada(0), keyType, oldKey.address, valueType, removed?.address ?? NO_TYPE, out,
    callRuntimeLibrary("collection_remove"), set(isThere), out, get(isThere), ins("i32.eqz"), ...(removed?.load ?? []),
  ];
};

/** Look In Map (map, key, default value): whether the key is not there, and its value. */
const lookInMap: NodeEmitter = (node) => {
  const { key, value, bytes: [keyType, valueType] } = typesOf(node.logicalTIn(0));
  const [wanted, otherwise, found] = [placed(node, 1, key), placed(node, 2, value!), placeFor(node, value!)];
  return [
    ...wanted.store, ...otherwise.store, ...node.entrada(0), keyType, wanted.address, valueType, otherwise.address, found.address,
    callRuntimeLibrary("collection_look"), ins("i32.eqz"), ...found.load,
  ];
};

/** Element of Set? (set, element). */
const elementOfSet: NodeEmitter = (node) => {
  const { key, bytes: [keyType] } = typesOf(node.logicalTIn(0));
  const wanted = placed(node, 1, key);
  return [...wanted.store, ...node.entrada(0), keyType, wanted.address, NO_TYPE, NO_TYPE, NO_TYPE, callRuntimeLibrary("collection_look")];
};

/** Read Map Max & Min Keys and Read Set Max & Min. */
const ends: NodeEmitter = (node) => {
  const { key, bytes: [keyType] } = typesOf(node.logicalTIn(0));
  const [most, least] = [placeFor(node, key), placeFor(node, key)];
  const read = (place: Instruction, isLast: number): Instruction[] => [...node.entrada(0), i32Const(isLast), keyType, place, callRuntimeLibrary("collection_end")];
  return [...read(most.address, 1), ...read(least.address, 0), ...most.load, ...least.load];
};

const size: NodeEmitter = (node) => [...node.entrada(0), callRuntimeLibrary("collection_size")];

/** Leaves the cell `cell` with the array of what the collection of type `type` that `read` leaves holds, in order: what a loop indexes. */
export function collectionAsArray(type: DataType, read: Instruction[], cell: number): Instruction[] {
  return [...read, ...typesOf(type).bytes, i32Const(cell), callRuntimeLibrary("collection_to_array"), i32Const(cell)];
}

export const COLLECTION_EMITTERS: Readonly<Record<string, NodeEmitter>> = Object.freeze({
  "build-map": build(2),
  "build-set": build(1),
  "insert-into-map": insert,
  "insert-into-set": insert,
  "remove-from-map": remove,
  "remove-from-set": remove,
  "look-in-map": lookInMap,
  "element-of-set": elementOfSet,
  "read-map-max-and-min-keys": ends,
  "read-set-max-and-min": ends,
  "collection-size": size,
  "empty-collection": (node) => [...size(node), ins("i32.eqz")],
  "map-constant": () => [i32Const(NULL_HANDLE)],
  "set-constant": () => [i32Const(NULL_HANDLE)],
});
