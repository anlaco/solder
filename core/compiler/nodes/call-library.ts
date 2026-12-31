// The Call Library Function Node (DT-080), computed inside the module (DT-144): the runtime library's `library_call`
// functions (native/solder-library/src/library_call.rs) encode the call and read its answer, and the clump parks on
// `io.library_request` while the host makes it. A table says what the node calls and how each parameter goes; a record
// holds each value, the return value's first and then one per parameter, laid out as a Property Node's rows
// (host-rows.ts): a number in the value word, before the call and after it; a string's or an array's cell in the value
// word and the cell its output goes to in the bits word.

import { callLibraryConfig, callLibraryReturnKind, returnsString, whyCallLibraryCannotRun } from "../../model/call-library.ts";
import { DAQ_TASK_LAYOUT, isDaqTask } from "../../model/daq-name.ts";
import { ERROR, dimensionsOf, esArray, esRefnum } from "../../model/types.ts";
import { i32Const, ins } from "../instructions.ts";
import { clusterLayout } from "../wasm-types.ts";
import { FORMAT_ROW_BYTES, ROW_BITS_OFFSET, ROW_VALUE_OFFSET, readRow, writeRow } from "./host-rows.ts";
import { runRequestSteps } from "./request-steps.ts";
import type { CallLibraryConfig, Parameter } from "../../model/call-library.ts";
import type { Port } from "../../model/catalog-shapes.ts";
import type { DataType } from "../../model/types.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** The node's request record: the cells of the call and of its answer, and five words the library keeps (library_call.rs). */
const LIBRARY_RECORD_BYTES = 28;

/** The kinds of C number as the request carries them, a pointer-sized integer being 64 bits wide (library_request.rs). */
const NUMBER_KIND: Readonly<Record<string, number>> = Object.freeze({ i8: 0, i16: 1, i32: 2, i64: 3, iptr: 3, u8: 4, u16: 5, u32: 6, u64: 7, uptr: 7, sgl: 8, dbl: 9 });
/** The return kinds: a number's, or one of these. */
const RETURN_KIND: Readonly<Record<string, number>> = Object.freeze({ ...NUMBER_KIND, void: 20, cstring: 21, pstring: 22 });

/** How a parameter goes to the function, numbered as library_call.rs `PASSINGS`. */
const PASSING = Object.freeze({
  value: 0, pointer: 1,
  "c-string-pointer": 2, "pascal-string-pointer": 3, "string-handle": 4, "string-handle-pointer": 5,
  "array-data-pointer": 6, "array-handle": 7, "array-handle-pointer": 8,
  taskRecordCell: 9, taskObject: 10,
});
type Passing = keyof typeof PASSING;

const FLAG_UI_THREAD = 1;
const FLAG_PATH_ON_DIAGRAM = 2;
const NO_MINIMUM_SIZE = -1;

/** A refnum lives in memory as a U32 (DT-072, amendment of 2026-11-03 §2). */
const REFNUM_IN_MEMORY = "u32";

/** A parameter as the node passes it: how, its C number, the type of its value in memory, and the code that fills its record. */
interface PassedParameter {
  passing: Passing;
  numberKind: number;
  type: DataType;
  code: Instruction[];
}

/** What is left of a call: its records, its parameters, the kind of its return value, the path's local and the error out. */
interface FinishedCall {
  records: number;
  parameters: PassedParameter[];
  returnKind: ReturnType<typeof callLibraryReturnKind>;
  path: number;
  errorOut: number;
}

/** Leaves on the stack the value of one of the node's outputs. */
function leaveOutput(port: Port, { records, parameters, returnKind, path, errorOut }: FinishedCall): Instruction[] {
  if (port.name === "error-out") return [i32Const(errorOut)];
  if (port.name === "path-out") return [ins("local.get", path)];
  if (port.name === "return") return returnsString(returnKind) ? outputCellOf(records) : readRow(port.type as DataType, records);
  const index = Number(port.name.split("-")[1]);
  return leaveParameter(parameters[index], recordAt(records, index + 1));
}

/** A Call Library Function Node: its return value, each parameter's output, the path out and the error out. */
export function callLibrary(node: NodeEmission): Instruction[] {
  const config = callLibraryConfig(node.nodo.config);
  const why = whyCallLibraryCannotRun(config);
  if (why) throw new Error(why);
  const records = node.bufer((config.parameters.length + 1) * FORMAT_ROW_BYTES);
  const parameters = config.parameters.map((parameter, index) => passParameter(node, parameter, index, recordAt(records, index + 1)));
  const returnKind = callLibraryReturnKind(config["return-type"]);
  const path = node.temporal("i32");
  const errorOut = node.bufer(clusterLayout(ERROR).tam);
  const call = runRequestSteps(node, {
    prefix: "library_call",
    importName: "library_request",
    record: node.bufer(LIBRARY_RECORD_BYTES),
    beginArguments: [
      i32Const(nodeTable(node, config, returnKind, parameters)), i32Const(records), ins("local.get", path), ...node.entrada(inputNamed(node, "error-in")), i32Const(errorOut), i32Const(node.chainIndex),
    ],
  });
  const pathIn = inputNamed(node, "path-in");
  return [
    ...(pathIn < 0 ? [i32Const(0)] : node.entrada(pathIn)), ins("local.set", path),
    ...parameters.flatMap(({ code }) => code),
    ...(returnsString(returnKind) ? giveOutput(records, node.celda()) : []),
    ...call,
    ...node.cat.puertos(node.nodo).out.flatMap((port) => leaveOutput(port, { records, parameters, returnKind, path, errorOut })),
  ];
}

