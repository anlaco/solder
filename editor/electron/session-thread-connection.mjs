// An engine connection of DT-126 §8 over a session thread (DT-114 §8): a worker thread of this process running
// engine-session.mjs, which runs the editor's own run worker (run-worker.mjs) on the engine it is given, "v8" or
// "wasmtime", with its own pool and Solder's I/O. The run process (DT-134's amendment of 2026-12-18) reaches both
// engines this way; it was written twice before, in io-process.mjs and in the engine interface's contract test.
//
// The connection's kill is the engine's hard stop: on wasmtime every Run of the session's group traps (DT-114 §5)
// and the thread ends; on V8 the thread is terminated.

import { Worker } from "node:worker_threads";

import { loadEngineAddon } from "../../native/solder-io-node/solder-io.mjs";

const SESSION_SCRIPT = new URL("./engine-session.mjs", import.meta.url);

/** The session threads that have not ended yet: what the hand trial counts (DT-134, "How it is verified"). */
const liveThreads = new Set();

/** How many session threads of this process are still alive. */
export const liveSessionThreads = () => liveThreads.size;

/**
 * A connection to a new session thread on `engine`, named `session` (the group its memories join, DT-114 §5).
 * `environment`, when given, is the thread's environment instead of this process's.
 */
export function createSessionThreadConnection({ engine, session, environment }) {
  const worker = new Worker(SESSION_SCRIPT, { workerData: { session, engine }, ...(environment ? { env: environment } : {}) });
  liveThreads.add(worker);
  let closed = false;

  const connection = {
    get closed() {
      return closed;
    },
    onmessage: null,
    send: (message) => {
      if (!closed) worker.postMessage(message);
    },
    kill: () => {
      if (closed) return;
      closed = true;
      if (engine === "wasmtime") loadEngineAddon().engineKillGroup(session);
      worker.terminate();
    },
    close: () => {
      if (closed) return;
      closed = true;
      worker.terminate();
    },
  };

  worker.on("message", (data) => connection.onmessage?.({ data }));
  // A thread that dies (a missing addon, an engine fault) ends the Run with its reason instead of leaving it waiting.
  worker.on("error", (error) => {
    closed = true;
    connection.onmessage?.({ data: { fin: true, error: `The engine stopped: ${error.message}` } });
  });
  worker.on("exit", () => {
    liveThreads.delete(worker);
    closed = true;
  });
  return connection;
}
