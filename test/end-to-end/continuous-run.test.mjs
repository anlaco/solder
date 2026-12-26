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

/** Two loops of one turn whose shift registers, with nothing wired into them from outside, count the rounds and those where a constant is new. */
const countingRounds = () => buildOVI(CAT, (b) => {
  b.node("same", "num-const", { type: "i32", value: 7 });
  b.node("changed", "is-value-changed");
  b.node("isNew", "boolean-to-0-1");
  b.wire("same.result", "changed.value");
  b.wire("changed.result", "isNew.boolean");
  b.node("one", "const", { value: 1 });
  for (const [name, added] of [["rounds", "one.result"], ["news", "isNew.result"]]) {
    b.loop(`${name}Loop`, "while-loop");
    b.shiftRegister(`${name}Count`, `${name}Loop`);
    b.node(`${name}More`, "add", null, `${name}Loop`);
    b.node(name, "indicator", null, `${name}Loop`);
    b.node(`${name}Yes`, "bool-const", { value: true }, `${name}Loop`);
    b.wire(`${name}Count.left.value`, `${name}More.a`);
    b.wire(added, `${name}More.b`);
    b.wire(`${name}More.result`, `${name}Count.right.value`);
    b.wire(`${name}More.result`, `${name}.value`);
    b.wire(`${name}Yes.result`, `${name}Loop:stop.stop`);
  }
});

for (const engine of ["v8", "wasmtime"]) {
  test(`on ${engine}, each round is a new Run and keeps an uninitialized shift register`, async () => {
    const { g, id } = countingRounds();
    const compiled = compilar(g, CAT);
    assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
    const service = createRunService({ engineName: `continuous-${engine}` });
    const shown = { rounds: [], news: [] };
    let markEnded;
    const ended = new Promise((resolve) => (markEnded = resolve));
    const holder = service.open(engine, { onEvent(message) {
      for (const [name, values] of Object.entries(shown)) if (id[name] in (message.escritos ?? {})) values.push(message.escritos[id[name]]);
      if (shown.rounds.at(-1) >= ROUNDS) holder.stopContinuing();
      if (message.fin) markEnded(message);
    } });
    const tooLong = setTimeout(() => markEnded({ error: `only ${shown.rounds.at(-1)} rounds in ${PATIENCE_MS} ms` }), PATIENCE_MS);
    await holder.run({ compilado: runnableOVI(compiled), valores: {}, separador: ".", continuous: true });
    assert.deepEqual(await ended, { fin: true });
    clearTimeout(tooLong);
    // The panel shows some of the rounds, at its own pace, and always the last one.
    assert.deepEqual(shown.rounds, shown.rounds.toSorted((one, other) => one - other), "it goes on from the round before");
    assert.ok(shown.rounds.at(-1) >= ROUNDS);
    assert.equal(shown.news.at(-1), shown.rounds.at(-1), "the first call of each round");
    await service.closeAll();
  });
}
