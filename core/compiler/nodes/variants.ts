// A variant (DT-147): a value with its type and its attributes, in memory a cell with the address of a body that is counted and
// shared. To Variant and the coercion dot flatten the value (flat-values.ts) next to the bytes of its type
// (core/model/variant-type.ts); the functions are the runtime library's (native/solder-library/src/variant_exports.rs), which knows every type while the program runs.

import { ERROR, VARIANT, esCluster, inMemory } from "../../model/types.ts";
import { variantTypeBytes } from "../../model/variant-type.ts";
import { flattenInto, isFlattenable, unflattenFrom } from "../flat-values.ts";
import { i32Const, ins } from "../instructions.ts";
import { NULL_HANDLE, isByReference } from "../memory-ops.ts";
import { callRuntimeLibrary } from "../runtime-functions.ts";
import { clusterLayout } from "../wasm-types.ts";
import type { DataType } from "../../model/types.ts";
import type { NodeEmission, NodeEmitter } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** What making a variant needs of the function it is made in. */
type Places = Pick<NodeEmission, "celda" | "cadena" | "temporal">;

/** The variant of the value of the diagram's type `type`, with the label `label`, that `value` leaves on the stack: leaves its cell. */
export function variantOf(type: DataType, label: string, value: Instruction[], { celda, cadena, temporal }: Places): Instruction[] {
  if (!isFlattenable(inMemory(type))) throw new Error("A variant of a value of this type is not compiled yet.");
  const [data, variant] = [celda(), celda()];
  return [...flattenInto(inMemory(type), value, data, temporal), i32Const(cadena(variantTypeBytes(type, label))), i32Const(data), i32Const(variant), callRuntimeLibrary("variant_make"), i32Const(variant)];
}

/** The coercion dot of a value of type `from` and label `label` that `read` leaves, wired into a terminal of type `to`; null when it is not a variant's. */
export function variantCoercion(from: DataType | undefined, label: string, to: DataType | undefined, read: Instruction[], places: Places): Instruction[] | null {
  return to === VARIANT && from !== undefined && from !== VARIANT ? variantOf(from, label, read, places) : null;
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
  if (type === VARIANT) return [...node.entrada(0), i32Const(flat), ...node.entrada(2), i32Const(errorOut), i32Const(node.chainIndex), callRuntimeLibrary("variant_to_variant"), i32Const(flat), i32Const(errorOut)];
  return [
    ...node.entrada(0), i32Const(node.cadena(variantTypeBytes(type))), i32Const(flat), ...node.entrada(2), i32Const(errorOut), i32Const(node.chainIndex),
    callRuntimeLibrary("variant_to_data"), ...valueOfFlat(type, flat, node), i32Const(errorOut),
  ];
}

/** The places of a function that gives a variant, a Boolean and an error. */
const variantBooleanError = (node: NodeEmission) => ({ out: node.celda(), said: node.temporal("i32"), errorOut: node.bufer(clusterLayout(ERROR).tam) });

/** Set Variant Attribute: inputs Variant, name, value, error in. */
function setAttribute(node: NodeEmission): Instruction[] {
  const { out, said, errorOut } = variantBooleanError(node);
  const type = node.logicalTIn(2);
  const value = type === VARIANT ? node.entrada(2) : variantOf(type, node.labelOf(2), node.entrada(2), node);
  return [
    ...node.entrada(0), ...node.entrada(1), ...value, i32Const(out), ...node.entrada(3), i32Const(errorOut), i32Const(node.chainIndex),
    callRuntimeLibrary("variant_set_attribute"), ins("local.set", said), i32Const(out), ins("local.get", said), i32Const(errorOut),
  ];
}

/** Delete Variant Attribute: inputs Variant, name, error in. */
function deleteAttribute(node: NodeEmission): Instruction[] {
  const { out, said, errorOut } = variantBooleanError(node);
  return [
    ...node.entrada(0), ...node.entrada(1), i32Const(out), ...node.entrada(2), i32Const(errorOut),
    callRuntimeLibrary("variant_delete_attribute"), ins("local.set", said), i32Const(out), ins("local.get", said), i32Const(errorOut),
  ];
}

/** Get Variant Attribute: inputs Variant, name, default value, error in. */
function getAttribute(node: NodeEmission): Instruction[] {
  const variant = node.temporal("i32");
  const errorOut = node.bufer(clusterLayout(ERROR).tam);
  const asked = node.cableada(1) ? oneAttribute(node, variant, errorOut) : everyAttribute(node, variant, errorOut);
  return [...node.entrada(0), ins("local.set", variant), ...asked, i32Const(errorOut)];
}

/** Leaves the variant of the local `variant`, whether it has the attribute and its value, or the default's. */
function oneAttribute(node: NodeEmission, variant: number, errorOut: number): Instruction[] {
  const type = node.logicalTOut(2);
  const found = node.temporal("i32");
  if (type === VARIANT) {
    const out = node.celda();
    return [
      ins("local.get", variant), ...node.entrada(1), ...node.entrada(2), i32Const(out), ...node.entrada(3), i32Const(errorOut),
      callRuntimeLibrary("variant_get_variant_attribute"), ins("local.set", found), ins("local.get", variant), ins("local.get", found), i32Const(out),
    ];
  }
  const [fallback, flat] = [node.celda(), node.celda()];
  return [
    ...flattenInto(inMemory(type), node.entrada(2), fallback, node.temporal),
    ins("local.get", variant), ...node.entrada(1), i32Const(node.cadena(variantTypeBytes(type))), i32Const(fallback), i32Const(flat), ...node.entrada(3), i32Const(errorOut), i32Const(node.chainIndex),
    callRuntimeLibrary("variant_get_attribute"), ins("local.set", found),
    ins("local.get", variant), ins("local.get", found), ...valueOfFlat(type, flat, node),
  ];
}

/** Leaves the variant of the local `variant`, the names of its attributes and their values. */
function everyAttribute(node: NodeEmission, variant: number, errorOut: number): Instruction[] {
  const [names, values] = [node.celda(), node.celda()];
  return [
    ins("local.get", variant), i32Const(names), i32Const(values), ...node.entrada(3), i32Const(errorOut), callRuntimeLibrary("variant_attributes"),
    ins("local.get", variant), i32Const(names), i32Const(values),
  ];
}

export const VARIANT_EMITTERS: Readonly<Record<string, NodeEmitter>> = Object.freeze({
  "to-variant": (node) => variantOf(node.logicalTIn(0), node.labelOf(0), node.entrada(0), node),
  "variant-to-data": variantToData,
  "set-variant-attribute": setAttribute,
  "get-variant-attribute": getAttribute,
  "delete-variant-attribute": deleteAttribute,
  "variant-constant": () => [i32Const(NULL_HANDLE)],
});
