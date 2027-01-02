// The Property Node (DT-072), run inside the module by the runtime library (DT-143): over the panel's state for a
// control or an indicator (native/solder-library/src/panel_property_node.rs), and for a VISA session with a request to
// the host for each attribute (instr_property_node.rs).
//
// Each row is a record of FORMAT_ROW_BYTES, as Format Into String's: a write row's value is written into it before the
// call, and the library writes a read row's value into it, a string into the cell the record's bits word names. A
// cluster (Position, Bounds) goes by address: a write row's record holds the cluster wired in, a read row's the node's
// own buffer. What each row is goes in a table, one array constant of the node.

import { ERROR, VISA_RESOURCE_LAYOUT, esCluster } from "../../model/types.ts";
import { isListPropertyNumber, listProperty } from "../../model/list-controls.ts";
import { isByReference } from "../value-layout.ts";
import { i32Const, ins, opcode } from "../instructions.ts";
import { defaultFlatBytes, flattenInto, unflattenAt } from "../flat-values.ts";
import { PANEL_PROPERTIES, isMovedFlat } from "../panel-state.ts";
import { callMemory, callRuntimeLibrary } from "../runtime-functions.ts";
import { clusterLayout, valueTypeOf } from "../wasm-types.ts";
import { FORMAT_ROW_BYTES, ROW_BITS_OFFSET, ROW_KIND, ROW_VALUE_OFFSET, readRow, rowKind, writeRow } from "./host-rows.ts";
import { INSTR_PROPERTIES } from "./instr-properties.ts";
import { runRequestSteps } from "./request-steps.ts";
import { VISA_RECORD_BYTES } from "./visa.ts";
import type { Port } from "../../model/catalog-shapes.ts";
import type { PropertyRow } from "../../model/property-node.ts";
import type { DataType } from "../../model/types.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** The class of a VISA session's Property Node. */
const VISA_CLASS = "Instr";
/** A string block's first 4 bytes hold its byte count. */
const BLOCK_HEADER_BYTES = 4;
/** A row's kind in the table when its value is a cluster: property_rows.rs `KIND_CLUSTER`. */
const CLUSTER_KIND = 5;
/** The properties that are the object's Value: Value (Signaling) writes it and raises its Value Change (DT-146). */
const isValueProperty = (number: number | undefined): boolean => number !== undefined && (number === PANEL_PROPERTIES["Value"] || number === PANEL_PROPERTIES["Value (Signaling)"]);

/** A Property Node's configuration, as the file holds it. */
interface PropertyNodeConfig {
  class?: string;
  link?: string | null;
  rows?: PropertyRow[];
  "ignore-errors"?: boolean;
}

/** The node's rows emitted: the cell of their table, the address of their records and the code that fills them. */
interface EmittedRows {
  table: number;
  records: number;
  types: DataType[];
  /** The rows that the library moves as flat bytes in a string: a list's properties (DT-186), and Value of an array or a cluster. */
  asBytes: boolean[];
  code: Instruction[];
}

/** A Property Node: its read rows, in order, its reference out and its error out. */
export function propertyNode(node: NodeEmission): Instruction[] {
  // The configuration of a Property Node is what its editor wrote; the catalog types it only as a node's.
  const config = (node.nodo.config ?? {}) as PropertyNodeConfig;
  const rows = emitRows(node, config);
  const errorOut = node.bufer(clusterLayout(ERROR).tam);
  const { call, referenceOut } = config.class === VISA_CLASS ? instrNode(node, config, rows, errorOut) : panelNode(node, config, rows, errorOut);
  const leaveOutput = (port: Port): Instruction[] => {
    if (port.name === "error-out") return [i32Const(errorOut)];
    if (port.name === "reference-out") return referenceOut;
    const row = Number(port.name.slice("row-".length));
    const record = rows.records + row * FORMAT_ROW_BYTES;
    if (rows.asBytes[row]) return readFlatRow(node, rows.types[row], record);
    return esCluster(rows.types[row]) ? [i32Const(record), ins("i32.load", ROW_VALUE_OFFSET)] : readRow(rows.types[row], record);
  };
  return [...rows.code, ...call, ...node.cat.puertos(node.nodo).out.flatMap(leaveOutput)];
}

function emitRows(node: NodeEmission, { class: className, rows = [] }: PropertyNodeConfig): EmittedRows {
  const { in: inputs, out: outputs } = node.cat.puertos(node.nodo);
  const records = node.bufer(Math.max(1, rows.length) * FORMAT_ROW_BYTES);
  const table: number[] = [];
  const types: DataType[] = [];
  const asBytes: boolean[] = [];
  const code = rows.flatMap((row, index) => {
    const record = records + index * FORMAT_ROW_BYTES;
    const port = (row.write ? inputs : outputs).findIndex(({ name }) => name === `row-${index}`);
    const type = row.write ? node.tIn(port) : node.tOut(port);
    const number = propertyNumber(node, className, row.property, type);
    const isFlat = className !== VISA_CLASS && (isListPropertyNumber(number) || (isValueProperty(number) && isMovedFlat(type)));
    table.push(node.cadena(row.property), number, row.write ? 1 : 0, isFlat ? ROW_KIND.string : esCluster(type) ? CLUSTER_KIND : rowKind(type));
    types.push(type);
    asBytes.push(isFlat);
    if (isFlat) return row.write ? writeFlatRow(node, type, record, node.entrada(port)) : prepareReadRow(node, "string", record);
    return row.write ? writeRowInput(type, record, node.entrada(port)) : prepareReadRow(node, type, record);
  });
  return { table: node.arrayConstante({ array: "i32" }, table), records, types, asBytes, code };
}

