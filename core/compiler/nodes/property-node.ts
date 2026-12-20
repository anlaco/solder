// The Property Node (DT-072).
//
// Each row is a record of FORMAT_ROW_BYTES, as Format Into String's: a write row's value is written into it
// before the call, and the host writes a read row's value into it, a string into the cell the record's bits
// word names. A cluster (Position, Bounds) goes by address: a write row's record holds the cluster wired in, a
// read row's the node's own buffer, which the host fills. The host runs the rows top to bottom with LabVIEW's rules
// (core/runtime/property-node.mjs).

import { ERROR, VISA_RESOURCE_LAYOUT, esCluster } from "../../model/types.ts";
import { importIndex } from "../host-imports.ts";
import { i32Const, ins } from "../instructions.ts";
import { fullClusterLayout } from "../panel-data.ts";
import { clusterLayout } from "../wasm-types.ts";
import { FORMAT_ROW_BYTES, ROW_BITS_OFFSET, ROW_VALUE_OFFSET, readRow, writeRow } from "./host-rows.ts";
import type { Port } from "../../model/catalog-shapes.ts";
import type { PropertyRow } from "../../model/property-node.ts";
import type { DataType } from "../../model/types.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { FullClusterLayout } from "../panel-data.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** A row of a Property Node as the host runs it: its property, whether it writes, its type and a cluster's layout. */
export interface HostPropertyRow {
  property: string;
  write: boolean;
  tipo: DataType;
  disposicion?: FullClusterLayout;
}

/** What the host needs to run a Property Node (DT-072): its class, the panel object it links, its rows. */
export interface PropertyNodeEntry {
  class: string | undefined;
  link: string | null;
  rows: HostPropertyRow[];
  ignoreErrors: boolean;
}

/** A Property Node's configuration, as the file holds it. */
interface PropertyNodeConfig {
  class?: string;
  link?: string | null;
  rows?: PropertyRow[];
  "ignore-errors"?: boolean;
}

/**
 * What the host needs of a property's value when it is a cluster (Position, Bounds): one of LabVIEW's own type
 * definitions, whose names are fixed, so the host answers and takes it as a record by name (cluster-values.ts).
 */
const propertyClusterLayout = (type: DataType): { disposicion?: FullClusterLayout } => (esCluster(type) ? { disposicion: { ...fullClusterLayout(type), byName: true } } : {});

/** A Property Node: its read rows, in order, and its error out. */
export function propertyNode(node: NodeEmission): Instruction[] {
  // The configuration of a Property Node is what its editor wrote; the catalog types it only as a node's.
  const { class: className, link = null, rows = [], "ignore-errors": ignoreErrors = false } = (node.nodo.config ?? {}) as PropertyNodeConfig;
  const { in: inputs, out: outputs } = node.cat.puertos(node.nodo);
  const buffer = node.bufer(Math.max(1, rows.length) * FORMAT_ROW_BYTES);
  const errorOut = node.bufer(clusterLayout(ERROR).tam);
  const code: Instruction[] = [];
  const rowRecord = (row: number) => buffer + row * FORMAT_ROW_BYTES;
  const hostRows = rows.map((row, index): HostPropertyRow => {
    const property = className === undefined ? undefined : node.cat.properties?.find(className, row.property);
    if (!property?.done) throw new Error(`The property "${row.property}" of the Property Node cannot run yet.`);
    const portName = `row-${index}`;
    if (row.write) {
      const input = inputs.findIndex((port) => port.name === portName);
      const type = node.tIn(input);
      code.push(...(esCluster(type) ? [i32Const(rowRecord(index)), ...node.entrada(input), ins("i32.store", ROW_VALUE_OFFSET)] : writeRow(type, rowRecord(index), node.entrada(input))));
      return { property: row.property, write: true, tipo: type, ...propertyClusterLayout(type) };
    }
    const type = node.tOut(outputs.findIndex((port) => port.name === portName));
    if (type === "string") code.push(i32Const(rowRecord(index)), i32Const(node.celda()), ins("i32.store", ROW_BITS_OFFSET));
    if (esCluster(type)) code.push(i32Const(rowRecord(index)), i32Const(node.bufer(clusterLayout(type).tam)), ins("i32.store", ROW_VALUE_OFFSET));
    return { property: row.property, write: false, tipo: type, ...propertyClusterLayout(type) };
  });
  const index = node.registerPropertyNode({ class: className, link, rows: hostRows, ignoreErrors });
  const errorIn = inputs.findIndex((port) => port.name === "error-in");
  const referenceIn = inputs.findIndex((port) => port.name === "reference");
  // An Instr node's reference out is a VISA resource name the host fills; a control reference's is the refnum wired
  // in, passed on as it came.
  const isInstr = className === "Instr";
  const referenceOut = referenceIn >= 0 && isInstr ? node.bufer(clusterLayout(VISA_RESOURCE_LAYOUT).tam) : 0;
  const controlRefnum = referenceIn >= 0 && !isInstr ? node.temporal("i32") : null;
  const reference = referenceIn < 0 ? [i32Const(0)] : controlRefnum === null ? node.entrada(referenceIn) : [...node.entrada(referenceIn), ins("local.tee", controlRefnum)];
  code.push(
    i32Const(index), i32Const(buffer), ...reference, ...node.entrada(errorIn), i32Const(referenceOut), i32Const(errorOut), i32Const(node.chainIndex),
    ins("call", importIndex("property_node")), ins("drop"),
  );
  const leaveOutput = (port: Port): Instruction[] => {
    if (port.name === "error-out") return [i32Const(errorOut)];
    if (port.name === "reference-out") return controlRefnum === null ? [i32Const(referenceOut)] : [ins("local.get", controlRefnum)];
    const row = Number(port.name.slice("row-".length));
    if (esCluster(hostRows[row].tipo)) return [i32Const(rowRecord(row)), ins("i32.load", ROW_VALUE_OFFSET)];
    return readRow(hostRows[row].tipo, rowRecord(row));
  };
  return [...code, ...outputs.flatMap(leaveOutput)];
}
