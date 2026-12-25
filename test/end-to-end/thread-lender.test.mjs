// The threads that the run process lends to its Runs (thread-lender.mjs): an OVI that does not run holds none. When each open OVI kept a pool of its own, the fifth one that ran left
// the editor's engine with no memory.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar, runnableOVI } from "../../core/compiler/compiler.ts";
import { createEngine, registerEngine } from "../../core/runtime/engine-interface.mjs";
import { createThreadLender, threadsFor } from "../../core/runtime/thread-lender.mjs";
import { createSessionThreadConnection, runThreads } from "../../editor/electron/session-thread-connection.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

let lastSession = 7000;
registerEngine("wasmtime", () => createSessionThreadConnection({ engine: "wasmtime", session: ++lastSession }));

const trivial = () =>
  buildOVI(CAT, (b) => {
    b.node("five", "const", { value: 5 });
    b.node("shown", "indicator");
    b.wire("five.result", "shown.value");
  });
/** A loop that never parks: only the abort of last resort ends it. */
const endless = () =>
  buildOVI(CAT, (b) => {
    b.loop("w", "while-loop");
    b.node("no", "bool-const", { value: false }, "w");
    b.node("turns", "indicator", null, "w");
    b.wire("no.result", "w:stop.stop");
    b.wire("w:i.i", "turns.value");
  });

/** Runs `ovi` on `engine` and gives what its Run ended with; `during` is called once it shows something. */
const runOn = (engine, ovi, during = () => {}) =>
  new Promise((resolve) => {
    let isShown = false;
    engine.attach((message) => {
      if (message.escritos && !isShown) {
        isShown = true;
        during();
      }
      if (message.fin) resolve(message);
    });
    engine.run({ clave: "lent", compilado: runnableOVI(compilar(ovi.g, CAT)), valores: {}, separador: "." });
  });

async function until(condition) {
  while (!condition()) await new Promise((resolve) => setTimeout(resolve, 5));
}

test("OVIs that stay open after they run share the threads of the first", { timeout: 60_000 }, async () => {
  const engines = [];
  const used = threadsFor(runnableOVI(compilar(trivial().g, CAT)));
  for (let opened = 0; opened < 6; opened++) {
    const engine = await createEngine("wasmtime");
    engines.push(engine);
    assert.deepEqual(await runOn(engine, trivial()), { fin: true });
    await until(() => runThreads().idle === runThreads().alive);
    assert.equal(runThreads().alive, used);
  }
  for (const engine of engines) await engine.dispose();
});

test("the threads of a Run that had to be killed do not stay behind, and the next Run has its own", { timeout: 60_000 }, async () => {
  const engine = await createEngine("wasmtime");
  const ended = await runOn(engine, endless(), () => engine.abort());
  assert.ok(ended.fin);
  await engine.dispose();
  await until(() => runThreads().idle === runThreads().alive);
  const next = await createEngine("wasmtime");
  assert.deepEqual(await runOn(next, trivial()), { fin: true });
  await next.dispose();
});

test("a lender keeps no more idle threads than it is told, and a loan ends the threads that did not come back", { timeout: 60_000 }, async () => {
  const lender = createThreadLender({ mostIdle: 1 });
  const loan = lender.lend(3);
  assert.deepEqual(lender.count(), { alive: 3, idle: 0 });
  loan.end();
  await until(() => lender.count().alive === 0);
  await lender.close();
});

test("a thread whose port is closed without a Run comes back, as those of a Run on the Rust host", { timeout: 60_000 }, async () => {
  const lender = createThreadLender();
  for (const port of lender.lend(2).ports) port.close();
  await until(() => lender.count().idle === 2);
  await lender.close();
});

test("a Run gets as many threads as clumps it has, up to the processors", () => {
  const clumps = (count) => Array.from({ length: count });
  assert.equal(threadsFor({ clumps: clumps(1), planes: [] }, 8), 1);
  assert.equal(threadsFor({ clumps: clumps(2), planes: [clumps(3), clumps(1)] }, 8), 6);
  assert.equal(threadsFor({ clumps: clumps(20), planes: [] }, 8), 8);
});
