// A VISA function waiting for an instrument never holds back the rest of the Run (DT-065 §4, DT-128 §2): on wasmtime the
// engine answers it in Rust and the clump parks until the operation finishes in the Run's queue; on V8 the JavaScript host
// parks it on a promise. Abort ends the Run at once, the wait still pending.
//
// "At once" is counted in what the panel shows, not in milliseconds (rule 6): the instrument never answers, so the Read
// waits for its 2 s timeout, and Abort is pressed once a loop beside it has shown some turns. Had the Read blocked the
// thread, its error out would be shown before those turns.

import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createServer } from "node:net";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ERROR } from "../../core/model/types.mjs";
import { loadSolderIo } from "../../native/solder-io-node/solder-io.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const pool = createNodePool(2);
after(() => pool.close());

/** Turns of the loop that must be shown, after the Read started, before Abort is pressed. */
const TURNS_BEFORE_ABORT = 20;
/** Far more turns than any machine runs before Abort: the loop never ends by itself. */
const LOOP_TURNS = 1_000_000;

/** An instrument that takes connections and never answers. */
async function startSilentInstrument() {
  const connections = new Set();
  const server = createServer((connection) => {
    connections.add(connection);
    connection.on("close", () => connections.delete(connection));
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const stop = () => {
    server.close();
    for (const connection of connections) connection.destroy();
  };
  return { resource: `TCPIP0::127.0.0.1::${server.address().port}::SOCKET`, stop };
}

/** VISA Open → Read 10 bytes, its error out shown; beside it, a loop of Wait (ms) 1 showing its turn. */
const readBesideALoop = (resource) =>
  buildOVI(CAT, (b) => {
    b.node("name", "visa-resource-constant", { value: resource });
    b.node("open", "visa-open");
    b.node("count", "const", { value: 10, type: "u32" });
    b.node("read", "visa-read");
    b.node("readError", "cluster-indicator", { type: ERROR, style: "error-out" });
    b.wire("name.result", "open.resource");
    b.wire("open.resource-out", "read.resource");
    b.wire("open.error-out", "read.error-in");
    b.wire("count.result", "read.byte-count");
    b.wire("read.error-out", "readError.value");
    b.loop("loop", "for-loop");
    b.node("turns", "const", { value: LOOP_TURNS });
    b.wire("turns.result", "loop:N.count");
    b.node("ms", "const", { value: 1 }, "loop");
    b.node("wait", "wait-ms", null, "loop");
    b.wire("ms.result", "wait.ms");
    b.node("shown", "indicator", null, "loop");
    b.wire("loop:i.i", "shown.value");
  });

for (const [where, options] of [["on one thread", () => ({})], ["on a pool", () => ({ poolPorts: pool.connect() })]]) {
  test(`a VISA Read waiting for an instrument holds back no other clump, and Abort ends the Run at once ${where}`, async () => {
    const instrument = await startSilentInstrument();
    try {
      const vi = readBesideALoop(instrument.resource);
      const compiled = compilar(vi.g, CAT);
      assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
      const abort = new AbortController();
      const shown = new Set();
      let lastTurn = 0;
      const watch = (nodeId, value) => {
        if (nodeId === vi.id.readError) shown.add("readError");
        if (nodeId !== vi.id.shown) return;
        lastTurn = value;
        if (value >= TURNS_BEFORE_ABORT) abort.abort();
      };
      const running = ejecutar(compiled, {}, { io: loadSolderIo(), senal: abort.signal, alEscribir: watch, ...options() });
      await assert.rejects(running, (error) => error.abortado);
      assert.ok(lastTurn >= TURNS_BEFORE_ABORT, `the loop went on while the Read waited: turn ${lastTurn}`);
      assert.ok(!shown.has("readError"), "the Read was still waiting when Abort ended the Run");
    } finally {
      instrument.stop();
    }
  });
}
