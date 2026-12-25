// The functions of Programming ▸ Array that the runtime library computes (DT-154, native/solder-library/src/array_exports.rs), for elements of any type:
// the bytes of the element's type tell it how one is copied and compared. A function whose elements are numbers or Booleans and that only moves them stays in
// the module's own (array-functions.ts), which moves blocks.

import { dimensionsOf } from "../../model/types.ts";
import { variantTypeBytes } from "../../model/variant-type.ts";
import { i32Const, ins } from "../instructions.ts";
import { arrayElement, storeElement } from "../memory-ops.ts";
import { callRuntimeLibrary, callScheduler } from "../runtime-functions.ts";
import { arrayTypeOf, clusterLayout, coercion, valueTypeOf } from "../wasm-types.ts";
import { asArray } from "./arrays.ts";
import type { ClusterType, DataType } from "../../model/types.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

const WORD_BYTES = 4;

/** The string with the bytes of the type of the elements of the array at input `input`. */
const elementType = (node: NodeEmission, input: number): Instruction => i32Const(node.cadena(variantTypeBytes(arrayTypeOf(node.tIn(input)).array)));

/** Leaves the address of an element of `type` with what comes in through input `input`, as it is in an array. */
function elementAddress(node: NodeEmission, input: number, type: DataType): Instruction[] {
  const element = arrayElement(type);
  if (element.ref) return node.entrada(input);
  const [place, value] = [node.bufer(element.tam), node.temporal(valueTypeOf(type))];
  return [...node.entrada(input), ...coercion(node.tIn(input), type), ins("local.set", value), ...storeElement(type, [i32Const(place)], [ins("local.get", value)], node.temporal), i32Const(place)];
}

/** One array in, one array out: `name(out cell, array, …between, element type)`. */
const arrayOut = (node: NodeEmission, name: string, arrayInput: number, between: Instruction[] = []): Instruction[] => {
  const cell = node.celda();
  return [i32Const(cell), ...node.entrada(arrayInput), ...between, elementType(node, arrayInput), callRuntimeLibrary(name), i32Const(cell)];
};

const dimensions = (node: NodeEmission): Instruction => i32Const(dimensionsOf(node.tIn(0)));

function reshape(node: NodeEmission): Instruction[] {
  const count = node.cat.puertos(node.nodo).in.length - 1;
  const sizes = node.bufer(count * WORD_BYTES);
  const stored = Array.from({ length: count }, (_, size) => [i32Const(sizes), ...node.entrada(size + 1), ins("i32.store", size * WORD_BYTES)]);
  return [...stored.flat(), ...arrayOut(node, "array_reshape", 0, [dimensions(node), i32Const(sizes), i32Const(count)])];
}

function sort2d(node: NodeEmission): Instruction[] {
  const [cell, outOfRange] = [node.celda(), node.temporal("i32")];
  return [
    i32Const(cell), ...node.entrada(0), ...node.entrada(1), ...node.entrada(2), elementType(node, 0), callRuntimeLibrary("array_sort_2d"), ins("local.set", outOfRange),
    i32Const(cell), ins("local.get", outOfRange),
  ];
}

const shuffle = (node: NodeEmission): Instruction[] => arrayOut(node, "array_shuffle", 0, [dimensions(node), callScheduler("random_number"), callScheduler("random_number")]);

const interpolate = (node: NodeEmission): Instruction[] => [...node.entrada(0), ...node.entrada(1), elementType(node, 0), callRuntimeLibrary("array_interpolate")];
const threshold = (node: NodeEmission): Instruction[] => [...node.entrada(0), ...node.entrada(1), ...node.entrada(2), elementType(node, 0), callRuntimeLibrary("array_threshold")];

/** Stores in a place of the node the addresses that `addresses` leave, and gives the place. */
function addressList(node: NodeEmission, addresses: Instruction[][]): { place: number; store: Instruction[] } {
  const place = node.bufer(addresses.length * WORD_BYTES);
  return { place, store: addresses.flatMap((address, index) => [i32Const(place), ...address, ins("i32.store", index * WORD_BYTES)]) };
}

function interleave(node: NodeEmission): Instruction[] {
  const cell = node.celda();
  const count = node.cat.puertos(node.nodo).in.length;
  const arrays = addressList(node, Array.from({ length: count }, (_, input) => node.entrada(input)));
  return [...arrays.store, i32Const(cell), i32Const(arrays.place), i32Const(count), elementType(node, 0), callRuntimeLibrary("array_interleave"), i32Const(cell)];
}

function decimate(node: NodeEmission): Instruction[] {
  const cells = node.cat.puertos(node.nodo).out.map(() => node.celda());
  const outputs = addressList(node, cells.map((cell) => [i32Const(cell)]));
  return [...outputs.store, i32Const(outputs.place), i32Const(cells.length), ...node.entrada(0), elementType(node, 0), callRuntimeLibrary("array_decimate"), ...cells.map(i32Const)];
}

