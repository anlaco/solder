// The contract test of DT-126 §9, through the engine interface of §8 (amendment of 2026-12-13): one OVI —a While
// Loop, a Stop control, an indicator— run through `createEngine` on `v8` and on `wasmtime`, and the same events
// must come out in the same order on both engines. Each connection is a Node worker thread running the editor's
// own run worker (run-worker.mjs), as engine-session.mjs does for wasmtime in the editor (see
// engine-session.test.mjs): session-thread-connection.mjs, the connection the run process uses.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar, runnableOVI } from "../../core/compiler/compiler.ts";
import { createEngine, registerEngine } from "../../core/runtime/engine-interface.mjs";
import { createSessionThreadConnection } from "../../editor/electron/session-thread-connection.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

// Wasmtime's memory reached by calls, as in Electron's sandbox (DT-114).
process.env.SOLDER_ENGINE_MEMORY = "calls";

let lastSession = 5000;
/** Every connection made, so that a test that times out cannot leave its threads running. */
const connections = [];

/**
 * The connection factory of the engine `engine` ("v8" or "wasmtime"): a session thread of engine-session.mjs, which
 * runs run-worker.mjs on that engine with its own pool and Solder's I/O, as the run process does.
 */
const nodeEngineConnection = (engine) => () => {
  const connection = createSessionThreadConnection({ engine, session: ++lastSession });
  connections.push(connection);
  return connection;
};

registerEngine("v8", nodeEngineConnection("v8"));
registerEngine("wasmtime", nodeEngineConnection("wasmtime"));

/** A While Loop that waits 5 ms a turn, shows its "i" and stops on Stop. */
const loopWithStop = () =>
  buildOVI(CAT, (b) => {
    b.loop("w", "while-loop");
    b.node("stop", "bool-control", { style: "stop-button", mechanical: "latch-when-released" }, "w");
    b.node("ms", "const", { value: 5 }, "w");
    b.node("wait", "wait-ms", null, "w");
    b.node("turns", "indicator", null, "w");
    b.wire("ms.result", "wait.ms");
    b.wire("stop.result", "w:stop.stop");
    b.wire("w:i.i", "turns.value");
  });

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** How long the test waits for a Run's events before it calls the engine stuck. */
const RUN_PATIENCE_MS = 20_000;

/** Waits until `condition()` holds, or fails saying `what` did not happen in time. */
async function waitUntil(condition, what) {
  const giveUpAt = Date.now() + RUN_PATIENCE_MS;
  while (!condition()) {
    if (Date.now() > giveUpAt) throw new Error(`${what} did not happen in ${RUN_PATIENCE_MS} ms`);
    await wait(5);
  }
}

/**
 * Runs `vi` through the engine interface on `target`: starts the Run, presses Stop once the loop is visibly
 * running, and gives every event the engine sent, in order.
 */
async function runThroughEngine(target, vi) {
  const engine = await createEngine(target);
  const events = [];
  const detach = engine.attach((message) => events.push(message));
  await engine.run({ clave: "contract", compilado: runnableOVI(compilar(vi.g, CAT)), valores: { [vi.id.stop]: false }, separador: "." });
  const shownTurns = () => events.flatMap((message) => (message.escritos && vi.id.turns in message.escritos ? [message.escritos[vi.id.turns]] : []));
  const ended = () => events.some((message) => message.fin);
  await waitUntil(() => shownTurns().at(-1) > 0 || ended(), `${target}: the loop's first turns`);
  assert.ok(!ended(), `${target}: the Run ended before Stop: ${JSON.stringify(events.at(-1))}`);
  engine.writeControl(vi.id.stop, true);
  await waitUntil(ended, `${target}: the fin after Stop`);
  detach();
  await engine.dispose();
  return events;
}

/** What a message is, without its values: which nodes it carries, and which keys otherwise. */
const signatureOf = (message) => {
  if (message.escritos || message.series || message.controlesEscritos) {
    const key = message.escritos ? "escritos" : message.series ? "series" : "controlesEscritos";
    return `${key}:${Object.keys(message[key]).sort().join(",")}`;
  }
  return JSON.stringify(Object.keys(message).sort());
};

/** The signatures in order, consecutive equals collapsed: how many writes happened may differ, the order may not. */
const signaturesOf = (events) => {
  const all = events.map(signatureOf);
  return all.filter((signature, index) => index === 0 || signature !== all[index - 1]);
};

test("the same OVI through the interface on v8 and on wasmtime gives the same events in the same order", { timeout: 60_000 }, async (t) => {
  t.after(() => connections.forEach((connection) => connection.close()));
  const vi = loopWithStop();
  const onV8 = await runThroughEngine("v8", vi);
  const onWasmtime = await runThroughEngine("wasmtime", vi);
  for (const [engine, events] of [["v8", onV8], ["wasmtime", onWasmtime]]) {
    assert.ok(events.length > 1, `${engine}: the Run sent more than its fin`);
    assert.deepEqual(events.at(-1), { fin: true }, `${engine}: the Run ended by itself, on Stop, not by Abort`);
    assert.equal(events.filter((message) => message.soltar === vi.id.stop).length, 1, `${engine}: the Latch went back to FALSE once`);
    assert.ok(signaturesOf(events)[0].startsWith("escritos:"), `${engine}: the loop's writes came first`);
  }
  assert.deepEqual(signaturesOf(onWasmtime), signaturesOf(onV8), "a difference between the engines is a failing test (DT-126 §9)");
});
