// Races of the scheduler that runs on several threads (core/compiler/pool-scheduler.ts), pinned in the code it emits: each was a window of a
// few instructions, that a Run on the pool hits once in thousands of times and a test of a Run would hit only under load.

import assert from "node:assert/strict";
import { test } from "node:test";

import { SCHEDULER } from "../../core/compiler/memory-map.ts";
import { RUNTIME_FUNCTIONS } from "../../core/compiler/runtime-functions.ts";
import { CLUMP, HEADER } from "../../core/compiler/scheduler-layout.ts";

const codeOf = (name) => RUNTIME_FUNCTIONS.find(({ nombre }) => nombre === name).cuerpo;

test("the count of the clumps alive is changed in one step, since several threads start groups at once", () => {
  // A count lost hides a deadlock: `stuck` takes 0 alive for a Run that ends.
  const address = SCHEDULER + HEADER.liveClumps;
  const storing = RUNTIME_FUNCTIONS.filter(({ cuerpo }) => cuerpo.some(({ op, arg }) => op === "i32.atomic.store" && arg === address)).map(({ nombre }) => nombre);
  assert.deepEqual(storing, ["prepare_run"]); // where no other thread is running yet
});

test("why a clump parked is read before it is parked, since another thread may then wake it, run it and see it park again", () => {
  // Read after, a clump that had waited for a subOVI and by then waited for the turn of another was put in that one's queue twice, and
  // those behind it were lost: "The OVI can no longer go on". Found on 2026-12-31; with the window made longer, every Run ended so.
  const code = codeOf("after_park");
  const parks = code.findIndex(({ op }) => op === "i32.atomic.rmw.cmpxchg");
  const reads = code.findIndex(({ op, arg }) => op === "i32.load" && arg === CLUMP.parkKind);
  assert.ok(reads >= 0 && reads < parks);
});