function arrayToCluster(node: NodeEmission): Instruction[] {
  const type = node.tOut(0) as ClusterType;
  const place = node.bufer(clusterLayout(type).tam);
  return [i32Const(place), ...node.entrada(0), i32Const(type.cluster.length), elementType(node, 0), callRuntimeLibrary("array_to_cluster"), i32Const(place)];
}

function clusterToArray(node: NodeEmission): Instruction[] {
  const cell = node.celda();
  const { cluster } = node.tIn(0) as ClusterType;
  const type = i32Const(node.cadena(variantTypeBytes(cluster[0].type)));
  return [i32Const(cell), ...node.entrada(0), i32Const(cluster.length), type, callRuntimeLibrary("cluster_to_array"), i32Const(cell)];
}

/** Search Unsorted 1D Array, and Search 1D Array of what has no comparison of its own. */
export function searchArray(node: NodeEmission): Instruction[] {
  return [...node.entrada(0), ...elementAddress(node, 1, arrayTypeOf(node.tIn(0)).array), ...node.entrada(2), elementType(node, 0), callRuntimeLibrary("array_search")];
}

function searchSorted(node: NodeEmission): Instruction[] {
  const [found, index] = [node.bufer(WORD_BYTES), node.temporal("i32")];
  return [
    ...elementAddress(node, 1, arrayTypeOf(node.tIn(0)).array), ins("local.set", index),
    i32Const(found), ...node.entrada(0), ins("local.get", index), elementType(node, 0), callRuntimeLibrary("array_search_sorted"), ins("local.set", index),
    i32Const(found), ins("i32.load"), ins("local.get", index),
  ];
}

const insertSorted = (node: NodeEmission): Instruction[] => arrayOut(node, "array_insert_sorted", 0, elementAddress(node, 1, arrayTypeOf(node.tIn(0)).array));

export const ARRAY_LIBRARY_NODES: Record<string, (node: NodeEmission) => Instruction[]> = {
  "reshape-array": reshape,
  "transpose-2d-array": (node) => arrayOut(node, "array_transpose", 0),
  "sort-2d-array": sort2d,
  "shuffle-1d-array": shuffle,
  "shuffle-2d-array": shuffle,
  "interpolate-1d-array": interpolate,
  "threshold-1d-array": threshold,
  "interleave-1d-arrays": interleave,
  "decimate-1d-array": decimate,
  "array-to-cluster": arrayToCluster,
  "cluster-to-array": clusterToArray,
  "remove-duplicates-from-1d-array": (node) => arrayOut(node, "array_remove_duplicates", 0, [dimensions(node)]),
  "search-unsorted-1d-array": searchArray,
  "search-sorted-1d-array": searchSorted,
  "insert-into-sorted-array": insertSorted,
};

// ——— The functions that move elements, for elements with blocks of their own: strings, variants, clusters ———

/** Whether the elements of the array at `input` have to be copied one by one. */
export const hasElementsByReference = (node: NodeEmission, input: number): boolean => !!arrayElement(arrayTypeOf(node.tIn(input)).array).ref;

const ofWired = (node: NodeEmission, input: number, unwired: number): Instruction[] => (node.cableada(input) ? node.entrada(input) : [i32Const(unwired)]);
const isWired = (node: NodeEmission, input: number): Instruction => i32Const(node.cableada(input) ? 1 : 0);
/** The array to put in, which an only element wired in makes: made first, since it takes the stack. */
function inserted(node: NodeEmission): { make: Instruction[]; get: Instruction } {
  const handle = node.temporal("i32");
  return { make: [...asArray(node, 2), ins("local.set", handle)], get: ins("local.get", handle) };
}

export function replaceSubsetByReference(node: NodeEmission): Instruction[] {
  const subset = inserted(node);
  return [...subset.make, ...arrayOut(node, "array_replace", 0, [...node.entrada(1), subset.get])];
}

export function insertByReference(node: NodeEmission): Instruction[] {
  const added = inserted(node);
  return [...added.make, ...arrayOut(node, "array_insert", 0, [...ofWired(node, 1, 0), added.get, isWired(node, 1)])];
}

export const sortByReference = (node: NodeEmission): Instruction[] => arrayOut(node, "array_sort", 0);
export const rotateByReference = (node: NodeEmission): Instruction[] => arrayOut(node, "array_rotate", 1, ofWired(node, 0, 1));

export function deleteByReference(node: NodeEmission): Instruction[] {
  const [kept, deleted] = [node.celda(), node.celda()];
  return [
    i32Const(kept), i32Const(deleted), ...node.entrada(0), ...ofWired(node, 2, 0), ...ofWired(node, 1, 1), isWired(node, 2), elementType(node, 0), callRuntimeLibrary("array_delete"),
    i32Const(kept), i32Const(deleted),
  ];
}

export function splitByReference(node: NodeEmission): Instruction[] {
  const [first, second] = [node.celda(), node.celda()];
  return [i32Const(first), i32Const(second), ...node.entrada(0), ...node.entrada(1), elementType(node, 0), callRuntimeLibrary("array_split"), i32Const(first), i32Const(second)];
}
