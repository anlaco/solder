// The run service in the run process (DT-134, amendment of 2026-12-18) with real engines: run-host.mjs under plain
// Node, each window a port of a Node MessageChannel, each engine a session thread (session-thread-connection.mjs),
// one OVI —a While Loop, a Stop control, an indicator— on V8 and on wasmtime. What the fake engines of
// test/core/run-service.test.mjs cannot show: a real Run seen by two windows, the last window closing aborts it and
// leaves no engine thread behind, and a reference keeps it running with no window. The waits are for events, with a
// patience, never for a time (rule 6).

import assert from "node:assert/strict";
import { test } from "node:test";
import { MessageChannel } from "node:worker_threads";

import { compilar, runnableOVI } from "../../core/compiler/compiler.mjs";
import { createRunHost } from "../../editor/electron/run-host.mjs";
import { liveSessionThreads } from "../../editor/electron/session-thread-connection.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

// As the engine interface's contract test: wasmtime's memory reached by calls, as in Electron's sandbox (DT-114).
process.env.SOLDER_ENGINE_MEMORY = "calls";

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

/** How long a test waits for an event before it calls the engine stuck. */
const PATIENCE_MS = 20_000;

/** Waits until `condition()` holds, or fails saying `what` did not happen in time. */
async function waitUntil(condition, what) {
  const giveUpAt = Date.now() + PATIENCE_MS;
  while (!condition()) {
    if (Date.now() > giveUpAt) throw new Error(`${what} did not happen in ${PATIENCE_MS} ms`);
    await new Promise((resolve) => setTimeout(resolve, 5));
  }
}

/**
 * A window holding `key` in `host` over a real message port: `send(message)` speaks to the service, `seen` is what
 * came back, `close()` closes the window's end as a closed or crashed window does.
 */
function openWindow(host, key) {
  const { port1: serviceEnd, port2: windowEnd } = new MessageChannel();
  host.serve(key, {
    post: (message) => serviceEnd.postMessage(message),
    onMessage: (listener) => serviceEnd.on("message", listener),
    onClose: (listener) => serviceEnd.on("close", listener),
  });
  const seen = [];
  windowEnd.on("message", (message) => seen.push(message));
  return { seen, send: (message) => windowEnd.postMessage(message), close: () => windowEnd.close() };
}

/** The values of the indicator `turns` a window saw, in order. */
const turnsSeen = (window, vi) => window.seen.flatMap((message) => (message.escritos && vi.id.turns in message.escritos ? [message.escritos[vi.id.turns]] : []));
const finSeen = (window) => window.seen.find((message) => message.fin);

for (const engineName of ["v8", "wasmtime"]) {
  test(`${engineName}: two windows see one Run; one opened in mid-Run gets it as it stands; Stop ends it for both`, { timeout: 60_000 }, async () => {
    const host = createRunHost({ engineName });
    const vi = loopWithStop();
    const frontPanel = openWindow(host, "Loop.ovi");
    frontPanel.send({ orden: "run", compilado: runnableOVI(compilar(vi.g, CAT)), valores: { [vi.id.stop]: false }, separador: "." });
    await waitUntil(() => turnsSeen(frontPanel, vi).at(-1) > 2, "the loop's first turns");
    const blockDiagram = openWindow(host, "Loop.ovi");
    await waitUntil(() => blockDiagram.seen.length > 0, "the snapshot");
    const { session } = blockDiagram.seen[0];
    assert.equal(session.running, true);
    assert.ok(session.values[vi.id.turns] > 2, "the window opened in mid-Run shows the loop's count, not 0");
    blockDiagram.send({ orden: "control", nodo: vi.id.stop, valor: true });
    await waitUntil(() => finSeen(frontPanel) && finSeen(blockDiagram), "the fin in both windows");
    assert.deepEqual(finSeen(frontPanel), { fin: true }, "it ended by Stop, from the window that did not press Run");
    frontPanel.close();
    blockDiagram.close();
    await waitUntil(() => liveSessionThreads() === 0, "the end of the engine thread");
  });

  test(`${engineName}: closing the last window of a running OVI aborts it, unloads it and leaves no engine thread`, { timeout: 60_000 }, async () => {
    const host = createRunHost({ engineName });
    const vi = loopWithStop();
    const frontPanel = openWindow(host, "Loop.ovi");
    frontPanel.send({ orden: "run", compilado: runnableOVI(compilar(vi.g, CAT)), valores: { [vi.id.stop]: false }, separador: "." });
    await waitUntil(() => turnsSeen(frontPanel, vi).at(-1) > 2, "the loop's first turns");
    assert.equal(liveSessionThreads(), 1);
    frontPanel.close();
    await waitUntil(() => host.service.inMemory().length === 0, "the OVI leaving memory");
    await waitUntil(() => liveSessionThreads() === 0, "the end of the engine thread");
  });

  test(`${engineName}: a reference keeps the Run going with no window, and a window opened later sees it live`, { timeout: 60_000 }, async () => {
    const host = createRunHost({ engineName });
    const vi = loopWithStop();
    const reference = host.service.open("Loop.ovi");
    const first = openWindow(host, "Loop.ovi");
    first.send({ orden: "run", compilado: runnableOVI(compilar(vi.g, CAT)), valores: { [vi.id.stop]: false }, separador: "." });
    await waitUntil(() => turnsSeen(first, vi).at(-1) > 2, "the loop's first turns");
    first.close();
    await waitUntil(() => host.service.inMemory()[0]?.holders === 1, "the window letting go");
    const reopened = openWindow(host, "Loop.ovi");
    await waitUntil(() => reopened.seen.length > 0, "the snapshot");
    const countWhenReopened = reopened.seen[0].session.values[vi.id.turns];
    await waitUntil(() => turnsSeen(reopened, vi).at(-1) > countWhenReopened, "the loop going on, seen live");
    assert.equal(finSeen(reopened), undefined, "it never stopped");
    reference.close();
    reopened.close();
    await waitUntil(() => liveSessionThreads() === 0, "the end of the engine thread");
  });
}
