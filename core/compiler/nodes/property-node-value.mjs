// A Property Node whose rows are all Value, linked to a control or indicator of the top-level OVI, computed inside the
// module (DT-126 §6): Value is the object's record in the panel memory (DT-072 §6), so a write is what a Local
// Variable's write is and a read what its read is (DT-111), with no call to the host. Only while a window draws the
// panel does a write leave the module, to wait until it is drawn, as LabVIEW's Value does (≈ 277 µs a write,
// measured, DT-072 §6). Any other Property Node is run by the host row by row (property-node.mjs).

import { ERROR } from "../../model/types.mjs";
import { constantOf, ERROR_FIELDS } from "../constants.mjs";
import { importIndex } from "../host-imports.mjs";
import { ins } from "../instructions.mjs";
import { readControl, writeIndicator } from "../panel-io.mjs";
import { wasmTypeOf } from "../wasm-types.mjs";

/** The properties that are the object's record: Value (Signaling) is Value plus an event once events exist (DT-072 §6). */
const VALUE_PROPERTIES = new Set(["Value", "Value (Signaling)"]);

const sameType = (first, second) => JSON.stringify(first) === JSON.stringify(second);

/** The type each row carries: a write row's input, a read row's output. */
function rowTypes(node, rows) {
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
function valueTarget(node, { class: className, link, rows }) {
  if (className === "Instr" || !link || !rows.length || !rows.every((row) => VALUE_PROPERTIES.has(row.property))) return null;
  if (node.cat.puertos(node.nodo).in.some((port) => port.name === "reference")) return null;
  const target = node.panelValue.target(link);
  if (!target || (target.latch && rows.some((row) => !row.write))) return null;
  return rowTypes(node, rows).every((type) => sameType(type, target.type)) ? target : null;
}

/** The code of a Property Node of Value rows computed inside the module, or null when the host must run it. */
export function propertyNodeValueInside(node) {
  const { class: className, link = null, rows = [] } = node.nodo.config ?? {};
  const target = valueTarget(node, { class: className, link, rows });
  if (!target) return null;
  const writes = rows.some((row) => row.write);
  const { record, slot } = node.panelValue.register(target, { writes, reads: rows.some((row) => !row.write) });
  const { in: inputs, out: outputs } = node.cat.puertos(node.nodo);
  const outputLocals = outputs.map((_, index) => node.temporal(wasmTypeOf(node.tOut(index))));
  const localOf = (portName) => outputLocals[outputs.findIndex((port) => port.name === portName)];
  const rowCode = rows.flatMap((row, index) => {
    const portName = `row-${index}`;
    if (row.write) return writeIndicator(record, slot, target.type, node.entrada(inputs.findIndex((port) => port.name === portName)), node.temporal);
    return [...readControl({ ...node, nodo: target.node, controlRecord: record }, target.type), ins("local.set", localOf(portName))];
  });
  const errorIn = node.temporal("i32");
  return [
    ...node.entrada(inputs.findIndex((port) => port.name === "error-in")), ins("local.tee", errorIn), ins("i32.load", ERROR_FIELDS.status),
    ins("if"), ...skipRows(node, outputs, outputLocals, errorIn),
    ins("else"), ...rowCode, ...(writes ? waitForDrawing(node.panelValue.drawFlag) : []), ...errorOut(node, errorIn, localOf("error-out")),
    ins("end"),
    ...outputLocals.map((local) => ins("local.get", local)),
  ];
}

/** With an error in, no row runs: a read row gives its type's default and error out is error in (DT-072 §5). */
function skipRows(node, outputs, outputLocals, errorIn) {
  return outputs.flatMap((port, index) => [...(port.name === "error-out" ? [ins("local.get", errorIn)] : constantOf(node.tOut(index), 0)), ins("local.set", outputLocals[index])]);
}

/** With no error in, error out is error in when it holds a warning (a code with no status), else no error. */
function errorOut(node, errorIn, errorOutLocal) {
  const noError = node.clusterConstante(ERROR, {});
  return [ins("local.get", errorIn), ins("i32.const", noError), ins("local.get", errorIn), ins("i32.load", ERROR_FIELDS.code), ins("select"), ins("local.set", errorOutLocal)];
}

/** While a window draws the panel, a write waits until it is drawn (the host's `panel_draw`, which parks the clump). */
const waitForDrawing = (drawFlag) => [ins("i32.const", drawFlag), ins("i32.atomic.load"), ins("if"), ins("call", importIndex("panel_draw")), ins("drop"), ins("end")];
