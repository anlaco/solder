// Run Continuously (DT-160) on both engines, as the run process has them: each round is a new Run (Is Value Changed says TRUE again) and an
// uninitialized shift register goes on from the round before (measured in LabVIEW 2026 Q3 for Linux, reports/2026-12-25-errors-and-run.md).

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar, runnableOVI } from "../../core/compiler/compiler.ts";
import { registerEngine } from "../../core/runtime/engine-interface.mjs";
import { createRunService } from "../../core/runtime/run-service.mjs";
import { createSessionThreadConnection } from "../../editor/electron/session-thread-connection.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

process.env.SOLDER_ENGINE_MEMORY = "calls";
let lastSession = 7000;
const connections = [];
for (const engine of ["v8", "wasmtime"]) {
  registerEngine(`continuous-${engine}`, async () => {
    connections.push(createSessionThreadConnection({ engine, session: ++lastSession }));
    return connections.at(-1);
  });
}
after(() => connections.forEach((connection) => connection.kill()));

const ROUNDS = 20;
const PATIENCE_MS = 20_000;

/** A loop of one turn whose shift register, with nothing wired into it from outside, counts the rounds, and whether a constant is new in each. */
const countingRounds = () => buildOVI(CAT, (b) => {
  b.loop("w", "while-loop");
  b.shiftRegister("count", "w");
  b.node("more", "increment", null, "w");
  b.node("rounds", "indicator", null, "w");
  b.node("yes", "bool-const", { value: true }, "w");
  b.wire("count.left.value", "more.x");
  b.wire("more.result", "count.right.value");
  b.wire("more.result", "rounds.value");
  b.wire("yes.result", "w:stop.stop");
  b.node("same", "num-const", { type: "i32", value: 7 });
  b.node("changed", "is-value-changed");
  b.node("isNew", "bool-indicator");
  b.wire("same.result", "changed.value");
  b.wire("changed.result", "isNew.value");
});

for (const engine of ["v8", "wasmtime"]) {
  test(`on ${engine}, each round is a new Run and keeps an uninitialized shift register`, async () => {
    const { g, id } = countingRounds();
    const compiled = compilar(g, CAT);
    assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
    const service = createRunService({ engineName: `continuous-${engine}` });
    const [counts, news] = [[], []];
    let markEnded;
    const ended = new Promise((resolve) => (markEnded = resolve));
    const holder = service.open(engine, { onEvent(message) {
      const written = message.escritos ?? {};
      if (id.rounds in written) counts.push(written[id.rounds]);
      if (id.isNew in written) news.push(written[id.isNew]);
      if (counts.at(-1) >= ROUNDS) holder.stopContinuing();
      if (message.fin) markEnded(message);
    } });
    const tooLong = setTimeout(() => markEnded({ error: `only ${counts.length} rounds in ${PATIENCE_MS} ms` }), PATIENCE_MS);
    await holder.run({ compilado: runnableOVI(compiled), valores: {}, separador: ".", continuous: true });
    assert.deepEqual(await ended, { fin: true });
    clearTimeout(tooLong);
    assert.deepEqual(counts, counts.map((_, index) => index + 1), "it goes on from the round before");
    assert.deepEqual(news, counts.map(() => true), "the first call of each round");
    await service.closeAll();
  });
}
