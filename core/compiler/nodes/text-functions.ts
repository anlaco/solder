// Programming ▸ String and Comparison: the functions of DT-156, which the runtime library computes on the bytes of a string (native/solder-library/src/text_exports.rs):
// the two that search by an expression, the Additional String Functions, the conversions to bytes and UTF-8, Format and Scan Value and the character classes.

import { ERROR } from "../../model/types.ts";
import { variantTypeBytes } from "../../model/variant-type.ts";
import { copyFlattened } from "./flatten.ts";
import { i32Const, ins, localGet } from "../instructions.ts";
import { callMemory, callRuntimeLibrary, callScheduler } from "../runtime-functions.ts";
import { clusterLayout, coercion } from "../wasm-types.ts";
import { callStringFunction, flagsOf } from "./strings.ts";
import type { NodeEmission, NodeEmitter } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

const WORD_BYTES = 4;
const NOT_A_PATH_KIND = 2;

/** `count` cells for the outputs, and the instructions that leave their addresses. */
function outputCells(node: NodeEmission, count: number): Instruction[] {
  return Array.from({ length: count }, () => i32Const(node.celda()));
}

/** A function of the library that writes `strings` strings and gives an I32, the last output of the node. */
const stringsThenNumber = (name: string, strings: number, inputs: number[]): NodeEmitter => (node) => {
  const cells = outputCells(node, strings);
  const number = node.temporal("i32");
  return [...cells, ...inputs.flatMap((input) => node.entrada(input)), callRuntimeLibrary(name), ins("local.set", number), ...cells, localGet(number)];
};

const oneString = (name: string, inputs: number[]): NodeEmitter => (node) => callStringFunction(node, name, inputs);

/** Match Regular Expression: inputs input string, regular expression, offset, error in, ignore case?, multiline?; its submatches after error out. */
function matchRegularExpression(node: NodeEmission): Instruction[] {
  const FIXED_OUTPUTS = 5;
  const submatches = outputCells(node, node.cat.puertos(node.nodo).out.length - FIXED_OUTPUTS);
  const pieces = outputCells(node, 3);
  const cells = [...pieces, ...submatches];
  const list = node.bufer(cells.length * WORD_BYTES);
  const [past, errorOut] = [node.temporal("i32"), node.bufer(clusterLayout(ERROR).tam)];
  return [
    ...cells.flatMap((cell, index) => [i32Const(list), cell, ins("i32.store", index * WORD_BYTES)]),
    i32Const(list), i32Const(cells.length), ...node.entrada(0), ...node.entrada(1), ...node.entrada(2), ...flagsOf(node, [4, 5]),
    ...node.entrada(3), i32Const(errorOut), i32Const(node.cadena("Match Regular Expression")), i32Const(node.chainIndex), callRuntimeLibrary("match_regex"), ins("local.set", past),
    ...pieces, localGet(past), i32Const(errorOut), ...submatches,
  ];
}

/** Scan String For Tokens: inputs input string, offset, operators, delimiters, allow empty tokens?, use cached data?, which is only a hint of speed. */
function scanStringForTokens(node: NodeEmission): Instruction[] {
  const [token, index, past] = [node.celda(), node.bufer(WORD_BYTES), node.temporal("i32")];
  const operators = node.cableada(2) ? node.entrada(2) : [i32Const(node.celda())];
  const delimiters = node.cableada(3) ? node.entrada(3) : [i32Const(0)];
  return [
    i32Const(token), i32Const(index), ...node.entrada(0), ...node.entrada(1), ...operators, ...delimiters, ...node.entrada(4), callRuntimeLibrary("scan_token"), ins("local.set", past),
    ...node.entrada(0), localGet(past), i32Const(token), i32Const(index), ins("i32.load"),
  ];
}

/** Append True/False String: inputs string, true string, false string, selector. */
function appendTrueFalse(node: NodeEmission): Instruction[] {
  const cell = node.celda();
  const chosen = [...node.entrada(1), ...node.entrada(2), ...node.entrada(3), ins("select")];
  return [i32Const(cell), ...node.entrada(0), ...chosen, callRuntimeLibrary("append_string"), i32Const(cell)];
}

/** System String to UTF-8 String and back: inputs the string, encoding, error in. */
const convertEncoding = (toSystem: number): NodeEmitter => (node) => {
  const [cell, errorOut] = [node.celda(), node.bufer(clusterLayout(ERROR).tam)];
  return [
    i32Const(cell), ...node.entrada(0), ...node.entrada(1), i32Const(toSystem), ...node.entrada(2), i32Const(errorOut), i32Const(node.chainIndex), callRuntimeLibrary("convert_encoding"),
    i32Const(cell), i32Const(errorOut),
  ];
};

