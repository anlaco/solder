// The run service of DT-134: the OVIs in memory, each with the session its Runs go through, held by whoever has it
// open. A window is a holder and a viewer; a reference (a remote viewer, later VI Server's Open VI Reference) is a
// holder that may or may not view. The rule is LabVIEW's for a VI in memory
// (labview-captures/reports/2026-12-18-window-close-labview-2.md): an OVI lives while something holds it, and when the
// last holder lets go of a running OVI its Run is aborted and the OVI leaves memory. Viewers attach and detach in
// mid-Run and every one sees the same Run (DT-127 §7); the window that pressed Run is not special.
//
// The service owns its engines through the run client of DT-126 §8 (engine-interface.mjs), one per OVI, created at its
// first Run and kept while the OVI is in memory, as a window kept its own until now. The pattern is a server with
// attached viewers, the shape of the Solder Runtime (DT-103, DT-127). It knows nothing of windows, ports or processes:
// run-service-port.mjs serves a holder over a message port.
//
// What it sends a viewer, besides every message of the engine (DT-113 §1, run-worker.mjs):
//   { session: snapshot }       first, on attaching: run-record.mjs `snapshot()`, the Run as it stands
//   { runStarted: true, continuous? }  a Run was asked for, once or (`continuous`) again and again: every viewer goes into Run mode (it was the BroadcastChannel's
//                               `ejecutando` between the two windows, editor-window.mjs)
//   { continuous: false }       Run Continuously was let go of: the round in progress is the last
//   { answered: id }            a viewer answered the question `id`: the others take it down
//   { controlesEscritos, byOperator }  a control the operator changed in another viewer while the OVI runs

import { createEngine as createEngineClient } from "./engine-interface.mjs";
import { createRounds } from "./continuous-run.ts";
import { createRunRecord } from "./run-record.mjs";

/** The phases of an OVI's session: no Run, a Run asked for while its engine is created, a Run in progress. */
const PHASE = Object.freeze({ IDLE: "idle", STARTING: "starting", RUNNING: "running" });

/** The end every Run that leaves no engine gives its viewers, the way the run client's kill ends one. */
const ABORTED_FIN = Object.freeze({ fin: true, abortado: true });

/**
 * A run service whose Runs execute on the engine `engineName` (engines.mjs ENGINE_NAMES). `clock` is the clock of the
 * abort of last resort (engine-interface.mjs; a test brings a virtual host's, DT-061 §6) and `createEngine` is the
 * engine interface's own unless a test brings another.
 */
export function createRunService({ engineName, clock, createEngine = createEngineClient }) {
  /** The OVIs in memory, by key (the top-level OVI's path, the run message's `clave`). */
  const memory = new Map();
  /** What OVIs that left memory still wait for before their engine is gone: a Run being aborted. */
  const departing = new Set();

  const newEngine = () => createEngine(engineName, clock ? { clock } : {});

  /** Out of memory at once, so the OVI opened again is a new one; its Run may still be ending. */
  const forget = (key, entry) => {
    memory.delete(key);
    const ended = entry.unload();
    departing.add(ended);
    ended.then(() => departing.delete(ended));
  };

  /** @param {string} key @param {{ onEvent?: (message: object) => void, onRunning?: (running: boolean) => void }} [options] */
  const open = (key, { onEvent, onRunning } = {}) => {
    let entry = memory.get(key);
    if (!entry) memory.set(key, (entry = createOVIInMemory(key, newEngine, () => forget(key, entry))));
    return entry.addHolder(onEvent, onRunning);
  };

  return {
    /**
     * Holds the OVI `key` in memory, as a window or a reference does, and gives the holder: the operations of a Run
     * and `close()`, which lets go. `onEvent(message)`, when given, makes the holder a viewer; it gets the snapshot of
     * the Run first. `onRunning(running)`, when given, hears only whether the OVI runs, each time that changes: from
     * the moment a Run is asked for until it ends (the main process's titles and Exit's list, DT-134 stage c).
     */
    open,
    /** The OVIs in memory: `[{ key, running, holders }]`, `running` true from the moment a Run is asked for. */
    inMemory: () => [...memory.values()].map((entry) => entry.describe()),
    /** The I/O process ended: what any Run waits for from an instrument fails (engine-interface.mjs `ioExited`). */
    ioExited() {
      for (const entry of memory.values()) entry.ioExited();
    },
    /**
     * Quit: every Run is aborted and every OVI leaves memory, whoever holds it. Resolves once every Run has ended and
     * every engine is disposed (the abort of last resort bounds the wait).
     */
    async closeAll() {
      for (const [key, entry] of [...memory]) forget(key, entry);
      await Promise.all([...departing]);
    },
  };
}

