// The flat form of a value (flat-values.ts) checked against the bytes it may take, before anything is written from it:
// the panel's inbox takes bytes a viewer wrote (DT-127's amendment of 2026-12-09), and no bytes, however wrong, may make
// the module read past them, trap or reserve more than they hold. The check walks the type as the reading would and
// moves a cursor past the value; at the first length that does not fit, it clears a flag and reads nothing more.
//
// Every element of an array of strings, arrays or clusters takes at least one byte (LabVIEW has no empty cluster and no
// array of arrays), so an array that claims more elements than bytes left is refused before its elements are walked.

import { VARIANT, dimensionsOf, esArray, isCollection } from "../model/types.ts";
import { typeBytesOf } from "./constants.ts";
import { ins } from "./instructions.ts";
import { arrayElement, isByReference } from "./memory-ops.ts";
import { callRuntimeLibrary } from "./runtime-functions.ts";
import { clusterLayout, wasmTypeOf } from "./wasm-types.ts";
import type { ArrayType, DataType } from "../model/types.ts";
import type { Temporal } from "./compiler-shapes.ts";
import type { LaidOutField } from "./wasm-types.ts";
import type { Instruction, ValueType } from "./wasm-encoder.ts";

/** Where the check is: the locals of its address, of the end of the bytes and of its flag, and new locals. */
interface Cursor {
  at: number;
  end: number;
  ok: number;
  temporal: Temporal;
}

const SIZE_BYTES = 4;
const widthOf = (wasmType: ValueType | null): number => (wasmType === "f64" || wasmType === "i64" ? 8 : 4);
/** A count of elements above every count of bytes a block can hold: products are clamped to it, so they never wrap. */
const COUNT_CEILING = 2n ** 32n;
const get = (local: number) => ins("local.get", local);
const set = (local: number) => ins("local.set", local);

/**
 * Checks the flat value of type `type` that starts at the address in the local `at` and must end by the address in the
 * local `end`. The local `ok` is 1 on entry; the code leaves it 1 and `at` past the value, or 0 when a length does not
 * fit (then `at` is left where the check stopped).
 */
export function checkFlatValue(type: DataType, at: number, end: number, ok: number, temporal: Temporal): Instruction[] {
  const cursor: Cursor = { at, end, ok, temporal };
  if (!isByReference(type)) return take(cursor, [ins("i32.const", widthOf(wasmTypeOf(type)))]);
  return checkAt(type, cursor);
}

function checkAt(type: DataType, cursor: Cursor): Instruction[] {
  if (type === "string" || type === VARIANT) return checkString(cursor);
  if (isCollection(type)) return checkCollection(type, cursor);
  if (esArray(type)) return checkArray(type, cursor);
  return clusterLayout(type).campos.flatMap((field) => checkField(field, cursor));
}

/** A map or a set, which the runtime library walks: its keys have to be in order too, and none twice. */
function checkCollection(type: DataType, { at, end, ok, temporal }: Cursor): Instruction[] {
  const past = temporal("i32");
  return [
    get(ok), ins("if"), get(at), get(end), typeBytesOf(type), callRuntimeLibrary("collection_check"), ins("local.tee", past),
    ins("if"), get(past), set(at), ins("else"), ins("i32.const", 0), set(ok), ins("end"), ins("end"),
  ];
}

function checkField(field: LaidOutField, cursor: Cursor): Instruction[] {
  if (isByReference(field.tipo)) return checkAt(field.tipo, cursor);
  return take(cursor, [ins("i32.const", widthOf(wasmTypeOf(field.tipo)))]);
}

/** Moves past `bytes` (code with no side effect, read twice, an unsigned count) when they fit, else clears `ok`. */
function take({ at, end, ok }: Cursor, bytes: Instruction[]): Instruction[] {
  return [
    get(ok), ins("if"),
    get(end), get(at), ins("i32.sub"), ...bytes, ins("i32.lt_u"),
    ins("if"), ins("i32.const", 0), set(ok), ins("else"), get(at), ...bytes, ins("i32.add"), set(at), ins("end"),
    ins("end"),
  ];
}

/** Reads the I32 at `at` into the local `into` and moves past it, when the four bytes fit. */
function readSize(cursor: Cursor, into: number): Instruction[] {
  const { at, end, ok } = cursor;
  return [
    get(ok), ins("if"),
    get(end), get(at), ins("i32.sub"), ins("i32.const", SIZE_BYTES), ins("i32.lt_u"),
    ins("if"), ins("i32.const", 0), set(ok), ins("else"), get(at), ins("i32.load"), set(into), get(at), ins("i32.const", SIZE_BYTES), ins("i32.add"), set(at), ins("end"),
    ins("end"),
  ];
}

/** A string: its byte count, read as unsigned (a negative one never fits), and its bytes. */
function checkString(cursor: Cursor): Instruction[] {
  const count = cursor.temporal("i32");
  return [...readSize(cursor, count), ...take(cursor, [get(count)])];
}

/**
 * An array: the size of each dimension, none negative, then its elements. The count of elements is their product,
 * clamped to COUNT_CEILING so it never wraps; a row of fixed-size elements must fit as a whole, and an array of strings,
 * arrays or clusters may not claim more elements than bytes left before each is checked.
 */
function checkArray(type: ArrayType, cursor: Cursor): Instruction[] {
  const { at, end, ok, temporal } = cursor;
  const element = arrayElement(type.array);
  const [size, count] = [temporal("i32"), temporal("i64")];
  const code = [ins("i64.const", 1n), set(count)];
  for (let dimension = 0; dimension < dimensionsOf(type); dimension++) {
    code.push(...readSize(cursor, size));
    code.push(get(ok), ins("if"), get(size), ins("i32.const", 0), ins("i32.lt_s"), ins("if"), ins("i32.const", 0), set(ok), ins("end"), ins("end"));
    code.push(get(count), get(size), ins("i64.extend_i32_s"), ins("i64.mul"), ins("local.tee", count), ins("i64.const", COUNT_CEILING), get(count), ins("i64.const", COUNT_CEILING), ins("i64.lt_u"), ins("select"), set(count));
  }
  const bytesLeft = [get(end), get(at), ins("i32.sub"), ins("i64.extend_i32_u")];
  const elementBytes = element.ref ? [] : [ins("i64.const", BigInt(element.tam)), ins("i64.mul")];
  code.push(get(ok), ins("if"), get(count), ...elementBytes, ...bytesLeft, ins("i64.gt_u"), ins("if"), ins("i32.const", 0), set(ok), ins("end"), ins("end"));
  if (!element.ref) {
    const rowBytes = temporal("i32");
    return [...code, get(ok), ins("if"), get(count), ins("i32.wrap_i64"), ins("i32.const", element.tam), ins("i32.mul"), set(rowBytes), ins("end"), ...take(cursor, [get(rowBytes)])];
  }
  return [...code, ...eachElementWhileOk(cursor, count, checkAt(type.array, cursor))];
}

/** Runs `body` `count` times (an I64 that fits in an I32 by now), stopping as soon as `ok` is cleared. */
function eachElementWhileOk({ ok, temporal }: Cursor, count: number, body: Instruction[]): Instruction[] {
  const index = temporal("i64");
  return [
    ins("i64.const", 0n), set(index), ins("block"), ins("loop"),
    get(index), get(count), ins("i64.ge_u"), ins("br_if", 1), get(ok), ins("i32.eqz"), ins("br_if", 1),
    ...body,
    get(index), ins("i64.const", 1n), ins("i64.add"), set(index), ins("br", 0), ins("end"), ins("end"),
  ];
}
