// Programming ▸ String: Concatenate Strings, the functions the host runs in JavaScript over the same memory (DT-042 b),
// the conversions between numbers and strings, and the character tests.
//
// Each emitter takes the node's emitting context (`node`, compile-ovi's `e`) and returns its instructions.

import { esEntero } from "../../model/types.ts";
import { i32Const, ins, localGet } from "../instructions.ts";
import { callByName, callMemory, callRuntimeLibrary } from "../runtime-functions.ts";
import { bitWidth, coercion, isSigned } from "../wasm-types.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** A string block is `[length I32][bytes]` (linear-memory.ts). */
const STRING_LENGTH_BYTES = 4;
/** The width a non-integer number is formatted with by the host's number-to-string functions. */
const FLOAT_BITS = 64;

/** Concatenate Strings: all its inputs, one after the other, in the node's cell. */
export function concatenateStrings(node: NodeEmission): Instruction[] {
  const inputCount = node.cat.puertos(node.nodo).in.length;
  const handles = Array.from({ length: inputCount }, () => node.temporal("i32"));
  const lengths = Array.from({ length: inputCount }, () => node.temporal("i32"));
  const [block, cell] = [node.temporal("i32"), node.celda()];
  const sumOfLengths = (count: number) => lengths.slice(0, count).flatMap((length) => [localGet(length), ins("i32.add")]);
  const code: Instruction[] = [];
  handles.forEach((handle, index) => code.push(...node.entrada(index), ins("local.set", handle), localGet(handle), callMemory("longitud"), ins("local.set", lengths[index])));
  code.push(i32Const(cell), i32Const(STRING_LENGTH_BYTES), ...sumOfLengths(inputCount), callMemory("redimensionar"), ins("local.tee", block));
  code.push(i32Const(0), ...sumOfLengths(inputCount), ins("i32.store"));
  // Each input's bytes go after the length and the bytes of the inputs before it.
  handles.forEach((handle, index) => {
    code.push(localGet(block), i32Const(STRING_LENGTH_BYTES), ins("i32.add"), ...sumOfLengths(index));
    code.push(localGet(handle), callMemory("datos"), localGet(lengths[index]), ins("memory.copy"));
  });
  code.push(i32Const(cell));
  return code;
}

/** A string function of the host: it leaves its result in the node's cell, and the cell's handle on the stack. */
export function callStringFunction(node: NodeEmission, importName: string, inputs: number[]): Instruction[] {
  const cell = node.celda();
  return [i32Const(cell), ...inputs.flatMap((input) => node.entrada(input)), callByName(importName), i32Const(cell)];
}

/** The Boolean inputs `inputs` joined as the bits of an I32, the first the lowest. */
export const flagsOf = (node: NodeEmission, inputs: number[]): Instruction[] =>
  inputs.flatMap((input, bit) => [...node.entrada(input), i32Const(bit), ins("i32.shl"), ...(bit > 0 ? [ins("i32.or")] : [])]);

/**
 * Search and Replace String: the library leaves the result in one cell and offset past replacement in another, and gives
 * the number of replacements (DT-120); ignore case? is bit 0 of its flags and replace all? bit 1. error out is error
 * in: a warning goes on.
 */
export function searchAndReplace(node: NodeEmission): Instruction[] {
  const [cell, offsetPastCell, count] = [node.celda(), node.celda(), node.temporal("i32")];
  const flags = [...node.entrada(1), ...node.entrada(2), i32Const(1), ins("i32.shl"), ins("i32.or")];
  return [
    i32Const(cell), i32Const(offsetPastCell), ...node.entrada(3), ...node.entrada(4), ...node.entrada(5), ...node.entrada(6), ...flags,
    callRuntimeLibrary("buscar"), ins("local.set", count),
    i32Const(cell), localGet(count), i32Const(offsetPastCell), ins("i32.load"),
    ...node.entrada(7),
  ];
}