/**
 * One OVI in memory: its holders, its viewers, the record of its Run and its engine. `forget()` is the service's: it
 * takes the OVI out of its memory and calls `unload()`.
 */
function createOVIInMemory(key, newEngine, forget) {
  const holders = new Set();
  const viewers = new Set();
  /** Those who hear only whether the OVI runs (`onRunning`). */
  const runningListeners = new Set();
  const record = createRunRecord();
  let engine = null;
  let enginePending = null;
  /** @type {string} One of PHASE's. */
  let phase = PHASE.IDLE;
  /** The phase changes; whoever listens hears when the OVI starts or stops running. */
  const setPhase = (next) => {
    const wasRunning = phase !== PHASE.IDLE;
    phase = next;
    const running = phase !== PHASE.IDLE;
    if (running !== wasRunning) for (const listener of [...runningListeners]) listener(running);
  };
  let abortAsked = false;
  /** The rounds of Run Continuously (continuous-run.ts), or null for a Run that is made once. */
  let rounds = null;
  let leaving = false;
  let markEnded;
  const ended = new Promise((resolve) => (markEnded = resolve));

  const broadcast = (message, except = null) => {
    for (const viewer of [...viewers]) if (viewer !== except) viewer(message);
  };

  const disposeEngine = () => {
    engine?.dispose();
    engine = null;
  };

  /** The Run is over: the next one may start, and an OVI that was leaving memory is gone. */
  const runEnded = () => {
    setPhase(PHASE.IDLE);
    abortAsked = false;
    rounds = null;
    // A connection that ended (a killed worker, a session lost with its process) is no use to the next Run.
    if (engine?.closed || leaving) disposeEngine();
    if (leaving) markEnded();
  };

  const onEngineMessage = (message) => {
    rounds?.note(message);
    if (message.fin && goesOnAfter(message)) return startRound();
    record.note(message);
    broadcast(message);
    if (message.fin) runEnded();
  };

  /** Whether another round follows the one that ended with `fin`: an error, an Abort or a dead engine ends them all. */
  const goesOnAfter = ({ error, abortado }) => rounds && !error && !abortado && !leaving && !engine.closed;
  /** The next round. The viewers stay in Run mode: to them it is one Run. */
  const startRound = () => void engine.run({ ...rounds.next(), clave: key });

  /** Run Continuously's button, pressed again: the round in progress ends and no other starts (measured). */
  const stopContinuing = () => {
    if (!rounds) return;
    rounds = null;
    record.continuous = false;
    broadcast({ continuous: false });
  };

  /** The engine of this OVI, created at its first Run and again after its connection ended. */
  const engineForRun = async () => {
    if (engine?.closed) disposeEngine();
    if (!engine) {
      enginePending ??= newEngine().finally(() => (enginePending = null));
      engine = await enginePending;
      engine.attach(onEngineMessage);
    }
    return engine;
  };

  /** Ends a Run that never reached its engine, with the end an aborted or failed Run gives. */
  const endWithoutEngine = (fin) => {
    record.note(fin);
    broadcast(fin);
    runEnded();
  };

  /** @param {import("./continuous-run.ts").RunRequest & { continuous?: boolean }} asked */
  const run = async ({ continuous = false, ...request }) => {
    if (leaving || phase !== PHASE.IDLE) return false;
    setPhase(PHASE.STARTING);
    record.start(request.valores);
    record.continuous = continuous;
    rounds = continuous ? createRounds(request) : null;
    broadcast({ runStarted: true, ...(continuous && { continuous }) });
    let client;
    try {
      client = await engineForRun();
    } catch (error) {
      endWithoutEngine({ fin: true, error: `The engine could not start: ${error.message}` });
      return false;
    }
    // Aborted, or let go of, while its engine was being created: the OVI never starts.
    if (abortAsked || leaving) {
      endWithoutEngine(ABORTED_FIN);
      return false;
    }
    setPhase(PHASE.RUNNING);
    await client.run({ ...request, clave: key });
    return true;
  };

  const abort = () => {
    // An Abort between two rounds finds no Run to end: the round that is starting is the last, whatever the engine hears first.
    rounds = null;
    if (phase === PHASE.STARTING) abortAsked = true;
    if (phase === PHASE.RUNNING) engine.abort();
  };

  /**
   * The OVI leaves memory: a Run in progress is aborted and the engine goes once it has ended. Gives the promise of
   * that end. Every holder it had is let go of, as Quit lets go of every window.
   */
  const unload = () => {
    if (!leaving) {
      leaving = true;
      for (const holder of [...holders]) holder.letGo();
      viewers.clear();
      runningListeners.clear();
      if (phase === PHASE.IDLE) runEnded();
      else abort();
    }
    return ended;
  };

  const engineOfRun = () => (phase === PHASE.RUNNING ? engine : null);

  const addHolder = (viewer, onRunning) => {
    const holder = createHolder({ record, viewer, engineOfRun, run, abort, broadcast, stopContinuing, controlWritten: (node, value) => rounds?.controlWritten(node, value) });
    holders.add(holder);
    if (onRunning) runningListeners.add(onRunning);
    if (viewer) {
      viewers.add(viewer);
      viewer({ session: record.snapshot() });
    }
    holder.whenClosed = () => {
      holders.delete(holder);
      viewers.delete(viewer);
      runningListeners.delete(onRunning);
      // The last holder let go: as LabVIEW does, the OVI leaves memory and a Run in progress is aborted.
      if (!holders.size && !leaving) forget();
    };
    return holder.api;
  };

  return {
    addHolder,
    unload,
    ioExited: () => (phase === PHASE.RUNNING ? engine.ioExited() : undefined),
    describe: () => ({ key, running: phase !== PHASE.IDLE, holders: holders.size }),
  };
}

