// The clocks of a Run (DT-116 §10): Tick Count, Wait (ms) and the scheduler's deadlines read the host's clock, on V8
// in JavaScript and on wasmtime in Rust, which learns from the Run's memory which clock that is. `npm test` runs these
// on both engines.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createVirtualHost } from "../../core/runtime/scheduler.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const WAIT_MS = 250;

/** Tick Count into `tick`; a Wait (ms) of WAIT_MS, which gives the clock as it ends, into `waited`. */
const tickAndWait = () =>
  buildOVI(CAT, (b) => {
    b.node("tick-count", "tick-count-ms");
    b.node("tick", "indicator", { type: "u32" });
    b.wire("tick-count.result", "tick.value");
    b.node("milliseconds", "const", { value: WAIT_MS, type: "u32" });
    b.node("wait", "wait-ms");
    b.node("waited", "indicator", { type: "u32" });
    b.wire("milliseconds.result", "wait.ms");
    b.wire("wait.result", "waited.value");
  });

async function run(vi, options) {
  const compiled = compilar(vi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const written = await ejecutar(compiled, {}, options);
  return { tick: written[vi.id.tick], waited: written[vi.id.waited] };
}

// The JavaScript host's one thread; on the Rust host every Run has a pool, whose clock is the epoch's.
test("on one thread's real clock Tick Count is the host's performance.now(), in whole milliseconds", async () => {
  const vi = tickAndWait();
  const before = Math.floor(performance.now());
  const { tick, waited } = await run(vi, { runHost: "javascript" });
  const after = Math.floor(performance.now());
  assert.ok(tick >= before && tick <= after, `${tick} is between ${before} and ${after}`);
  assert.ok(waited >= tick + WAIT_MS && waited <= after, `${waited} is at least ${WAIT_MS} ms after ${tick}, and not after ${after}`);
});

test("on a virtual host Tick Count and Wait (ms) give the virtual time (DT-061 §6)", async () => {
  const start = 5000;
  const host = createVirtualHost({ start });
  assert.deepEqual(await run(tickAndWait(), { host }), { tick: start, waited: start + WAIT_MS });
});
