// Programming ▸ File I/O (DT-067, DT-069): the file functions, computed inside the module by the runtime library as
// steps between requests to the host (DT-125; core/runtime/file-requests.mjs answers them through the same I/O as
// VISA), and the spreadsheet functions on strings (DT-067 §9). Each file function's outputs get places of their own.

import { ERROR, NUMERICOS, PATH, dimensionsOf, representacion } from "../../model/types.ts";
import { i32Const, ins } from "../instructions.ts";
import { callRuntimeLibrary } from "../runtime-functions.ts";
import { runRequestSteps } from "./request-steps.ts";
import { arrayTypeOf, clusterLayout } from "../wasm-types.ts";
import type { ArrayType, DataType, NumericType } from "../../model/types.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** The kind of a file function's output, which says what place it gets and how it is left on the stack. */
export type FileOutput = "refnum" | "boolean" | "i32" | "size" | "cell" | "error";

/** The element types the spreadsheet functions take, numbered as the host reads them (DT-067 §9). */
export const SPREADSHEET_ELEMENTS: readonly DataType[] = Object.freeze(["number", "sgl", "i8", "i16", "i32", "i64", "u8", "u16", "u32", "u64", "string"]);

/** The SPREADSHEET_ELEMENTS number of an array's element: its representation's for an enum. */
const spreadsheetElementOf = (arrayType: ArrayType): number => SPREADSHEET_ELEMENTS.indexOf(representacion(arrayType.array) ?? arrayType.array);

/**
 * A spreadsheet function's call to the runtime library (native/solder-library/src/spreadsheet_exports.rs, DT-120): the
 * result's cell, its three inputs by index, the element type and dimensions of `arrayType`.
 */
export function spreadsheetCall(node: NodeEmission, functionName: string, inputs: number[], arrayType: ArrayType): Instruction[] {
  const cell = node.celda();
  const element = spreadsheetElementOf(arrayType);
  const delimiter = node.cableada(inputs[2]) ? node.entrada(inputs[2]) : [ins("i32.const", node.cadena(""))];
  return [i32Const(cell), ...node.entrada(inputs[0]), ...node.entrada(inputs[1]), ...delimiter, i32Const(element), i32Const(dimensionsOf(arrayType)), callRuntimeLibrary(functionName), i32Const(cell)];
}

/** The bytes of each kind of place a file function's output takes, for those the library writes by address. */
const FILE_OUTPUT_BYTES: Record<string, number> = { refnum: 4, boolean: 4, i32: 4, size: 8 };

/** A file function's request record (DT-125): native/solder-library/src/file_record.rs `RECORD_BYTES`. */
export const REQUEST_RECORD_BYTES = 148;

/**
 * A file function (DT-067 §7, DT-125), computed inside the module: `file_<name>_begin(record, inputs…, error in,
 * outputs…, chain index)` in the runtime library keeps its inputs in the node's request record and runs the first
 * step; while a step answers that a request waits, the clump parks on `io.file_request(record)`, which the host
 * answers, and then runs `file_<name>_step(record)`. `outputs` are the kinds of its outputs in the catalog's order
 * ("refnum", "boolean", "size", "cell" for a string, path or array, and "error"); each gets a place of its own, and
 * they are left on the stack in that order.
 */
export function fileFunction(node: NodeEmission, name: string, inputs: Instruction[], outputs: FileOutput[]): Instruction[] {
  const places = outputPlaces(node, outputs);
  return [...runFileSteps(node, name, inputs, places), ...outputs.flatMap((kind, index) => loadOutput(kind, places[index]))];
}

/** The steps of file function `name` over its inputs, its error in and its outputs' `places`, until they are done. */
function runFileSteps(node: NodeEmission, name: string, inputs: Instruction[], places: number[]): Instruction[] {
  const errorIn = node.entrada(node.cat.puertos(node.nodo).in.findIndex((port) => port.name === "error-in"));
  return runRequestSteps(node, {
    prefix: `file_${name}`,
    importName: "file_request",
    userImportName: "file_dialog_request",
    record: node.bufer(REQUEST_RECORD_BYTES),
    beginArguments: [...inputs, ...errorIn, ...places.map(i32Const), i32Const(node.chainIndex)],
  });
}

/** A place of its own for each output kind of `outputs`. */
const outputPlaces = (node: NodeEmission, outputs: FileOutput[]): number[] => outputs.map((kind) => (kind === "cell" ? node.celda() : kind === "error" ? node.bufer(clusterLayout(ERROR).tam) : node.bufer(FILE_OUTPUT_BYTES[kind])));

/** An output left on the stack from its place: a number loaded, a cell's address as it is. */
function loadOutput(kind: FileOutput, place: number): Instruction[] {
  if (kind === "refnum" || kind === "boolean" || kind === "i32") return [i32Const(place), ins("i32.load")];
  if (kind === "size") return [i32Const(place), ins("i64.load")];
  return [i32Const(place)];
}

