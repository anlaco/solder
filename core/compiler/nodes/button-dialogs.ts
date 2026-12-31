// One and Two Button Dialog (DT-176): the runtime library writes the message and the buttons in the node's record
// (native/solder-library/src/button_dialogs.rs), the clump parks on `io.dialog_request(record)` while the user reads, and
// the host leaves in the record the button pressed (core/runtime/dialog-requests.mjs).

import { i32Const, ins } from "../instructions.ts";
import { runRequestSteps } from "./request-steps.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** Where the host leaves the button pressed, and the record's bytes with one button and with two: native/solder-library/src/dialog_record.rs. */
const BUTTON_PRESSED = 28;
const RECORD_BYTES = { one: 36, two: 40 };
/** The place of the T button, the one on the left. */
const T_BUTTON = 0;

const askTheUser = (node: NodeEmission, prefix: string, record: number, inputs: number): Instruction[] =>
  runRequestSteps(node, { prefix, importName: "dialog_request", record, beginArguments: Array.from({ length: inputs }, (_, index) => node.entrada(index)).flat() });

/** Its inputs are message (0) and button name (1). TRUE whichever way it is closed (measured). */
export const oneButtonDialog = (node: NodeEmission): Instruction[] => [...askTheUser(node, "one_button_dialog", node.bufer(RECORD_BYTES.one), 2), i32Const(1)];

/** Its inputs are message (0), T button name (1) and F button name (2). Closing it is FALSE (measured). */
export function twoButtonDialog(node: NodeEmission): Instruction[] {
  const record = node.bufer(RECORD_BYTES.two);
  return [...askTheUser(node, "two_button_dialog", record, 3), i32Const(record), ins("i32.load", BUTTON_PRESSED), i32Const(T_BUTTON), ins("i32.eq")];
}
