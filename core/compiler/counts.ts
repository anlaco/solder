// The counts of the values that are shared instead of copied (DT-147, amendment of 2026-12-23 §3): a counted block has in its
// first word how many places keep it. Whoever keeps it adds one and whoever lets it go takes one; the one that takes the last
// frees it. Several threads do so at once, so each is one atomic instruction. The runtime library imports these
// (native/solder-library/src/counted.rs), since it is built without WebAssembly's atomics.

import { ins } from "./instructions.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import type { Instruction } from "./wasm-encoder.ts";

const ADDRESS = 0;
const address = ins("local.get", ADDRESS);
const ONE = ins("i32.const", 1);

const countFunction = (nombre: string, results: RuntimeFunction["results"], cuerpo: Instruction[]): RuntimeFunction => ({ nombre, params: ["i32"], results, locales: [], cuerpo });

export const COUNT_FUNCTIONS: readonly RuntimeFunction[] = [
  // retain(address): one more keeps the block.
  countFunction("retain", [], [address, ONE, ins("i32.atomic.rmw.add"), ins("drop")]),
  // release(address) → 1 when it was the last that kept it, and so has to free it.
  countFunction("release", ["i32"], [address, ONE, ins("i32.atomic.rmw.sub"), ONE, ins("i32.eq")]),
  // count_of(address) → how many keep it now; 1 is certain, since only the one that asks could add another.
  countFunction("count_of", ["i32"], [address, ins("i32.atomic.load")]),
];
