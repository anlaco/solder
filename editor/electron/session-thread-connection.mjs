// An engine connection of DT-126 §8 over a session thread (DT-114 §8): a worker thread of this process running
// engine-session.mjs, which runs the editor's own run worker (run-worker.mjs) on the engine it is given, "v8" or
// "wasmtime", with Solder's I/O; this process lends it the threads of each Run. The run process (DT-134's amendment of 2026-12-18) reaches both
// engines this way; it was written twice before, in io-process.mjs and in the engine interface's contract test.
//
// The connection's kill is the engine's hard stop: on wasmtime every Run of the session's group traps (DT-114 §5)
// and the thread ends; on V8 the thread is terminated.

import { Worker } from "node:worker_threads";

import { createThreadLender, threadsFor } from "../../core/runtime/thread-lender.mjs";
import { loadEngineAddon } from "../../native/solder-io-node/solder-io.mjs";

const SESSION_SCRIPT = new URL("./engine-session.mjs", import.meta.url);

/** The session threads that have not ended yet: what the hand trial counts (DT-134, "How it is verified"). */
const liveThreads = new Set();

/** How many session threads of this process are still alive. */
export const liveSessionThreads = () => liveThreads.size;

/** The threads of every Run of this process. */
const lender = createThreadLender();

/** How many of them are alive, and how many wait for a Run. */
export const runThreads = () => lender.count();

/** A connection to a new session thread on `engine`, named `session` (the group its memories join, DT-114 §5). */
export function createSessionThreadConnection({ engine, session }) {
  const worker = new Worker(SESSION_SCRIPT, { workerData: { session, engine } });
  /** The threads of the last Run, which come back by themselves when it ends. */
  let loan = null;
  liveThreads.add(worker);
  let closed = false;

  const connection = {
    get closed() {
      return closed;
    },
    onmessage: null,
    send: (message) => {
      if (closed) return;
      if (message.orden !== "run") return worker.postMessage(message);
      loan = lender.lend(threadsFor(message.compilado));
      worker.postMessage({ ...message, poolPorts: loan.ports }, loan.ports);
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
    loan?.end();
    connection.onmessage?.({ data: { fin: true, error: `The engine stopped: ${error.message}` } });
  });
  worker.on("exit", () => {
    liveThreads.delete(worker);
    closed = true;
    // Threads still in a Run whose session is gone have nobody to answer them.
    loan?.end();
  });
  return connection;
}
