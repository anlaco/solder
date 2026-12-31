// Whose turn it is on the pool (core/compiler/scheduler-deques.ts, `take_in_turn`, DT-183). The orders in which the threads can meet are
// scheduler-model.test.mjs's; this is what no order may do: leave a clump without its turn for ever.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const THREADS = 2;
const LONGEST_RUN_MS = 20_000;
const TURNS = 2_000_000; // of the loop that ends: enough for it to give up its turn many times
const pool = createNodePool(THREADS);
after(() => pool.close());

/** A While Loop for each thread that never waits and reads the local of `stop`, and between them the loop that writes it at its last turn. */
const loopsThatNeverWait = () =>
  buildOVI(CAT, (b) => {
    b.node("stop", "bool-control", { value: false });
    const local = (name, write, loop) => b.node(name, "local-variable", { link: b.nodeName("stop"), write }, loop);
    const greedy = (loop) => {
      b.loop(loop, "while-loop");
      local(`${loop} reads`, false, loop);
      b.wire(`${loop} reads.value`, `${loop}:stop.stop`);
    };
    greedy("first");
    b.loop("last", "while-loop");
    b.node("end", "const", { value: TURNS, type: "i32" }, "last");
    b.node("ends", "equal", null, "last");
    b.wire("last:i.i", "ends.x");
    b.wire("end.result", "ends.y");
    b.wire("ends.result", "last:stop.stop");
    local("last writes", true, "last");
    b.wire("ends.result", "last writes.value");
    greedy("second");
  });

test("a loop has its turn beside as many loops that never wait as there are threads", async () => {
  // Each thread took back the loop that had just given up its turn, the newest of its deque: the Run never ended, in every beta since 0.10.0.
  const compiled = compilar(loopsThatNeverWait().g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  await ejecutar(compiled, {}, { poolPorts: pool.connect(), senal: AbortSignal.timeout(LONGEST_RUN_MS) });
});
