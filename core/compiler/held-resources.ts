// What a clump takes and gives back, said to the scheduler in a program that can stop a run (DT-189): a clump that Abort OVI ends gives back what it
// had (scheduler-scopes.ts). In any other program nothing is emitted.

import { i32Const, ins } from "./instructions.ts";
import { callRuntimeLibrary, callScheduler } from "./runtime-functions.ts";
import { HELD, HELD_BYTES, HELD_KIND } from "./scheduler-scopes.ts";
import type { ModuleState } from "./compiler-shapes.ts";
import type { Instruction } from "./wasm-encoder.ts";

/** What is said when something is taken, and when it is given back; `changed` says another value of one of its words, known later. */
export interface Holding {
  taken: Instruction[];
  letGo: Instruction[];
  changed(word: number, value: Instruction[]): Instruction[];
}

const NOTHING: Holding = { taken: [], letGo: [], changed: () => [] };
const WORDS = [HELD.first, HELD.second, HELD.third];

/** What `places` makes room in knows whether the program stops runs: a module, or a node's emission. */
export interface PlacesOfHeld {
  bufer: ModuleState["bufer"];
  stopsRuns: boolean;
}

/** One place of the program that takes something of `kind`, which its `words` say. */
export function holding({ bufer, stopsRuns }: PlacesOfHeld, kind: number, words: Instruction[][]): Holding {
  if (!stopsRuns) return NOTHING;
  const record = bufer(HELD_BYTES);
  const stored = (offset: number, value: Instruction[]): Instruction[] => [i32Const(record), ...value, ins("i32.store", offset)];
  return {
    taken: [...stored(HELD.kind, [i32Const(kind)]), ...words.flatMap((value, index) => stored(WORDS[index], value)), i32Const(record), callScheduler("hold")],
    letGo: [i32Const(record), callScheduler("let_go")],
    changed: stored,
  };
}

/** The body of the scheduler's `give_back_held(kind, first, second, third)` in a program that stops runs: what the runtime library gives back. */
export function giveBackBody({ hasEvents }: { hasEvents: boolean }): Instruction[] {
  const [KIND, FIRST, SECOND, THIRD] = [0, 1, 2, 3].map((local) => ins("local.get", local));
  const whenKind = (kind: number, body: Instruction[]) => [KIND, i32Const(kind), ins("i32.eq"), ins("if"), ...body, ins("end")];
  return [
    ...whenKind(HELD_KIND.call, [FIRST, SECOND, THIRD, callRuntimeLibrary("ovi_reference_aborted")]),
    ...whenKind(HELD_KIND.owner, [FIRST, callRuntimeLibrary("run_owner_released")]),
    ...(hasEvents ? whenKind(HELD_KIND.event, [FIRST, callRuntimeLibrary("event_end")]) : []),
  ];
}
