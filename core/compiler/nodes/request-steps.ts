// The steps of a function computed inside the module between requests to its host (DT-125, DT-128): the runtime
// library's `<prefix>_begin(record, …)` keeps the node's inputs in its request record and runs the first step; while a
// step answers that a request waits, the clump parks on the host's import, which answers it into the record, and then
// runs `<prefix>_step(record)`. The file functions park on `io.file_request`, the VISA functions on `io.visa_request`.

import { importIndex } from "../host-imports.ts";
import { i32Const, ins } from "../instructions.ts";
import { callRuntimeLibrary } from "../runtime-functions.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** The steps to run: the library functions' prefix, the import they park on, the request record and the begin's arguments. */
export interface RequestSteps {
  prefix: string;
  importName: string;
  record: number;
  beginArguments: Instruction[];
}

/**
 * The code that runs `prefix`'s steps over the request record at `record` until they are done: `beginArguments` is the
 * code that leaves the begin function's arguments after the record, and `importName` the host's import it parks on.
 */
export function runRequestSteps(node: NodeEmission, { prefix, importName, record, beginArguments }: RequestSteps): Instruction[] {
  const waits = node.temporal("i32");
  return [
    i32Const(record), ...beginArguments, callRuntimeLibrary(`${prefix}_begin`), ins("local.set", waits),
    ins("block"), ins("loop"),
    ins("local.get", waits), ins("i32.eqz"), ins("br_if", 1),
    i32Const(record), ins("call", importIndex(importName)), ins("drop"),
    i32Const(record), callRuntimeLibrary(`${prefix}_step`), ins("local.set", waits),
    ins("br", 0), ins("end"), ins("end"),
  ];
}
