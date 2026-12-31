// The Error Ring (DT-159): its error is written by the runtime library (native/solder-library/src/error_dialogs.rs), and the
// description of a custom code by Format Into String, with an input for each of its specifiers.

import { ERROR } from "../../model/types.ts";
import { errorRingOf, errorRingProblem } from "../../model/error-ring.ts";
import { ERROR_FIELDS } from "../constants.ts";
import { i32Const } from "../instructions.ts";
import { callRuntimeLibrary } from "../runtime-functions.ts";
import { errorOfCode } from "./error-dialogs.ts";
import { FORMAT_ROW_BYTES, writeRow } from "./host-rows.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** The code that writes the description with its inputs into a cell of its own, and the cell. */
function writtenDescription(node: NodeEmission, description: string): { code: Instruction[]; cell: number } {
  const { in: inputs } = node.cat.puertos(node.nodo);
  const [cell, rows, ignored] = [node.celda(), node.bufer(inputs.length * FORMAT_ROW_BYTES), node.bufer(ERROR_FIELDS.tam)];
  const code = inputs.flatMap((_, index) => writeRow(node.tIn(index), rows + index * FORMAT_ROW_BYTES, node.entrada(index)));
  code.push(
    i32Const(cell), i32Const(node.cadena(description)), i32Const(node.cadena("")), i32Const(rows), i32Const(inputs.length),
    i32Const(node.clusterConstante(ERROR, {})), i32Const(ignored), i32Const(node.cadena("")), i32Const(node.chainIndex), callRuntimeLibrary("format_into_string_rows"),
  );
  return { code, cell };
}

export function errorRing(node: NodeEmission): Instruction[] {
  const problem = errorRingProblem(node.nodo);
  if (problem) throw new Error(problem);
  const { code, description, isWarning, hasCallChain } = errorRingOf(node.nodo);
  if (code === 0 && !description) return [i32Const(node.clusterConstante(ERROR, {}))];
  const errorOut = node.bufer(ERROR_FIELDS.tam);
  const written = description ? writtenDescription(node, description) : { code: [], cell: node.cadena("") };
  const [status, number, reason] = [[i32Const(isWarning ? 0 : 1)], [i32Const(code)], [i32Const(written.cell)]];
  const raised = hasCallChain
    ? errorOfCode(node, errorOut, { status, code: number, reason, withChain: [i32Const(1)] })
    : [i32Const(errorOut), ...status, ...number, ...reason, callRuntimeLibrary("error_without_place")];
  return [...written.code, ...raised, i32Const(errorOut)];
}
