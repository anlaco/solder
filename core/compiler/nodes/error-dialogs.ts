// The error dialogs (DT-043), computed inside the module by the runtime library (DT-141,
// native/solder-library/src/error_dialogs.rs): automatic error handling and the Simple Error Handler decide their error,
// compose its message and write their outputs there, and park on `io.dialog_request(record)` only to have the host
// show the dialog (core/runtime/dialog-requests.mjs).

import { ERROR_FIELDS } from "../constants.ts";
import { i32Const, ins } from "../instructions.ts";
import { runRequestSteps } from "./request-steps.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** A dialog's request record: native/solder-library/src/error_dialogs.rs, its fields up to `NODE`. */
export const DIALOG_RECORD_BYTES = 28;

/**
 * Automatic error handling (DT-043): when the error out in `errorOut` (a local holding the cluster's address) carries
 * an error, the node `nodeIndex` of `automaticos` shows its dialog, and Stop ends the Run.
 */
export function automaticErrorDialog(node: Pick<NodeEmission, "temporal" | "bufer">, errorOut: number, nodeIndex: number): Instruction[] {
  return [
    ins("local.get", errorOut), ins("i32.load", ERROR_FIELDS.status), ins("if"),
    ...runRequestSteps(node, {
      prefix: "automatic_error",
      importName: "dialog_request",
      record: node.bufer(DIALOG_RECORD_BYTES),
      beginArguments: [ins("local.get", errorOut), i32Const(nodeIndex)],
    }),
    ins("end"),
  ];
}

/**
 * The Simple Error Handler (DT-043): its inputs are error code (0), error source (1), type of dialog (2) and error in
 * (3); its outputs error?, code out, source out, error out and message, left on the stack in that order.
 */
export function simpleErrorHandler(node: NodeEmission): Instruction[] {
  const [errorOut, sourceOut, message] = [node.bufer(ERROR_FIELDS.tam), node.celda(), node.celda()];
  return [
    ...runRequestSteps(node, {
      prefix: "simple_error_handler",
      importName: "dialog_request",
      record: node.bufer(DIALOG_RECORD_BYTES),
      beginArguments: [...node.entrada(3), ...node.entrada(0), ...node.entrada(1), ...node.entrada(2), i32Const(errorOut), i32Const(sourceOut), i32Const(message)],
    }),
    i32Const(errorOut), ins("i32.load", ERROR_FIELDS.status),
    i32Const(errorOut), ins("i32.load", ERROR_FIELDS.code),
    i32Const(sourceOut), i32Const(errorOut), i32Const(message),
  ];
}