/**
 * One holder of an OVI in memory: the operations of a Run, which do nothing once it has let go. `engineOfRun()` gives
 * the engine of the Run in progress, or `null`; a control written or a question answered reaches the other viewers
 * too, not `viewer`, this holder's own.
 */
function createHolder({ record, viewer, engineOfRun, run, abort, broadcast, stopContinuing, controlWritten }) {
  let closed = false;
  const holder = {
    /** Set by the OVI: what it does when this holder lets go by itself. */
    whenClosed: () => {},
    /** The OVI let go of this holder (it left memory): its operations do nothing any more. */
    letGo: () => void (closed = true),
  };
  /** Runs `operation(engine)` while this holder holds the OVI and a Run is in progress. */
  const onRunningEngine = (operation) => {
    const engine = closed ? null : engineOfRun();
    if (engine) operation(engine);
  };

  holder.api = {
    /** Starts a Run: the run message of DT-113 §1 without `orden`; the key is the OVI's. With `continuous`, one after another until `stopContinuing`, an Abort or an error. False if it did not start. */
    run: (request) => (closed ? Promise.resolve(false) : run(request)),
    writeControl(node, value) {
      onRunningEngine((engine) => {
        record.controlWritten(node, value);
        controlWritten(node, value);
        engine.writeControl(node, value);
        broadcast({ controlesEscritos: { [node]: value }, byOperator: true }, viewer);
      });
    },
    raiseOperatorEvent: (operatorEvent) => onRunningEngine((engine) => engine.raiseOperatorEvent(operatorEvent)),
    /** The first answer to a question wins; the other viewers are told to take it down. */
    answer(id, value) {
      onRunningEngine((engine) => {
        if (!record.isPending(id)) return;
        record.answered(id);
        engine.answer(id, value);
        broadcast({ answered: id }, viewer);
      });
    },
    debugConfig: (config) => onRunningEngine((engine) => engine.debugConfig(config)),
    debugPause: () => onRunningEngine((engine) => engine.debugPause()),
    debugResume: (mode) => onRunningEngine((engine) => engine.debugResume(mode)),
    stopContinuing: () => (closed ? undefined : stopContinuing()),
    abort: () => (closed ? undefined : abort()),
    /** Lets go of the OVI; the last holder to do so takes it out of memory. */
    close() {
      if (closed) return;
      closed = true;
      holder.whenClosed();
    },
  };
  return holder;
}
