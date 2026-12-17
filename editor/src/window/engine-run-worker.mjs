// The wasmtime connection of DT-126 §8 (amendment of 2026-12-13): the window's engine session —a worker thread of
// the I/O process running the editor's own run worker (run-worker.mjs) on wasmtime (DT-114 §8, engine-session.mjs)—
// reached through the port the main process hands the page, since a port cannot cross the context bridge
// (preload.cjs). It speaks DT-113 §1's protocol with the session. The session's pool and Solder's I/O are filled in
// at the other end (engine-session.mjs), not here.
//
// The connection's `kill` is today's `{ orden: "kill" }` to the I/O process (io-process.mjs): every Run of the
// session traps and its thread ends. That message belongs to the connection, not to the protocol of DT-113 §1.

/** The engine the editor runs OVIs on ("v8" or "wasmtime"), asked once of the main process. */
let engineName = null;
export async function runEngineName() {
  engineName ??= (await window.solder?.engine?.nombre?.()) ?? "v8";
  return engineName;
}

/**
 * A port to a new engine session, which the main process sends as a window message because a port cannot cross the
 * context bridge (preload.cjs).
 */
function engineSessionPort() {
  return new Promise((resolve) => {
    const receive = (event) => {
      if (event.source !== window || !event.data?.solderEnginePort) return;
      window.removeEventListener("message", receive);
      resolve(event.ports[0]);
    };
    window.addEventListener("message", receive);
    window.solder.engine.conectar();
  });
}

/**
 * What ends each live session when the I/O process ends. The preload's `alTerminar` adds a listener that cannot be
 * removed, so it is added once, at the first connection, and not once per connection.
 */
const sessionEnders = new Set();
let listeningForIoExit = false;
function endSessionsWhenIoExits(endSession) {
  if (!listeningForIoExit) window.solder?.io?.alTerminar(() => [...sessionEnders].forEach((end) => end()));
  listeningForIoExit = true;
  sessionEnders.add(endSession);
}

/** The wasmtime connection: an engine session in the I/O process, over the port to it. */
export async function createWasmtimeConnection() {
  const port = await engineSessionPort();
  let closed = false;
  /** Whether a Run is in progress: the connection sees every message that goes in and out. */
  let runActive = false;

  /**
   * The session lives in the I/O process, so when that process ends the session is over: the connection closes
   * and a Run in progress ends with an error, as editor-window.mjs did by hand until 2026-12-13. The next Run
   * gets a new engine (the client reports `closed`).
   */
  const sessionEnded = () => {
    if (closed) return;
    const wasRunning = runActive;
    markClosed();
    if (wasRunning) connection.onmessage?.({ data: { fin: true, error: "The engine process stopped." } });
  };
  /** The connection is over for good: its port closes and the I/O process no longer needs to end it. */
  const markClosed = () => {
    closed = true;
    runActive = false;
    sessionEnders.delete(sessionEnded);
    port.close();
  };
  endSessionsWhenIoExits(sessionEnded);
  port.onclose = sessionEnded;

  const connection = {
    get closed() {
      return closed;
    },
    onmessage: null,
    send: (message) => {
      if (closed) return;
      if (message?.orden === "run") runActive = true;
      port.postMessage(message);
    },
    /** The abort of last resort: `{ orden: "kill" }` to the I/O process —the connection's kill, not the protocol's— and the port closed. */
    kill: () => {
      if (closed) return;
      port.postMessage({ orden: "kill" });
      markClosed();
    },
    /** Ends the connection in order; the I/O process ends the session's thread when the port closes. */
    close: markClosed,
  };

  port.onmessage = (event) => {
    if (event.data?.fin) runActive = false;
    connection.onmessage?.(event);
  };
  return connection;
}