/** Number To Decimal/Hexadecimal/Octal String: the number (as f64), the width and the bits of its type. */
export function numberToString(node: NodeEmission, functionName: string): Instruction[] {
  const cell = node.celda();
  const type = node.tIn(0);
  return [i32Const(cell), ...node.entrada(0), ...coercion(type, "number"), ...node.entrada(1), i32Const(esEntero(type) ? bitWidth(type) : FLOAT_BITS), callRuntimeLibrary(functionName), i32Const(cell)];
}

/** Number To Fractional/Exponential/Engineering String: the number, the width, the precision and Use System Decimal Point. */
export function numberToFloatString(node: NodeEmission, functionName: string): Instruction[] {
  const cell = node.celda();
  return [i32Const(cell), ...node.entrada(1), ...coercion(node.tIn(1), "number"), ...node.entrada(2), ...node.entrada(3), ...node.entrada(0), callRuntimeLibrary(functionName), i32Const(cell)];
}

/**
 * Decimal/Hexadecimal/Octal/Fract-Exp String To Number: `first` is the position of string among the inputs (default
 * is the last). When there is no number, the output is default and offset past number is offset.
 */
export function stringToNumber(node: NodeEmission, functionName: string, first: number): Instruction[] {
  if (esEntero(node.tOut(1)) && READER_RADIX[functionName] !== undefined) return integerFromString(node, functionName, first);
  // The library leaves offset past number in a cell of its own (DT-120).
  const [number, offsetPastCell] = [node.temporal("f64"), node.celda()];
  const type = node.tOut(1);
  return [
    i32Const(offsetPastCell), ...node.entrada(first), ...node.entrada(first + 1), callRuntimeLibrary(functionName), ins("local.set", number),
    i32Const(offsetPastCell), ins("i32.load"),
    ...node.entrada(first + 2), ...coercion(node.tIn(first + 2), type),
    localGet(number), ...coercion("number", type),
    // A NaN means no number was read: then default.
    localGet(number), localGet(number), ins("f64.ne"), ins("select"),
  ];
}

/** The radix each integer reader reads in (Decimal, Hexadecimal and Octal String To Number). */
const READER_RADIX: Record<string, number> = { read_decimal: 10, read_hexadecimal: 16, read_octal: 8 };

/**
 * Decimal/Hexadecimal/Octal String To Number into an integer: read exactly, as the output's type (measured,
 * labview-captures/reports/2026-12-04-read-integers.md), never through a double, which loses digits past 2^53. The
 * library gives the value's bits as an I64 and leaves offset past number and whether there was a number in cells.
 */
function integerFromString(node: NodeEmission, functionName: string, first: number): Instruction[] {
  const type = node.tOut(1);
  const [value, offsetPastCell, foundCell] = [node.temporal("i64"), node.celda(), node.celda()];
  return [
    i32Const(offsetPastCell), i32Const(foundCell), ...node.entrada(first), ...node.entrada(first + 1),
    i32Const(READER_RADIX[functionName]), i32Const(bitWidth(type)), i32Const(isSigned(type) ? 1 : 0),
    callRuntimeLibrary("read_integer"), ins("local.set", value),
    i32Const(offsetPastCell), ins("i32.load"),
    localGet(value), ...coercion("i64", type),
    ...node.entrada(first + 2), ...coercion(node.tIn(first + 2), type),
    i32Const(foundCell), ins("i32.load"), ins("select"),
  ];
}

/** The character tests: on the first byte of a string (-1 when it is empty) or on a number's code. */
export function characterTest(node: NodeEmission, test: (character: number) => Instruction[]): Instruction[] {
  const character = node.temporal("i32");
  const load =
    node.tIn(0) === "string"
      ? [...node.entrada(0), ins("local.tee", character), callMemory("datos"), ins("i32.load8_u"), i32Const(-1), localGet(character), callMemory("longitud"), ins("select")]
      : [...node.entrada(0), ...coercion(node.tIn(0), "i32")];
  return [...load, ins("local.set", character), ...test(character)];
}
