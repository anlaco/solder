// A variant (DT-147): a value with its type and its attributes, one string block in memory. To Variant and the coercion
// dot flatten the value (flat-values.ts) next to the bytes of its type (core/model/variant-type.ts); the functions are the
// runtime library's (native/solder-library/src/variant_exports.rs), which knows every type while the program runs.

import { ERROR, VARIANT, esCluster, inMemory } from "../../model/types.ts";
import { variantTypeBytes } from "../../model/variant-type.ts";
import { flattenInto, isFlattenable, unflattenFrom } from "../flat-values.ts";
import { i32Const } from "../instructions.ts";
import { isByReference } from "../memory-ops.ts";
import { callRuntimeLibrary } from "../runtime-functions.ts";
import { clusterLayout } from "../wasm-types.ts";
import type { DataType } from "../../model/types.ts";
import type { NodeEmission, NodeEmitter } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** What making a variant needs of the function it is made in. */
type Places = Pick<NodeEmission, "celda" | "cadena" | "temporal">;

/** The variant of the value of the diagram's type `type` that `value` leaves on the stack: leaves its cell. */
export function variantOf(type: DataType, value: Instruction[], { celda, cadena, temporal }: Places): Instruction[] {
  if (!isFlattenable(inMemory(type))) throw new Error("A variant of a value of this type is not compiled yet.");
  const [data, variant] = [celda(), celda()];
  return [...flattenInto(inMemory(type), value, data, temporal), i32Const(cadena(variantTypeBytes(type))), i32Const(data), i32Const(variant), callRuntimeLibrary("variant_make"), i32Const(variant)];
}

/** The coercion dot of a value of type `from` that `read` leaves, wired into a terminal of type `to`; null when it is not a variant's. */
export function variantCoercion(from: DataType | undefined, to: DataType | undefined, read: Instruction[], places: Places): Instruction[] | null {
  return to === VARIANT && from !== undefined && from !== VARIANT ? variantOf(from, read, places) : null;
}

/** Leaves the value of the diagram's type `type` whose flat form is in the cell `flat`. */
export function valueOfFlat(type: DataType, flat: number, node: NodeEmission): Instruction[] {
  const layout = inMemory(type);
  const place = !isByReference(layout) ? null : esCluster(layout) ? node.bufer(clusterLayout(layout).tam) : node.celda();
  return unflattenFrom(layout, flat, place, node.temporal);
}

/** Variant To Data: inputs Variant, type, error in. */
function variantToData(node: NodeEmission): Instruction[] {
  const type = node.logicalTOut(0);
  const [flat, errorOut] = [node.celda(), node.bufer(clusterLayout(ERROR).tam)];
  return [
    ...node.entrada(0), i32Const(node.cadena(variantTypeBytes(type))), i32Const(flat), ...node.entrada(2), i32Const(errorOut), i32Const(node.chainIndex),
    callRuntimeLibrary("variant_to_data"), ...valueOfFlat(type, flat, node), i32Const(errorOut),
  ];
}

export const VARIANT_EMITTERS: Readonly<Record<string, NodeEmitter>> = Object.freeze({
  "to-variant": (node) => variantOf(node.logicalTIn(0), node.entrada(0), node),
  "variant-to-data": variantToData,
  "variant-constant": (node) => [i32Const(node.cadena(new Uint8Array()))],
});
