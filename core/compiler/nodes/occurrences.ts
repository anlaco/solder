// Programming ▸ Synchronization ▸ Occurrences (DT-170 §4): the three functions, computed inside the module by the runtime library
// (native/solder-library/src/occurrence_exports.rs) on the Run's occurrence table. An occurrence carries no data and its functions
// have no error terminals. Which occurrence a Generate gives and what a Wait remembers are in that table, by the address of a
// word of the node's own in each instance of its OVI.

import { callRuntimeLibrary } from "../runtime-functions.ts";
import { i32Const } from "../instructions.ts";
import { beginAndWait, loadWord, word } from "./synchronization-emission.ts";
import type { NodeEmission, NodeEmitter } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

const generateOccurrence = (node: NodeEmission): Instruction[] => [i32Const(word(node)), callRuntimeLibrary("occurrence_generate")];

const setOccurrence = (node: NodeEmission): Instruction[] => [...node.entrada(0), callRuntimeLibrary("occurrence_set")];

/** Wait on Occurrence: inputs ignore previous, occurrence, ms timeout. Its record is the word of `timed out`. */
function waitOnOccurrence(node: NodeEmission): Instruction[] {
  const timedOut = word(node);
  return [
    ...beginAndWait(node, "occurrence_wait", timedOut, [i32Const(timedOut), ...node.entrada(1), ...node.entrada(0), ...node.entrada(2)]),
    ...loadWord(timedOut),
  ];
}

/** The emitters of the occurrence functions, by block, for node-table.ts. */
export const OCCURRENCE_EMITTERS: Record<string, NodeEmitter> = {
  "generate-occurrence": generateOccurrence,
  "set-occurrence": setOccurrence,
  "wait-on-occurrence": waitOnOccurrence,
};
