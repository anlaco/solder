// The V8 connection of DT-126 §8 (amendment of 2026-12-13): the page's own run worker (`run-worker.mjs`) in a
// `Worker`, reached as a connection (`send`/`onmessage`/`kill`/`close`). The connection owns what is the browser
// engine's alone: the window's pool of threads and the port to the instrument I/O process that editor-window.mjs
// owned until 2026-12-13 — a run message carries them as `poolPorts` and `ioPort`, and this connection fills
// them in itself, transferring the ports to the worker.

import { createBrowserPool } from "./browser-pool.mjs";
import { instrumentIoPort, runReachesIoProcess } from "./run-io.mjs";

/** The V8 connection: the run worker of the page in a `Worker`, with the window's pool and I/O port beside it. */
export function createV8Connection() {
  const worker = new Worker(new URL("./run-worker.mjs", import.meta.url), { type: "module" });
  /** The window's pool of threads, created at the first Run and kept while the window is (DT-063 §11). */
  let pool = null;
  let closed = false;

  const end = () => {
    closed = true;
    worker.terminate();
    // The worker was this Run's coordinator: the pool's threads may still be running it, so they end too.
    pool?.close();
    pool = null;
  };

  /** A run message with its ports, transferred to the worker. */
  const postRun = async (message) => {
    pool ??= createBrowserPool();
    const poolPorts = pool.connect();
    // An OVI that talks to instruments, or uses globals whose store the I/O process holds (DT-116 §4), gets
    // a port to it for this Run (DT-065 §3).
    const ioPort = runReachesIoProcess(message.compilado) ? await instrumentIoPort() : null;
    if (closed) return ioPort?.close();
    worker.postMessage({ ...message, poolPorts, ioPort }, ioPort ? [...poolPorts, ioPort] : poolPorts);
  };

  // Messages reach the worker in the order they were sent. A run message waits for its I/O port, so what is sent
  // meanwhile (an Abort clicked at once, a control) waits behind it instead of reaching a worker with no Run yet.
  let outbox = Promise.resolve();
  const post = (message) => {
    if (closed) return;
    if (message?.orden === "run") return postRun(message);
    worker.postMessage(message);
  };

  const connection = {
    get closed() {
      return closed;
    },
    onmessage: null,
    /** Sends a message of DT-113 §1's protocol, in order; a run message gets the pool's ports and the I/O port added. */
    send: (message) => (outbox = outbox.then(() => post(message))),
    /** The abort of last resort: the worker's `terminate()`, and the pool with it. */
    kill: end,
    /** Ends the connection in order; a page `Worker` has no gentler end than `terminate()`. */
    close: end,
  };

  worker.onmessage = (event) => connection.onmessage?.(event);
  return connection;
}