const recordAt = (records: number, slot: number): number => records + slot * FORMAT_ROW_BYTES;
const inputNamed = (node: NodeEmission, name: string): number => node.cat.puertos(node.nodo).in.findIndex((port) => port.name === name);

/** The value on the stack kept in the record's value word: a cell or an address. */
const keepAddress = (record: number, value: Instruction[]): Instruction[] => [i32Const(record), ...value, ins("i32.store", ROW_VALUE_OFFSET)];
/** The place of an output, kept in the record's bits word. */
const giveOutput = (record: number, place: number): Instruction[] => [i32Const(record), i32Const(place), ins("i32.store", ROW_BITS_OFFSET)];
const outputCellOf = (record: number): Instruction[] => [i32Const(record), ins("i32.load", ROW_BITS_OFFSET)];

/** What the library reads of the node (library_call.rs): a header, and four words per parameter. */
function nodeTable(node: NodeEmission, config: CallLibraryConfig, returnKind: string, parameters: PassedParameter[]): number {
  const flags = (config.thread === "ui" ? FLAG_UI_THREAD : 0) | (config["specify-path-on-diagram"] ? FLAG_PATH_ON_DIAGRAM : 0);
  const header = [node.cadena(config.library), node.cadena(config.function), RETURN_KIND[returnKind], flags];
  const rows = parameters.flatMap(({ passing, numberKind, type }, index) => [PASSING[passing], numberKind, minimumSizeOf(config, index), esArray(type) ? dimensionsOf(type) : 0]);
  return node.arrayConstante({ array: "i32" }, [...header, ...rows]);
}

/** The index of the parameter that says how many bytes the `index`-th one's buffer has at least. */
function minimumSizeOf({ parameters }: CallLibraryConfig, index: number): number {
  const name = parameters[index]["minimum-size"];
  return name ? parameters.findIndex((other) => other.name === name) : NO_MINIMUM_SIZE;
}

/** How the parameter goes, and the code that puts its value into its record. */
function passParameter(node: NodeEmission, parameter: Parameter, index: number, record: number): PassedParameter {
  const input = inputNamed(node, `arg-${index}-in`);
  const type = node.tIn(input);
  const value = node.entrada(input);
  const numberKind = NUMBER_KIND[parameter["data-type"] ?? "i32"];
  if (parameter.type === "string") {
    return { passing: (parameter["string-format"] ?? "c-string-pointer") as Passing, numberKind, type, code: [...keepAddress(record, value), ...giveOutput(record, node.celda())] };
  }
  if (isDaqTask(node.logicalTIn(input))) return passTask(node, parameter, record, value, type);
  if (parameter.type === "adapt-to-type") {
    if (!esRefnum(node.logicalTIn(input))) throw new Error(`The parameter "${parameter.name}" adapts to a type Solder does not pass to a library yet: only a DAQ task or a refnum.`);
    // A refnum, as the This Application LabVIEW's DAQ VIs wire into lvAppRef: the library gets the address of its
    // 4-byte value, in every format but Interface to Data (measured, reports/2026-11-14-vi-server-reference.md; DT-090).
    return { passing: "pointer", numberKind: NUMBER_KIND[REFNUM_IN_MEMORY], type: REFNUM_IN_MEMORY, code: writeRow(REFNUM_IN_MEMORY, record, value) };
  }
  if (esArray(type)) {
    return { passing: (parameter["array-format"] ?? "array-data-pointer") as Passing, numberKind, type, code: [...keepAddress(record, value), ...giveOutput(record, node.celda())] };
  }
  return { passing: parameter.pass === "pointer" ? "pointer" : "value", numberKind, type, code: writeRow(type, record, value) };
}

/**
 * A DAQ task (DT-087 §7): Adapt to Type gets a cell with the task's record, and the task it holds afterwards goes to the
 * output's place; a pointer-sized integer gets the task object and passes the wire on.
 */
function passTask(node: NodeEmission, parameter: Parameter, record: number, value: Instruction[], type: DataType): PassedParameter {
  const taskIn = keepAddress(record, value);
  if (parameter.type !== "adapt-to-type") return { passing: "taskObject", numberKind: 0, type, code: taskIn };
  return { passing: "taskRecordCell", numberKind: 0, type, code: [...taskIn, ...giveOutput(record, node.bufer(clusterLayout(DAQ_TASK_LAYOUT).tam))] };
}

/** Leaves a parameter's output on the stack. */
function leaveParameter({ passing, type }: PassedParameter, record: number): Instruction[] {
  if (passing === "taskObject") return [i32Const(record), ins("i32.load", ROW_VALUE_OFFSET)];
  if (passing === "value" || passing === "pointer") return readRow(type, record);
  return outputCellOf(record);
}
