// The error dialogs (DT-043), computed inside the module by the runtime library (DT-141,
// native/solder-library/src/error_dialogs.rs): automatic error handling and the error handlers decide their error,
// compose its message and write their outputs there, and park on `io.dialog_request(record)` only to have the host
// show the dialog (core/runtime/dialog-requests.mjs).

import { ERROR, esArray } from "../../model/types.ts";
import { ERROR_FIELDS } from "../constants.ts";
import { i32Const, ins } from "../instructions.ts";
import { callRuntimeLibrary } from "../runtime-functions.ts";
import { copyValue } from "../memory-ops.ts";
import { runRequestSteps } from "./request-steps.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** A dialog's request record: native/solder-library/src/dialog_record.rs, its fields up to `NODE`. */
export const DIALOG_RECORD_BYTES = 28;

/**
 * Automatic error handling (DT-043): when the error out in `errorOut` (a local holding the cluster's address) carries
 * an error, the node `nodeIndex` of `automaticos` shows its dialog, and Stop ends the Run.
 */
export function automaticErrorDialog(node: Pick<NodeEmission, "temporal" | "bufer" | "stopsRuns">, errorOut: number, nodeIndex: number): Instruction[] {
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

/** What the General Error Handler has and the Simple one has not, by the catalog's index of the General one's inputs: what each is without it. */
interface HandlerInputs {
  errorIn: Instruction[];
  code: Instruction[];
  source: Instruction[];
  dialogType: Instruction[];
  exception?: { action: Instruction[]; code: Instruction[]; source: Instruction[] };
  user?: { codes: Instruction[]; descriptions: Instruction[] };
  showsLink?: Instruction[];
}

const NOTHING = [i32Const(0)];

/** An error handler (DT-043, DT-159): its outputs error?, code out, source out, message and error out, left on the stack in the order of `outputs`. */
function errorHandler(node: NodeEmission, { errorIn, code, source, dialogType, exception, user, showsLink }: HandlerInputs, outputs: ("isError" | "code" | "source" | "message" | "error")[]): Instruction[] {
  const [errorOut, sourceOut, message] = [node.bufer(ERROR_FIELDS.tam), node.celda(), node.celda()];
  const values = {
    isError: [i32Const(errorOut), ins("i32.load", ERROR_FIELDS.status)],
    code: [i32Const(errorOut), ins("i32.load", ERROR_FIELDS.code)],
    source: [i32Const(sourceOut)], message: [i32Const(message)], error: [i32Const(errorOut)],
  };
  return [
    ...runRequestSteps(node, {
      prefix: "error_handler",
      importName: "dialog_request",
      record: node.bufer(DIALOG_RECORD_BYTES),
      beginArguments: [
        ...errorIn, ...code, ...source, ...dialogType, ...(exception?.action ?? NOTHING), ...(exception?.code ?? NOTHING), ...(exception?.source ?? NOTHING),
        ...(user?.codes ?? NOTHING), ...(user?.descriptions ?? NOTHING), ...(showsLink ?? [i32Const(1)]), i32Const(errorOut), i32Const(sourceOut), i32Const(message),
      ],
    }),
    ...outputs.flatMap((output) => values[output]),
  ];
}

/** The Simple Error Handler: its inputs are error code (0), error source (1), type of dialog (2) and error in (3). */
export const simpleErrorHandler = (node: NodeEmission): Instruction[] =>
  errorHandler(node, { errorIn: node.entrada(3), code: node.entrada(0), source: node.entrada(1), dialogType: node.entrada(2) }, ["isError", "code", "source", "error", "message"]);

/** The General Error Handler, its inputs from the top as LabVIEW's context help lists them. */
export function generalErrorHandler(node: NodeEmission): Instruction[] {
  const [descriptions, codes, code, source, showsLink, dialogType, errorIn, action, exceptionCode, exceptionSource] = Array.from({ length: 10 }, (_, index) => node.entrada(index));
  return errorHandler(
    node,
    { errorIn, code, source, dialogType, exception: { action, code: exceptionCode, source: exceptionSource }, user: { codes, descriptions }, showsLink },
    ["isError", "code", "source", "message", "error"],
  );
}

/** Find First Error: its inputs are error codes (0), error in (1) and source messages (2). */
export function findFirstError(node: NodeEmission): Instruction[] {
  const errorOut = node.bufer(ERROR_FIELDS.tam);
  return [
    i32Const(errorOut), ...node.entrada(0), ...node.entrada(1), ...node.entrada(2), callRuntimeLibrary("find_first_error"),
    i32Const(errorOut), ins("i32.load", ERROR_FIELDS.status), i32Const(errorOut),
  ];
}

/** The error of `code`, an error when `status` is not 0, whose source says where the node is and carries `reason` and the call chain. */
export const errorOfCode = (node: NodeEmission, errorOut: number, { status, code, reason, withChain }: Record<"status" | "code" | "reason" | "withChain", Instruction[]>): Instruction[] =>
  [i32Const(errorOut), ...status, ...code, ...reason, ...withChain, i32Const(node.chainIndex), callRuntimeLibrary("error_of_code")];

/**
 * Error Cluster From Error Code: is warning? (0), show call chain? (1), error code (2), error message (3) and error in (4). An error that
 * comes in passes (`pasa-error`), and so does what comes in with code 0 or, when the new one is a warning, a warning (measured).
 */
export function errorClusterFromErrorCode(node: NodeEmission): Instruction[] {
  const errorOut = node.bufer(ERROR_FIELDS.tam);
  const [incoming, code, isWarning] = [node.temporal("i32"), node.temporal("i32"), node.temporal("i32")];
  const read = (local: number) => ins("local.get", local);
  return [
    ...node.entrada(4), ins("local.set", incoming), ...node.entrada(2), ins("local.set", code), ...node.entrada(0), ins("local.set", isWarning),
    read(code), ins("i32.eqz"), read(isWarning), read(incoming), ins("i32.load", ERROR_FIELDS.code), i32Const(0), ins("i32.ne"), ins("i32.and"), ins("i32.or"),
    ins("if"), ...copyValue(ERROR, [read(incoming)], errorOut, node.temporal),
    ins("else"), ...errorOfCode(node, errorOut, { status: [read(isWarning), ins("i32.eqz")], code: [read(code)], reason: node.entrada(3), withChain: node.entrada(1) }), ins("end"),
    i32Const(errorOut),
  ];
}

/** Clear Errors: specific error code to clear (0) and error in (1). With code 0 everything is cleared, and none was the specific one (measured). */
export function clearErrors(node: NodeEmission): Instruction[] {
  const errorOut = node.bufer(ERROR_FIELDS.tam);
  const [incoming, wanted, isTheOne] = [node.temporal("i32"), node.temporal("i32"), node.temporal("i32")];
  const read = (local: number) => ins("local.get", local);
  return [
    ...node.entrada(0), ins("local.set", wanted), ...node.entrada(1), ins("local.set", incoming),
    read(wanted), i32Const(0), ins("i32.ne"), read(incoming), ins("i32.load", ERROR_FIELDS.code), read(wanted), ins("i32.eq"), ins("i32.and"), ins("local.set", isTheOne),
    read(isTheOne), read(wanted), ins("i32.eqz"), ins("i32.or"),
    ins("if"), ...copyValue(ERROR, [i32Const(node.clusterConstante(ERROR, {}))], errorOut, node.temporal),
    ins("else"), ...copyValue(ERROR, [read(incoming)], errorOut, node.temporal), ins("end"),
    read(isTheOne), i32Const(errorOut),
  ];
}

/** Merge Errors: the first error from the top, then the first warning; with neither, the first input as it is (measured). */
export function mergeErrors(node: NodeEmission): Instruction[] {
  const count = node.cat.puertos(node.nodo).in.length;
  if (Array.from({ length: count }, (_, index) => node.tIn(index)).some(esArray)) return mergeErrorsAndArrays(node, count);
  const inputs = Array.from({ length: count }, () => node.temporal("i32"));
  const [merged, isFound] = [node.temporal("i32"), node.temporal("i32")];
  const read = (local: number) => ins("local.get", local);
  const takes = (input: number, field: number): Instruction[] => [
    read(isFound), ins("i32.eqz"), read(input), ins("i32.load", field), i32Const(0), ins("i32.ne"), ins("i32.and"),
    ins("if"), read(input), ins("local.set", merged), i32Const(1), ins("local.set", isFound), ins("end"),
  ];
  return [
    ...inputs.flatMap((input, index) => [...node.entrada(index), ins("local.set", input)]),
    read(inputs[0]), ins("local.set", merged), i32Const(0), ins("local.set", isFound),
    ...[ERROR_FIELDS.status, ERROR_FIELDS.code].flatMap((field) => inputs.flatMap((input) => takes(input, field))),
    read(merged),
  ];
}

/** The same with an array of errors in some input, which the runtime library goes over. */
function mergeErrorsAndArrays(node: NodeEmission, count: number): Instruction[] {
  const [errorOut, table] = [node.bufer(ERROR_FIELDS.tam), node.bufer(count * 8)];
  const rows = Array.from({ length: count }, (_, index) => [
    i32Const(table + index * 8), ...node.entrada(index), ins("i32.store", 0), i32Const(table + index * 8), i32Const(esArray(node.tIn(index)) ? 1 : 0), ins("i32.store", 4),
  ]);
  return [...rows.flat(), i32Const(errorOut), i32Const(table), i32Const(count), i32Const(ERROR_FIELDS.tam), callRuntimeLibrary("merge_errors"), i32Const(errorOut)];
}
