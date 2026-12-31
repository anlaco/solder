// A window's engine session (DT-114 §8), as the editor's engine process runs it: a worker thread with the run worker
// on wasmtime, its memory reached by calls as in Electron. The window's messages go in, the run worker's come out.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Worker } from "node:worker_threads";

import { compilar, runnableOVI } from "../../core/compiler/compiler.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { loadEngineAddon } from "../../native/solder-io-node/solder-io.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

let lastSession = 1000;
const pool = createNodePool(4);

/** A session as the engine process starts one, and the messages it has sent. */
function startSession() {
  const session = ++lastSession;
  const worker = new Worker(new URL("../../editor/electron/engine-session.mjs", import.meta.url), {
    workerData: { session },
    env: { ...process.env, SOLDER_ENGINE_MEMORY: "calls" },
  });
  const sent = [];
  const waiters = [];
  worker.on("message", (message) => {
    sent.push(message);
    for (const waiter of waiters.splice(0)) waiter();
  });
  const until = async (condition) => {
    while (!condition()) await new Promise((resolve) => waiters.push(resolve));
  };
  /** Sends a run message with the ports of its threads, as the run process does. */
  const run = (message) => {
    const poolPorts = pool.connect();
    worker.postMessage({ ...message, poolPorts }, poolPorts);
  };
  return { session, worker, sent, until, run };
}

/** A While Loop that shows its "i" and stops on Stop; with `waits`, it waits 5 ms a turn, else it never parks. */
const loop = ({ waits }) =>
  buildOVI(CAT, (b) => {
    b.loop("w", "while-loop");
    b.node("stop", "bool-control", { style: "stop-button", mechanical: "latch-when-released" }, "w");
    b.node("turns", "indicator", null, "w");
    if (waits) {
      b.node("ms", "const", { value: 5 }, "w");
      b.node("wait", "wait-ms", null, "w");
      b.wire("ms.result", "wait.ms");
    }
    b.wire("stop.result", "w:stop.stop");
    b.wire("w:i.i", "turns.value");
  });

const runMessage = (vi) => ({ orden: "run", clave: "session", compilado: runnableOVI(compilar(vi.g, CAT)), valores: { [vi.id.stop]: false }, separador: "." });
const shownTurns = (sent, vi) => sent.flatMap((message) => (message.escritos && vi.id.turns in message.escritos ? [message.escritos[vi.id.turns]] : []));

test("a Run in an engine session shows its loop, stops on Stop and ends by itself", { timeout: 30_000 }, async () => {
  const { worker, sent, until, run } = startSession();
  const vi = loop({ waits: true });
  run(runMessage(vi));
  await until(() => shownTurns(sent, vi).at(-1) > 0);
  worker.postMessage({ orden: "control", nodo: vi.id.stop, valor: true });
  await until(() => sent.some((message) => message.fin));
  assert.deepEqual(sent.at(-1), { fin: true }, "the Run ended by itself, not by Abort");
  assert.ok(sent.some((message) => message.soltar === vi.id.stop), "and the Latch went back to FALSE");
  await worker.terminate();
});

test("the abort of last resort ends a session whose loop never parks", { timeout: 30_000 }, async () => {
  const { session, worker, sent, until, run } = startSession();
  const vi = loop({ waits: false });
  run(runMessage(vi));
  await until(() => shownTurns(sent, vi).at(-1) > 0);
  // What the engine process does on the window's { orden: "kill" } (editor/electron/io-process.mjs): the clump that
  // never parks traps, and the pool's threads asleep in the scheduler are woken, so the Run ends at once.
  loadEngineAddon().engineKillGroup(session);
  await until(() => sent.some((message) => message.fin));
  assert.match(sent.at(-1).error, /ended by Abort/, "the Run ended, killed, not by itself");
  await worker.terminate();
});

/** A For Loop of 2000 turns that writes Visible = (i mod 500 < 250) to an indicator each turn, with no wait. */
const visibleEveryTurn = () =>
  buildOVI(CAT, (b) => {
    b.node("target", "indicator");
    b.node("count", "const", { value: 2000, type: "i32" });
    b.node("period", "const", { value: 500, type: "i32" });
    b.node("half", "const", { value: 250, type: "i32" });
    b.loop("f", "for-loop");
    b.wire("count.result", "f:N.count");
    b.node("mod", "quotient-remainder", null, "f");
    b.node("shown", "less", null, "f");
    b.node("node", "property-node", { class: "Numeric", link: "indicator_1", rows: [{ property: "Visible", write: true }] }, "f");
    b.wire("f:i.i", "mod.x");
    b.wire("period.result", "mod.y");
    b.wire("mod.remainder", "shown.x");
    b.wire("half.result", "shown.y");
    b.wire("shown.result", "node.row-0");
  });

// DT-127 §2: a loop writing Visible each turn froze the editor's window, which got a change per write.
test("a loop writing Visible every turn hands the window only the flips, never a change per write", { timeout: 30_000 }, async (t) => {
  const { worker, sent, until, run } = startSession();
  const vi = visibleEveryTurn();
  // The session always ends, so a test that times out cannot leave the process running.
  t.after(() => worker.terminate());
  run({ orden: "run", clave: "visible", compilado: runnableOVI(compilar(vi.g, CAT)), valores: {}, separador: "." });
  await until(() => sent.some((message) => message.fin));
  assert.deepEqual(sent.at(-1), { fin: true });
  const changes = sent.flatMap((message) => message.propiedades ?? []);
  assert.ok(changes.length >= 1 && changes.length <= 8, `${changes.length} changes for 2000 writes and 7 flips`);
  assert.deepEqual(changes.at(-1), { nodo: vi.id.target, property: "Visible", value: false }, "the newest state: turn 1999 hides it");
});
