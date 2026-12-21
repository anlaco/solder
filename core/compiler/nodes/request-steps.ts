// The steps of a function computed inside the module between requests to its host (DT-125, DT-128): the runtime
// library's `<prefix>_begin(record, …)` keeps the node's inputs in its request record and runs the first step; while a
// step answers that a request waits, the clump parks on the host's import, which answers it into the record, and then
// runs `<prefix>_step(record)`. A step answers 0 when it is done, 1 when a request to the disk or the instrument waits
// and 2 when a question to the user does (DT-142 §2): the file functions park on `io.file_request` and
// `io.file_dialog_request`, the VISA functions on `io.visa_request`, the error dialogs on `io.dialog_request` (DT-141).

import { importIndex } from "../host-imports.ts";
import { i32Const, ins } from "../instructions.ts";
import { callRuntimeLibrary } from "../runtime-functions.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** What a step answers when a question to the user waits (file_record.rs `USER_WAITS`). */
const USER_WAITS = 2;

/**
 * The steps to run: the library functions' prefix, the import they park on (and the one for the user's questions, for
 * functions that ask them), the request record and the begin's arguments.
 */
export interface RequestSteps {
  prefix: string;
  importName: string;
  userImportName?: string;
  record: number;
  beginArguments: Instruction[];
}

/**
 * The code that runs `prefix`'s steps over the request record at `record` until they are done: `beginArguments` is the
 * code that leaves the begin function's arguments after the record, and `importName` the host's import it parks on.
 */
export function runRequestSteps(node: Pick<NodeEmission, "temporal">, { prefix, importName, userImportName, record, beginArguments }: RequestSteps): Instruction[] {
  const waits = node.temporal("i32");
  return [
    i32Const(record), ...beginArguments, callRuntimeLibrary(`${prefix}_begin`), ins("local.set", waits),
    ins("block"), ins("loop"),
    ins("local.get", waits), ins("i32.eqz"), ins("br_if", 1),
    ...askTheHost(record, waits, importName, userImportName),
    i32Const(record), callRuntimeLibrary(`${prefix}_step`), ins("local.set", waits),
    ins("br", 0), ins("end"), ins("end"),
  ];
}

/** Calls the import the step waits for: the user's when it answered USER_WAITS and the function has one, else the other. */
function askTheHost(record: number, waits: number, importName: string, userImportName: string | undefined): Instruction[] {
  const call = (name: string) => [i32Const(record), ins("call", importIndex(name)), ins("drop")];
  if (!userImportName) return call(importName);
  return [ins("local.get", waits), i32Const(USER_WAITS), ins("i32.eq"), ins("if"), ...call(userImportName), ins("else"), ...call(importName), ins("end")];
}