/**
 * Write Delimited Spreadsheet (DT-067 §9, DT-120): the runtime library writes the text into a cell of the node and gives
 * the data's element type, which the import, the file alone, takes for its error source. The instance follows the
 * data: 1D data's type when it is wired, the 2D's otherwise (measured: 1D wins when not empty).
 */
export function writeDelimitedSpreadsheet(node: NodeEmission): Instruction[] {
  const text = node.celda();
  const instanceData = node.cableada(3) ? 3 : 2;
  const computeText = [
    i32Const(text), ...delimitedWriteFormat(node, instanceData),
    ...optionalHandle(node, 2), i32Const(spreadsheetElementOfInput(node, 2)), ...optionalHandle(node, 3), i32Const(spreadsheetElementOfInput(node, 3)),
    ...node.entrada(6), ...node.entrada(7), callRuntimeLibrary("delimited_text"),
  ];
  return fileFunction(node, "write_spreadsheet", [...optionalHandle(node, 0), i32Const(text), ...computeText, ...node.entrada(4)], ["cell", "error"]);
}

/**
 * Read Delimited Spreadsheet (DT-067 §9, DT-120): the import reads the file's rows into a cell of the node, as LabVIEW's
 * steps read them (with the mark and EOF?); the runtime library makes the arrays of them. Its outputs in the catalog's
 * order: new file path, all rows, first row, mark after read, EOF?, error out.
 */
export function readDelimitedSpreadsheet(node: NodeEmission): Instruction[] {
  const [newPath, rows, mark, endOfFile, error] = outputPlaces(node, ["cell", "cell", "i32", "boolean", "error"]);
  const [allRows, firstRow] = [node.celda(), node.celda()];
  const element = spreadsheetElementOf(arrayTypeOf(node.tOut(1)));
  return [
    ...runFileSteps(node, "read_spreadsheet", [...optionalHandle(node, 0), ...node.entrada(2), ...node.entrada(3), ...node.entrada(4)], [newPath, rows, mark, endOfFile, error]),
    i32Const(allRows), i32Const(firstRow), ...node.entrada(1), i32Const(rows), ...node.entrada(7), ...node.entrada(6), i32Const(element), callRuntimeLibrary("delimited_rows_to_array"),
    ...([["cell", newPath], ["cell", allRows], ["cell", firstRow], ["i32", mark], ["boolean", endOfFile], ["error", error]] as const).flatMap(([kind, place]) => loadOutput(kind, place)),
  ];
}

/** How Read from Text File reads: bytes, lines with Read Lines and count wired, or the next line with count unwired (measured). */
export const READ_MODE = Object.freeze({ BYTES: 0, LINES: 1, NEXT_LINE: 2 });
export const readMode = (node: NodeEmission): number => (!node.nodo.config?.["read-lines"] ? READ_MODE.BYTES : node.cableada(2) ? READ_MODE.LINES : READ_MODE.NEXT_LINE);

/** An input that may be left unwired with no value to pass: its handle (0 unwired) and whether it is wired. */
export const optionalHandle = (node: NodeEmission, index: number): Instruction[] => (node.cableada(index) ? [...node.entrada(index), i32Const(1)] : [i32Const(0), i32Const(0)]);

/** The SPREADSHEET_ELEMENTS number of an array input's element; DBL when it is unwired. */
export const spreadsheetElementOfInput = (node: NodeEmission, index: number): number => (node.cableada(index) ? spreadsheetElementOf(arrayTypeOf(node.tIn(index))) : SPREADSHEET_ELEMENTS.indexOf(DBL_ELEMENT));
const DBL_ELEMENT = "number";

/**
 * Write Delimited Spreadsheet's unwired format, by its instance (measured): %.3f for reals, though the label says
 * "%d"; %d for integers; %s for strings.
 */
export function delimitedWriteFormat(node: NodeEmission, dataIndex: number): Instruction[] {
  if (node.cableada(1)) return node.entrada(1);
  const element = SPREADSHEET_ELEMENTS[spreadsheetElementOfInput(node, dataIndex)];
  return [i32Const(node.cadena(element === "string" ? "%s" : NUMERICOS[element as NumericType].entero ? "%d" : "%.3f"))];
}

/** A file function's `file` input: the refnum or path handle (0 unwired), whether it is a path, and whether it is wired (unwired asks for a dialog). */
export function fileInput(node: NodeEmission, index: number): Instruction[] {
  const wired = node.cableada(index);
  return [...(wired ? node.entrada(index) : [i32Const(0)]), i32Const(node.logicalTIn(index) === PATH ? 1 : 0), i32Const(wired ? 1 : 0)];
}

/** How File Dialog's configuration travels to its import: each setting by its index here. */
export const FILE_DIALOG_CODES = Object.freeze({ selection: ["file", "folder", "file-or-folder"], existence: ["existing", "new", "new-or-existing"] });