function createGuid(node: NodeEmission): Instruction[] {
  const cell = node.celda();
  return [i32Const(cell), ...Array.from({ length: 4 }, () => callScheduler("random_number")), callRuntimeLibrary("create_guid"), i32Const(cell)];
}

/** Scan Value: inputs string, format string, default. */
function scanValue(node: NodeEmission): Instruction[] {
  const [rest, value] = [node.celda(), node.temporal("f64")];
  return [i32Const(rest), ...node.entrada(0), ...node.entrada(1), ...node.entrada(2), callRuntimeLibrary("scan_value"), ins("local.set", value), i32Const(rest), localGet(value)];
}

/** Lexical Class of a character: a string's first byte, or a number as a U8. */
const lexicalClass: NodeEmitter = (node) =>
  node.tIn(0) === "string" ? [...node.entrada(0), callRuntimeLibrary("string_class")] : [...node.entrada(0), ...coercion(node.tIn(0), "u8"), callRuntimeLibrary("byte_class")];

/** Printable?: what is neither outside ASCII nor a control character; a space is, a tabulator is not. */
const printable: NodeEmitter = (node) => (node.tIn(0) === "string" ? [...node.entrada(0), callRuntimeLibrary("string_is_printable")] : [...node.entrada(0), ...coercion(node.tIn(0), "u8"), callRuntimeLibrary("byte_is_printable")]);

/** Is Path and Not Empty?: neither Not A Path nor empty. */
function isPathAndNotEmpty(node: NodeEmission): Instruction[] {
  const path = node.temporal("i32");
  return [...node.entrada(0), ins("local.tee", path), callRuntimeLibrary("path_is_empty"), ins("i32.eqz"), localGet(path), callRuntimeLibrary("path_kind"), i32Const(NOT_A_PATH_KIND), ins("i32.ne"), ins("i32.and")];
}

/** Is Value Changed: the value of the last call in this Run is kept beside the node, in its flat form; before the first there is none, so it is changed. The OVI keeps its memory from one Run to the next, and the flag is what is new. */
function isValueChanged(node: NodeEmission): Instruction[] {
  const type = node.logicalTIn(0);
  const [last, isKnown] = [node.celda(), node.firstCallFlag()];
  const { cell, code } = copyFlattened(node, 0, type);
  return [...code, i32Const(last), i32Const(isKnown), i32Const(cell), i32Const(node.cadena(variantTypeBytes(type))), callRuntimeLibrary("value_changed")];
}

export const TEXT_FUNCTIONS: Readonly<Record<string, NodeEmitter>> = Object.freeze({
  "match-pattern": stringsThenNumber("match_pattern", 3, [0, 1, 2]),
  "match-regular-expression": matchRegularExpression,
  "search-and-replace-pattern": stringsThenNumber("replace_pattern", 1, [0, 1, 2, 3, 4]),
  "search-split-string": stringsThenNumber("split_string", 2, [0, 1, 2]),
  "pick-line": oneString("pick_line", [0, 1, 2]),
  "index-string-array": oneString("index_string_array", [0, 1, 2]),
  "append-true-false-string": appendTrueFalse,
  "match-first-string": stringsThenNumber("match_first_string", 1, [0, 1]),
  "match-true-false-string": stringsThenNumber("match_true_false", 1, [0, 1, 2]),
  "scan-string-for-tokens": scanStringForTokens,
  "delimited-string-to-1d-string-array": oneString("split_delimited_string", [0, 1]),
  "string-array-to-delimited-string": oneString("join_delimited_string", [0, 1]),
  "normalize-end-of-line": oneString("normalize_end_of_line", [0, 1]),
  "string-to-byte-array": oneString("string_to_bytes", [0]),
  "byte-array-to-string": oneString("bytes_to_string", [0]),
  "system-string-to-utf-8-string": convertEncoding(0),
  "utf-8-string-to-system-string": convertEncoding(1),
  "create-ni-guid": createGuid,
  "format-value": oneString("format_value", [0, 1, 2]),
  "scan-value": scanValue,
  "lexical-class": lexicalClass,
  "printable": printable,
  "empty-array": (node) => [...node.entrada(0), callMemory("longitud"), ins("i32.eqz")],
  "is-path-and-not-empty": isPathAndNotEmpty,
  "is-value-changed": isValueChanged,
});
