// A loop's budget of iterations (DT-041), two functions of the scheduler (pool-scheduler.ts): a loop yields its turn
// every ~8 ms, and its budget is adjusted so that it calls `yield_point` every ~1 ms. On the real host the real clock
// times it; on the virtual host each clump's own time, counted in the iterations it ran, so that where a loop yields is
// the same in every run, whatever the computer was doing (DT-124).

import { ins, localGet } from "./instructions.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import type { Instruction, ValueType } from "./wasm-encoder.ts";

/** What the loop budget's functions need of the scheduler (see loopBudgetFunctions). */
export interface LoopBudgetTools {
  fn(name: string, params: ValueType[], results: ValueType[], locals: ValueType[], body: Instruction[]): RuntimeFunction;
  call(name: string): Instruction;
  clumpFields: { lastBudgetCall: number; lastYield: number; iterations: number };
  currentRecord: Instruction[];
  abortRequested: Instruction[];
  onVirtualHost: Instruction[];
  parkToYield: Instruction[];
}

const YIELD_EVERY_MS = 8;
const MOST_ITERATIONS = 1 << 24;
const SHORTEST_ELAPSED_MS = 0.001;
/** On the virtual host each iteration counts as this much computing: a budget of ~1000 iterations a call. */
const VIRTUAL_ITERATION_MS = 0.001;

const set = (local: number) => ins("local.set", local);
const ifThen = (condition: Instruction[], body: Instruction[]): Instruction[] => [...condition, ins("if"), ...body, ins("end")];

/**
 * `budget_clock` and `yield_point`. `fn` makes a function, `call` calls one by name; `clumpFields` are the offsets of a
 * clump's record; `currentRecord` leaves the calling clump's record, `abortRequested` the abort flag, `onVirtualHost` 1
 * on the virtual host; `parkToYield` parks the calling clump to yield.
 */
export function loopBudgetFunctions({ fn, call, clumpFields, currentRecord, abortRequested, onVirtualHost, parkToYield }: LoopBudgetTools): RuntimeFunction[] {
  const { lastBudgetCall, lastYield, iterations } = clumpFields;
  return [
    // budget_clock(record, iterations) → the clock of the budget: the real one, or on the virtual host the clump's own
    // time, `iterations` more than at its last call.
    fn("budget_clock", ["i32", "i32"], ["f64"], [], [
      ...ifThen(onVirtualHost, [localGet(0), ins("f64.load", lastBudgetCall), localGet(1), ins("f64.convert_i32_s"), ins("f64.const", VIRTUAL_ITERATION_MS), ins("f64.mul"), ins("f64.add"), ins("return")]),
      call("reloj_real"),
    ]),
    // yield_point() → the next budget of iterations of a loop; parks to yield every ~8 ms, or when the Run is aborted.
    fn("yield_point", [], ["i32"], ["i32", "f64", "f64", "i32"], [
      ...currentRecord, set(0),
      localGet(0), localGet(0), ins("i32.load", iterations), call("budget_clock"), set(1),
      localGet(1), localGet(0), ins("f64.load", lastBudgetCall), ins("f64.sub"), ins("f64.const", SHORTEST_ELAPSED_MS), ins("f64.max"), set(2),
      // Math.round of the iterations that fit in one millisecond, between 1 and MOST_ITERATIONS.
      localGet(0), ins("i32.load", iterations), ins("f64.convert_i32_s"), localGet(2), ins("f64.div"), ins("f64.const", 0.5), ins("f64.add"), ins("f64.floor"),
      ins("f64.const", MOST_ITERATIONS), ins("f64.min"), ins("f64.const", 1), ins("f64.max"), ins("i32.trunc_sat_f64_s"), set(3),
      localGet(0), localGet(3), ins("i32.store", iterations),
      localGet(0), localGet(1), ins("f64.store", lastBudgetCall),
      ...ifThen([...abortRequested, ins("i32.eqz"), localGet(1), localGet(0), ins("f64.load", lastYield), ins("f64.sub"), ins("f64.const", YIELD_EVERY_MS), ins("f64.lt"), ins("i32.and")], [localGet(3), ins("return")]),
      ...parkToYield,
    ]),
  ];
}
