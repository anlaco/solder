// What a reference to an OVI reaches of its panel by name (DT-184): a function of each OVI that a reference can name, which puts a value into one of its
// controls or indicators, takes one, or gives them all their defaults. The values are where a local's are (subovi-panel.ts), so in a program that
// has an Invoke Node for them every panel object of every subOVI is kept there.
//
// It is one function for all the panel of an OVI, called by its place in the module's table with the address of a request in the thread's global
// `resumeValue`: nobody uses that but a clump as it goes on from a park, and this one never parks. Values go and come as flat bytes.

import { variantTypeBytes } from "../model/variant-type.ts";
import { inMemory } from "../model/types.ts";
import { defaultValueCode } from "./subovi-calls.ts";
import { flattenInto, isFlattenable } from "./flat-values.ts";
import { i32Const, ins } from "./instructions.ts";
import { copyValueTo } from "./memory-ops.ts";
import { valueOfFlat } from "./nodes/variants.ts";
import { THREAD_GLOBALS, callMemory } from "./runtime-functions.ts";
import { readShared, writeShared } from "./subovi-panel.ts";
import type { FunctionBody, NodeEmission } from "./compiler-shapes.ts";
import type { SharedStorage } from "./subovi-panel.ts";
import type { ConstantPlaces } from "./subovi-calls.ts";
import type { Instruction, ValueType } from "./wasm-encoder.ts";

/** What is asked of the function (native/solder-library/src/invoke_node.rs): its operation, which object of the table, and the cell of the flat bytes. */
export const REQUEST = { operation: 0, object: 4, flat: 8, typeCell: 12, clone: 16, isNew: 20, bytes: 24 } as const;
/** `begin` only makes sure that every value is there: the defaults, the first time. */
export const OPERATION = { reinitialize: 0, set: 1, get: 2, begin: 3 } as const;
/** The place each instance has for it: a lock, and whether its values are there yet. */
export const VALUES = { lock: 0, areThere: 4, bytes: 8 } as const;

/** An object that a reference can name. */
export interface NamedObject {
  name: string;
  typeBytes: Uint8Array;
}

/** Those of an OVI, in the order in which the table has them. */
const reachable = (objects: SharedStorage[]): SharedStorage[] => objects.filter(({ type }) => isFlattenable(type));
const labelOf = ({ object }: SharedStorage): string => object.label?.text ?? object.name ?? "";
export const namedObjects = (objects: SharedStorage[]): NamedObject[] => reachable(objects).map((storage) => ({ name: labelOf(storage), typeBytes: variantTypeBytes(storage.logicalType, labelOf(storage)) }));

/** The function, for the instance whose place for it is `values`. */
export function panelValuesFunction(all: SharedStorage[], values: number, places: ConstantPlaces): FunctionBody {
  const locales: ValueType[] = [];
  const node = { ...places, temporal: (type: ValueType) => locales.push(type) - 1 } as NodeEmission;
  const [request, own] = [node.temporal("i32"), node.celda()];
  const field = (offset: number): Instruction[] => [ins("local.get", request), ins("i32.load", offset)];
  const when = (operation: number, body: Instruction[]): Instruction[] => [...field(REQUEST.operation), i32Const(operation), ins("i32.eq"), ins("if"), ...body, ins("end")];
  const ofTheOneAsked = (body: (storage: SharedStorage) => Instruction[]): Instruction[] =>
    reachable(all).flatMap((storage, index) => [...field(REQUEST.object), i32Const(index), ins("i32.eq"), ins("if"), ...body(storage), ins("end")]);
  const areThere = [i32Const(values + VALUES.areThere)];
  const defaults = all.flatMap((storage) => writeShared(storage, defaultValueCode(node, storage.logicalType, storage.object.config?.value), node));
  const cuerpo = [
    ins("global.get", THREAD_GLOBALS.resumeValue), ins("local.set", request),
    i32Const(values + VALUES.lock), callMemory("lock"),
    ...areThere, ins("i32.load"), ins("i32.eqz"), ...field(REQUEST.operation), i32Const(OPERATION.reinitialize), ins("i32.eq"), ins("i32.or"),
    ins("if"), ...defaults, ...areThere, i32Const(1), ins("i32.store"), ins("end"),
    ...when(OPERATION.set, [...copyValueTo("string", field(REQUEST.flat), [i32Const(own)], node.temporal), ...ofTheOneAsked((storage) => writeShared(storage, valueOfFlat(storage.logicalType, own, node), node))]),
    ...when(OPERATION.get, [...ofTheOneAsked((storage) => flattenInto(inMemory(storage.logicalType), readShared(storage, node), own, node.temporal)), ...copyValueTo("string", [i32Const(own)], field(REQUEST.flat), node.temporal)]),
    i32Const(values + VALUES.lock), callMemory("unlock"),
  ];
  return { locales, cuerpo };
}
