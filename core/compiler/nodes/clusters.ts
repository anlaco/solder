// Programming ▸ Cluster, Class & Variant (DT-042, DT-050, DT-083, DT-095): Bundle writes its elements into a block of
// its own; Unbundle reads them without copying; the By Name nodes do the same for the rows they name; a user's Cluster
// Constant is a constant of the module with its derived type and value.
//
// Each emitter takes the node's emitting context (`node`, compile-ovi's `e`) and returns its instructions.

import { readClusterFields } from "../constants.ts";
import { ins, opcode } from "../instructions.ts";
import { copyValue, isByReference } from "../memory-ops.ts";
import { clusterLayout, wasmTypeOf } from "../wasm-types.ts";
import { elementNamed } from "../../model/value-names.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { LaidOutField } from "../wasm-types.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** Writes the value that input `input` leaves into the field at `address`: a copy of a string, array or cluster, or a store. */
function writeField(node: NodeEmission, field: LaidOutField, input: number, address: number): Instruction[] {
  if (isByReference(field.tipo)) return copyValue(field.tipo, node.entrada(input), address, node.temporal);
  return [ins("i32.const", address), ...node.entrada(input), ins(opcode(`${wasmTypeOf(field.tipo)}.store`))];
}

/** Bundle's inputs: the top cluster first, then one per element (cluster-node-ports.ts). */
const BUNDLE_CLUSTER_INPUT = 0;
const bundleRowInput = (row: number): number => row + 1;

/**
 * Bundle (DT-098): with the top cluster wired, a copy of it in a block of its own with each wired row's element written
 * over, the others passing through (2026-11-17 Q3: 3, TRUE, "hi" with row 2 wired to "yo" gives 3 True yo); without it,
 * every row into its field of a new block.
 */
export function bundle(node: NodeEmission): Instruction[] {
  const layout = clusterLayout(node.tOut(0));
  const block = node.bufer(layout.tam);
  const topWired = node.cableada(BUNDLE_CLUSTER_INPUT);
  const code = topWired ? copyValue(node.tOut(0), node.entrada(BUNDLE_CLUSTER_INPUT), block, node.temporal) : [];
  layout.campos.forEach((field, row) => {
    if (!topWired || node.cableada(bundleRowInput(row))) code.push(...writeField(node, field, bundleRowInput(row), block + field.off));
  });
  return [...code, ins("i32.const", block)];
}

/** Unbundle: every field of the cluster wired in. */
export const unbundle = (node: NodeEmission): Instruction[] => readClusterFields(node, clusterLayout(node.tIn(0)).campos);

/** The names of a By Name node's rows, in order. */
const namedRows = (node: NodeEmission): unknown[] => (node.nodo.config?.items ?? []).filter((name) => name !== null);

/** The field of `layout` a row names; the type check has refused a row that names none. */
function namedField(fields: LaidOutField[], name: unknown): LaidOutField {
  const field = elementNamed(fields, String(name));
  if (!field) throw new Error(`The cluster has no element "${String(name)}".`);
  return field;
}

/** Bundle By Name: a copy of the input cluster with each named row's element written over (DT-083). */
export function bundleByName(node: NodeEmission): Instruction[] {
  const layout = clusterLayout(node.tIn(0));
  const block = node.bufer(layout.tam);
  const code = copyValue(node.tIn(0), node.entrada(0), block, node.temporal);
  namedRows(node).forEach((name, row) => {
    const field = namedField(layout.campos, name);
    code.push(...writeField(node, field, row + 1, block + field.off));
  });
  return [...code, ins("i32.const", block)];
}

/** Unbundle By Name: the same reads as Unbundle, only the named rows and in their order (DT-050). */
export function unbundleByName(node: NodeEmission): Instruction[] {
  const fields = clusterLayout(node.tIn(0)).campos;
  return readClusterFields(node, namedRows(node).map((name) => namedField(fields, name)));
}

/** A user's Cluster Constant (DT-095): its derived type and value, laid out as a constant of the module. */
export const clusterConstant = (node: NodeEmission): Instruction[] => [ins("i32.const", node.clusterConstante(node.tOut(0), node.nodo.config?.value ?? {}))];
