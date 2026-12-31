// Programming ▸ Array: the functions that make a new array from another by moving its elements, Sort 1D Array among them. Numbers and Booleans go by the
// module's own functions, which move blocks of bytes (array-functions.ts); strings, variants and clusters one by one, by the runtime library (array-library.ts).

import { i32Const, ins } from "../instructions.ts";
import { arrayElement } from "../memory-ops.ts";
import { runtimeFunctionIndex } from "../runtime-functions.ts";
import { arrayTypeOf } from "../wasm-types.ts";
import { deleteByReference, hasElementsByReference, insertByReference, replaceSubsetByReference, rotateByReference, sortByReference, splitByReference } from "./array-library.ts";
import { asArray, callArrayFunction, loadKindOf } from "./arrays.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

type Emitter = (node: NodeEmission) => Instruction[];

/** `byValue` for elements that are their bytes, `byReference` for the others, by the type of the array at `input`. */
const byElement = (input: number, byValue: Emitter, byReference: Emitter): Emitter => (node) => (hasElementsByReference(node, input) ? byReference(node) : byValue(node));

const elementKind = (node: NodeEmission): Instruction[] => [i32Const(loadKindOf(arrayTypeOf(node.tOut(0)).array))];
const elementBytes = (node: NodeEmission): Instruction => i32Const(arrayElement(arrayTypeOf(node.tOut(0)).array).tam);
const orWhenUnwired = (node: NodeEmission, input: number, value: number): Instruction[] => (node.cableada(input) ? node.entrada(input) : [i32Const(value)]);
const isWired = (node: NodeEmission, input: number): Instruction => i32Const(node.cableada(input) ? 1 : 0);

function deleteFromArray(node: NodeEmission): Instruction[] {
  const [kept, deleted] = [node.celda(), node.celda()];
  return [
    i32Const(kept), i32Const(deleted), ...node.entrada(0), elementBytes(node), ...orWhenUnwired(node, 2, 0), ...orWhenUnwired(node, 1, 1), isWired(node, 2),
    ins("call", runtimeFunctionIndex("a_borrar")), i32Const(kept), i32Const(deleted),
  ];
}

function splitArray(node: NodeEmission): Instruction[] {
  const [first, second] = [node.celda(), node.celda()];
  return [i32Const(first), i32Const(second), ...node.entrada(0), elementBytes(node), ...node.entrada(1), ins("call", runtimeFunctionIndex("a_partir")), i32Const(first), i32Const(second)];
}

export const ARRAY_PIECES: Record<string, Emitter> = {
  "replace-array-subset": byElement(0, (node) => callArrayFunction(node, "a_reemplazar", "Replace Array Subset", [() => node.entrada(1), () => asArray(node, 2)]), replaceSubsetByReference),
  "insert-into-array": byElement(0, (node) => callArrayFunction(node, "a_insertar", "Insert Into Array", [() => orWhenUnwired(node, 1, 0), () => asArray(node, 2), () => [isWired(node, 1)]]), insertByReference),
  "delete-from-array": byElement(0, deleteFromArray, deleteByReference),
  "sort-1d-array": byElement(0, (node) => callArrayFunction(node, "a_ordenar", "Sort 1D Array", [() => elementKind(node)]), sortByReference),
  "rotate-1d-array": byElement(1, (node) => callArrayFunction(node, "a_rotar", "Rotate 1D Array", [() => orWhenUnwired(node, 0, 1)], 1), rotateByReference),
  "split-1d-array": byElement(0, splitArray, splitByReference),
};
