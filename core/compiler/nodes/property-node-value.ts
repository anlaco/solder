// A Property Node whose rows are all Value, linked to a control or indicator of the top-level OVI, computed inside the
// module (DT-126 §6): Value is the object's record in the panel memory (DT-072 §6), so a write is what a Local
// Variable's write is and a read what its read is (DT-111), with no call to the host. A write never waits for a window
// (DT-127 §3): the viewers read it from the panel outbox at their own pace. Any other Property Node is run by the host
// row by row (property-node.ts).

import { ERROR } from "../../model/types.ts";
import { constantOf, ERROR_FIELDS } from "../constants.ts";
import { ins } from "../instructions.ts";
import { readControl, writeIndicator } from "../panel-io.ts";
import { valueTypeOf } from "../wasm-types.ts";
import type { Port } from "../../model/catalog-shapes.ts";
import type { PropertyRow } from "../../model/property-node.ts";
import type { DataType } from "../../model/types.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { PanelValueTarget } from "../panel-registry.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** What of a Property Node's configuration decides whether it runs inside the module. */
interface ValueRows {
  class?: string;
  link?: string | null;
  rows: PropertyRow[];
}

/** A panel object whose type is known, the only kind a row can match. */
type TypedTarget = PanelValueTarget & { type: DataType };

/** The properties that are the object's record: Value (Signaling) is Value plus an event once events exist (DT-072 §6). */
const VALUE_PROPERTIES = new Set(["Value", "Value (Signaling)"]);

const sameType = (first: DataType | undefined, second: DataType | undefined): boolean => JSON.stringify(first) === JSON.stringify(second);

/** The type each row carries: a write row's input, a read row's output. */
function rowTypes(node: NodeEmission, rows: PropertyRow[]): DataType[] {
  const { in: inputs, out: outputs } = node.cat.puertos(node.nodo);
  return rows.map((row, index) => {
    const portName = `row-${index}`;
    return row.write ? node.tIn(inputs.findIndex((port) => port.name === portName)) : node.tOut(outputs.findIndex((port) => port.name === portName));
  });
}

/**
 * The panel object whose Value the node `node` reads and writes inside the module, or null when the host runs it: an
 * Instr node, an explicit one (its refnum is known only at run time), a row that is not Value, an object the module
 * does not reach (panelValueTarget), a latch Boolean that a row reads (error 1193, which the host gives), or a row of
 * another type than the object's.
 */
function valueTarget(node: NodeEmission, { class: className, link, rows }: ValueRows): TypedTarget | null {
  if (className === "Instr" || !link || !rows.length || !rows.every((row) => VALUE_PROPERTIES.has(row.property))) return null;
  if (node.cat.puertos(node.nodo).in.some((port) => port.name === "reference")) return null;
  const target = node.panelValue.target(link);
  if (!target || (target.latch && rows.some((row) => !row.write))) return null;
  const { type } = target;
  return type !== undefined && rowTypes(node, rows).every((rowType) => sameType(rowType, type)) ? { ...target, type } : null;
}

/** The code of a Property Node of Value rows computed inside the module, or null when the host must run it. */
export function propertyNodeValueInside(node: NodeEmission): Instruction[] | null {
  // The configuration of a Property Node is what its editor wrote; the catalog types it only as a node's.
  const { class: className, link = null, rows = [] } = (node.nodo.config ?? {}) as Partial<ValueRows>;
  const target = valueTarget(node, { class: className, link, rows });
  if (!target) return null;
  const writes = rows.some((row) => row.write);
  const { record, slot } = node.panelValue.register(target, { writes, reads: rows.some((row) => !row.write) });
  const { in: inputs, out: outputs } = node.cat.puertos(node.nodo);
  const outputLocals = outputs.map((_, index) => node.temporal(valueTypeOf(node.tOut(index))));
  const localOf = (portName: string) => outputLocals[outputs.findIndex((port) => port.name === portName)];
  const rowCode = rows.flatMap((row, index) => {
    const portName = `row-${index}`;
    if (row.write) return writeIndicator(record, slot, target.type, node.entrada(inputs.findIndex((port) => port.name === portName)), node.temporal);
    return [...readControl({ ...node, nodo: target.node, controlRecord: record }, target.type), ins("local.set", localOf(portName))];
  });
  const errorIn = node.temporal("i32");
  return [
    ...node.entrada(inputs.findIndex((port) => port.name === "error-in")), ins("local.tee", errorIn), ins("i32.load", ERROR_FIELDS.status),
    ins("if"), ...skipRows(node, outputs, outputLocals, errorIn),
    ins("else"), ...rowCode, ...errorOut(node, errorIn, localOf("error-out")),
    ins("end"),
    ...outputLocals.map((local) => ins("local.get", local)),
  ];
}

/** With an error in, no row runs: a read row gives its type's default and error out is error in (DT-072 §5). */
function skipRows(node: NodeEmission, outputs: Port[], outputLocals: number[], errorIn: number): Instruction[] {
  return outputs.flatMap((port, index) => [...(port.name === "error-out" ? [ins("local.get", errorIn)] : constantOf(node.tOut(index), 0)), ins("local.set", outputLocals[index])]);
}

/** With no error in, error out is error in when it holds a warning (a code with no status), else no error. */
function errorOut(node: NodeEmission, errorIn: number, errorOutLocal: number): Instruction[] {
  const noError = node.clusterConstante(ERROR, {});
  return [ins("local.get", errorIn), ins("i32.const", noError), ins("local.get", errorIn), ins("i32.load", ERROR_FIELDS.code), ins("select"), ins("local.set", errorOutLocal)];
}

