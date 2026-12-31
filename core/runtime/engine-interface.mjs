// The engine interface of DT-126 §8, as amended on 2026-12-13 ("§8 in two layers, the session as the unit"):
// two layers, as a language client over its connection (LSP's JSON-RPC connection under its client is the pattern).
//
// An **engine connection** is one per engine and small: `send(message)` puts a message of DT-113 §1's protocol on
// the wire, `onmessage` is called with each message that comes back, in `event.data` as a page Worker's, `kill()` is
// the host's own hard stop (a worker's `terminate()`, wasmtime's `engineKillGroup`, a remote channel closed) and
// `close()` ends the connection in order. A connection may also expose `closed`, true once its own end is gone, so a
// client of the session knows it needs a new engine. A connection owns what is its engine's alone: the browser pool
// and the instrument I/O port for V8; the session's pool and I/O for wasmtime. What the wasmtime port carries as
// `{ orden: "kill" }` is the connection's kill, not a message of the protocol.
//
// A **run client**, written once over any connection (below, `createEngine`), is the session's unit: one named
// operation per message that goes in (run, write a control, answer, the debugger's three, abort), one stream of
// events for every message that comes out —`fin` included—, and the abort of last resort kept once: abort, then
// kill after 500 ms if no `fin` came (it was `abortar` in editor/src/window/editor-window.mjs until 2026-12-13).
// There is no generic `send` beside the named operations and no promise beside the `fin` event: one way for each
// thing. Viewers attach to the session and detach (`attach`), zero, one or several (DT-127 §2, §7); the editor
// attaches one per Run.

/** The delay of the abort of last resort (editor-window.mjs `abortar`, moved here on 2026-12-13). */
const ABORT_KILL_DELAY_MS = 500;

/** The connection factories, by engine name ("v8", "wasmtime"; the core's names, `engines.mjs` ENGINE_NAMES). */
const connectionFactories = new Map();

/**
 * Registers the connection factory of the engine `name`: `factory(hooks)` gives the connection, possibly after
 * awaiting (asking the main process for a port, say). Throws if the name is taken.
 */
export function registerEngine(name, factory) {
  if (connectionFactories.has(name)) throw new Error(`The engine "${name}" already has a connection factory.`);
  connectionFactories.set(name, factory);
}

/** The clock of a client that brings none: the real one. A test brings a virtual host's (DT-061 §6, rule 6). */
const realClock = {
  now: () => Date.now(),
  setTimer: (at, wake) => setTimeout(wake, Math.max(0, at - Date.now())),
  clearTimer: (timer) => clearTimeout(timer),
};

/**
 * The engine `target` (an engine name) as a run client over a new connection, with `hooks` given to the connection
 * factory. `hooks.clock`, when given, is `{ now(), setTimer(at, wake), clearTimer(timer) }` —the clock of the
 * abort of last resort; `createVirtualHost` answers exactly that— and defaults to the real clock.
 */
export async function createEngine(target, hooks = {}) {
  const factory = connectionFactories.get(target);
  if (!factory) {
    const registered = [...connectionFactories.keys()].join(", ") || "none";
    throw new Error(`There is no engine "${target}": the registered engines are ${registered}.`);
  }
  const connection = await factory(hooks);
  return createRunClient(connection, hooks.clock ?? realClock);
}

/** The run client over one `connection`: the named operations in, the event stream out. */
function createRunClient(connection, clock) {
  const listeners = new Set();
  let killTimer = null;
  let runActive = false;
  let closed = false;

  /** Whether the connection is gone: killed or disposed here, or ended by its own host. */
  const isClosed = () => closed || connection.closed === true;

  /** Every message of the protocol goes to every attached viewer, `fin` included. */
  const emit = (message) => {
    for (const listener of [...listeners]) listener(message);
  };

  const clearKillTimer = () => {
    if (!killTimer) return;
    clock.clearTimer(killTimer);
    killTimer = null;
  };

  /** The abort of last resort: the connection's hard stop, and the `fin` no dead connection can send. */
  const kill = () => {
    clearKillTimer();
    closed = true;
    connection.kill();
    if (runActive) emit({ fin: true, abortado: true });
    runActive = false;
  };

  connection.onmessage = ({ data }) => {
    if (data?.fin) {
      runActive = false;
      clearKillTimer();
    }
    emit(data);
  };

  return {
    /**
     * Attaches a viewer of the session: `listener(message)` for every message that comes back. Gives the detach.
     */
    attach(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    /** Whether the connection is gone (killed, disposed, or ended by its own host, as a session in a dead process). */
    get closed() {
      return isClosed();
    },
    /** Starts a Run: `request` is the run message of DT-113 §1 without `orden` (clave, compilado, valores, …). */
    async run(request) {
      // A Run on a connection that is gone would wait for ever: it ends at once and says why.
      if (isClosed()) return emit({ fin: true, error: "The engine is closed: its session ended." });
      // Active from the moment it is asked for: a connection may wait before sending it (V8 waits for the I/O
      // port), and an Abort clicked meanwhile still needs its kill of last resort.
      runActive = true;
      await connection.send({ orden: "run", ...request });
    },
    /** A control changed while the OVI runs (the window's click). */
    writeControl(node, value) {
      connection.send({ orden: "control", nodo: node, valor: value });
    },
    /** The operator's mouse or keyboard did something an Event Structure handles (DT-146). */
    raiseOperatorEvent(operatorEvent) {
      connection.send({ orden: "operator-event", operatorEvent });
    },
    /** What the user answered to a dialog or a request that waits for it. */
    answer(id, value) {
      connection.send({ orden: "respuesta", id, valor: value });
    },
    /** Highlight Execution, Retain Wire Values, probes and breakpoints changed. */
    debugConfig(config) {
      connection.send({ orden: "debug-config", config });
    },
    /** The Pause button of an OVI that runs. */
    debugPause() {
      connection.send({ orden: "debug-pause" });
    },
    /** Continue, Step Into, Step Over or Step Out ("continue", "into", "over", "out"). */
    debugResume(mode) {
      connection.send({ orden: "debug-resume", modo: mode });
    },
    /** Run Continuously's button, pressed again: the round in progress is the last (DT-160). */
    stopContinuing() {
      connection.send({ orden: "stop-continuing" });
    },
    /** The I/O process ended: what the Run waits for from an instrument fails. */
    ioExited() {
      connection.send({ orden: "io-exited" });
    },
    /**
     * Abort: the OVI stops at once, even parked. If no `fin` comes in 500 ms —a computation that does not
     * yield— the connection is killed and the client sends the `fin` itself, as the window did by hand.
     */
    abort() {
      connection.send({ orden: "abort" });
      clearKillTimer();
      if (runActive) killTimer = clock.setTimer(clock.now() + ABORT_KILL_DELAY_MS, kill);
    },
    /** Ends the session in order: no message goes out any more, and no event reaches a viewer. */
    dispose() {
      clearKillTimer();
      closed = true;
      listeners.clear();
      connection.close();
    },
  };
}
