// Programming ▸ String ▸ Flatten/Unflatten String (DT-157): the value goes to the runtime library in the flat form of a variant (flat-values.ts), with the bytes of its type,
// and comes back the same way (native/solder-library/src/flatten_exports.rs).

import { ERROR, inMemory } from "../../model/types.ts";
import { variantTypeBytes } from "../../model/variant-type.ts";
import { flattenInto } from "../flat-values.ts";
import { i32Const } from "../instructions.ts";
import { callRuntimeLibrary } from "../runtime-functions.ts";
import { clusterLayout } from "../wasm-types.ts";
import { valueOfFlat } from "./variants.ts";
import { flagsOf } from "./strings.ts";
import type { DataType } from "../../model/types.ts";
import type { NodeEmission, NodeEmitter } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** The flat form of what comes in through `input`: the cell it is in and the code that puts it there. */
export function copyFlattened(node: NodeEmission, input: number, type: DataType = node.logicalTIn(input)): { cell: number; code: Instruction[] } {
  const cell = node.celda();
  return { cell, code: flattenInto(inMemory(type), node.entrada(input), cell, node.temporal) };
}

const typeBytes = (node: NodeEmission, type: DataType, label = ""): Instruction => i32Const(node.cadena(variantTypeBytes(type, label)));

/** error in, the place of error out and the OVI: what a function that can fail ends with. */
function errorsOf(node: NodeEmission, errorIn: number): { place: Instruction; terminals: Instruction[] } {
  const place = i32Const(node.bufer(clusterLayout(ERROR).tam));
  return { place, terminals: [...node.entrada(errorIn), place, i32Const(node.chainIndex)] };
}

/** Flatten To String: inputs anything, prepend size?, byte order, error in. */
function flattenToString(node: NodeEmission): Instruction[] {
  const { cell, code } = copyFlattened(node, 0);
  const [data, typeString] = [i32Const(node.celda()), i32Const(node.celda())];
  const errors = errorsOf(node, 3);
  const type = typeBytes(node, node.logicalTIn(0), node.labelOf(0));
  return [...code, data, type, i32Const(cell), ...node.entrada(1), ...node.entrada(2), ...errors.terminals, callRuntimeLibrary("flatten_to_string"), typeString, type, callRuntimeLibrary("type_string"), data, typeString, errors.place];
}

/** Unflatten From String: inputs binary string, includes size?, byte order, error in, type. */
function unflattenFromString(node: NodeEmission): Instruction[] {
  const type = node.logicalTOut(1);
  const [flat, rest] = [node.celda(), i32Const(node.celda())];
  const errors = errorsOf(node, 3);
  return [i32Const(flat), rest, typeBytes(node, type), ...node.entrada(0), ...node.entrada(1), ...node.entrada(2), ...errors.terminals, callRuntimeLibrary("unflatten_from_string"), rest, ...valueOfFlat(type, flat, node), errors.place];
}

function variantToFlattened(node: NodeEmission): Instruction[] {
  const outputs = [i32Const(node.celda()), i32Const(node.celda())];
  return [...outputs, ...node.entrada(0), callRuntimeLibrary("variant_to_flattened"), ...outputs];
}

/** Flattened String To Variant: inputs type string, data string, error in. */
function flattenedToVariant(node: NodeEmission): Instruction[] {
  const variant = i32Const(node.celda());
  const errors = errorsOf(node, 2);
  return [variant, ...node.entrada(0), ...node.entrada(1), ...errors.terminals, callRuntimeLibrary("flattened_to_variant"), variant, errors.place];
}

/** Flatten To JSON: inputs anything, error in, enable LabVIEW extensions?. */
function flattenToJson(node: NodeEmission): Instruction[] {
  const { cell, code } = copyFlattened(node, 0);
  const text = i32Const(node.celda());
  const errors = errorsOf(node, 1);
  return [...code, text, typeBytes(node, node.logicalTIn(0)), i32Const(cell), ...node.entrada(2), ...errors.terminals, callRuntimeLibrary("flatten_to_json"), text, errors.place];
}

/** Unflatten From JSON: inputs JSON string, type and defaults, error in, path, default null elements?, enable LabVIEW extensions?, strict validation?. */
function unflattenFromJson(node: NodeEmission): Instruction[] {
  const type = node.logicalTOut(0);
  const { cell, code } = copyFlattened(node, 1);
  const flat = node.celda();
  const errors = errorsOf(node, 2);
  const path = node.cableada(3) ? node.entrada(3) : [i32Const(node.celda())];
  return [
    ...code, i32Const(flat), typeBytes(node, type), i32Const(cell), ...node.entrada(0), ...path, ...flagsOf(node, [4, 5, 6]), ...errors.terminals, callRuntimeLibrary("unflatten_from_json"),
    ...valueOfFlat(type, flat, node), errors.place,
  ];
}

function flattenToXml(node: NodeEmission): Instruction[] {
  const { cell, code } = copyFlattened(node, 0);
  const text = i32Const(node.celda());
  return [...code, text, typeBytes(node, node.logicalTIn(0), node.labelOf(0)), i32Const(cell), callRuntimeLibrary("flatten_to_xml"), text];
}

/** Unflatten From XML: inputs xml string, type, error in. */
function unflattenFromXml(node: NodeEmission): Instruction[] {
  const type = node.logicalTOut(0);
  const flat = node.celda();
  const errors = errorsOf(node, 2);
  return [i32Const(flat), typeBytes(node, type), ...node.entrada(0), ...errors.terminals, callRuntimeLibrary("unflatten_from_xml"), ...valueOfFlat(type, flat, node), errors.place];
}

export const FLATTEN_EMITTERS: Readonly<Record<string, NodeEmitter>> = Object.freeze({
  "flatten-to-string": flattenToString,
  "unflatten-from-string": unflattenFromString,
  "variant-to-flattened-string": variantToFlattened,
  "flattened-string-to-variant": flattenedToVariant,
  "flatten-to-json": flattenToJson,
  "unflatten-from-json": unflattenFromJson,
  "flatten-to-xml": flattenToXml,
  "unflatten-from-xml": unflattenFromXml,
});