/** The number the runtime library knows a row's property by; a property that is not built, or a Value it cannot reach, is refused. */
function propertyNumber(node: NodeEmission, className: string | undefined, property: string, type: DataType): number {
  const built = className !== undefined && node.cat.properties?.find(className, property)?.done;
  const numbers = className === VISA_CLASS ? INSTR_PROPERTIES : PANEL_PROPERTIES;
  const number = Object.hasOwn(numbers, property) ? numbers[property] : className === VISA_CLASS ? undefined : listProperty(className, property)?.number;
  const unreachableValue = className !== VISA_CLASS && isValueProperty(number) && isByReference(type) && type !== "string" && !isMovedFlat(type);
  if (!built || number === undefined || unreachableValue) throw new Error(`The property "${property}" of the Property Node cannot run yet.`);
  return number;
}

const writeRowInput = (type: DataType, record: number, value: Instruction[]): Instruction[] =>
  esCluster(type) ? [i32Const(record), ...value, ins("i32.store", ROW_VALUE_OFFSET)] : writeRow(type, record, value);

/** The value wired to a row that goes as flat bytes, flat in a cell of the node's, which the library copies. */
function writeFlatRow(node: NodeEmission, type: DataType, record: number, value: Instruction[]): Instruction[] {
  const cell = node.celda();
  return [...flattenInto(type, value, cell, node.temporal), ...writeRow("string", record, [i32Const(cell)])];
}

/** The value of a read row, whose record says its cell. */
const readFlatRow = (node: NodeEmission, type: DataType, record: number): Instruction[] => valueFlatIn(node, type, [i32Const(record), ins("i32.load", ROW_BITS_OFFSET)]);

/** The value of the flat bytes the library left in the cell that `cellAt` leaves, or the default of `type` when it left none: what gives it did not run. */
export function valueFlatIn(node: NodeEmission, type: DataType, cellAt: Instruction[]): Instruction[] {
  const [cell, at] = [node.temporal("i32"), node.temporal("i32")];
  const start = [
    ...cellAt, ins("local.tee", cell), i32Const(node.cadena(defaultFlatBytes(type))),
    ins("local.get", cell), callMemory("longitud"), ins("select"), ins("i32.load"), i32Const(BLOCK_HEADER_BYTES), ins("i32.add"), ins("local.set", at),
  ];
  if (!isByReference(type)) return [...start, ins("local.get", at), ins(opcode(`${valueTypeOf(type)}.load`))];
  const place = node.temporal("i32");
  const target = esCluster(type) ? node.bufer(clusterLayout(type).tam) : node.celda();
  return [...start, i32Const(target), ins("local.set", place), ...unflattenAt(type, place, at, node.temporal), i32Const(target)];
}

/** Where a read row's string or cluster goes; any other value goes into the record itself. */
function prepareReadRow(node: NodeEmission, type: DataType, record: number): Instruction[] {
  if (rowKind(type) === ROW_KIND.string) return [i32Const(record), i32Const(node.celda()), ins("i32.store", ROW_BITS_OFFSET)];
  if (esCluster(type)) return [i32Const(record), i32Const(node.bufer(clusterLayout(type).tam)), ins("i32.store", ROW_VALUE_OFFSET)];
  return [];
}

/** The call that runs the rows, and the code that leaves the reference out. */
interface NodeCall {
  call: Instruction[];
  referenceOut: Instruction[];
}

const inputNamed = (node: NodeEmission, name: string): number => node.cat.puertos(node.nodo).in.findIndex((port) => port.name === name);

/** Of a control or an indicator: the one it links, or the one the refnum wired in names, which passes on as it came. */
function panelNode(node: NodeEmission, { link = null, rows = [], "ignore-errors": ignoreErrors = false }: PropertyNodeConfig, { table, records }: EmittedRows, errorOut: number): NodeCall {
  const accesses = (writes: boolean) => rows.some((row) => isValueProperty(PANEL_PROPERTIES[row.property]) && !!row.write === writes);
  const object = link === null ? 0 : node.linkPanelObject(link, { readsValue: accesses(false), writesValue: accesses(true) });
  const referenceIn = inputNamed(node, "reference");
  const refnum = node.temporal("i32");
  const reference = referenceIn < 0 ? [i32Const(0)] : node.entrada(referenceIn);
  return {
    call: [
      ...reference, ins("local.set", refnum),
      i32Const(table), i32Const(records), i32Const(object), ins("local.get", refnum), i32Const(ignoreErrors ? 1 : 0), ...node.entrada(inputNamed(node, "error-in")), i32Const(errorOut), i32Const(node.chainIndex),
      callRuntimeLibrary("panel_property_node"),
    ],
    referenceOut: [ins("local.get", refnum)],
  };
}

/** Of a VISA session: its reference out is the resource name with the session the node used. */
function instrNode(node: NodeEmission, { "ignore-errors": ignoreErrors = false }: PropertyNodeConfig, { table, records }: EmittedRows, errorOut: number): NodeCall {
  const resourceOut = node.bufer(clusterLayout(VISA_RESOURCE_LAYOUT).tam);
  const call = runRequestSteps(node, {
    prefix: "instr_property_node",
    importName: "visa_request",
    record: node.bufer(VISA_RECORD_BYTES),
    beginArguments: [i32Const(table), i32Const(records), ...node.entrada(inputNamed(node, "reference")), i32Const(ignoreErrors ? 1 : 0), ...node.entrada(inputNamed(node, "error-in")), i32Const(resourceOut), i32Const(errorOut), i32Const(node.chainIndex)],
  });
  return { call, referenceOut: [i32Const(resourceOut)] };
}
