// How the main process keeps the instrument I/O process (DT-065 §3): started by the first Run that talks
// to an instrument, kept for the next ones, started again after it ends. Electron is given from outside
// (`fork`, `createChannel`), so this can be tried without it.

/**
 * `fork()` starts the I/O process (a utilityProcess), `createChannel()` gives `{ port1, port2 }`, and
 * `onExit()` is told when the process ends while Runs may be using it. `connect()` gives a new port to it.
 */
export function createInstrumentIoProcess({ fork, createChannel, onExit }) {
  let child = null;
  const start = () => {
    const started = fork();
    started.once("exit", () => {
      if (child === started) child = null;
      onExit();
    });
    return started;
  };
  return {
    /** A port to the I/O process, starting it if it is not running. */
    connect() {
      child ??= start();
      const { port1, port2 } = createChannel();
      child.postMessage(null, [port1]);
      return port2;
    },
    /** A port to a new engine session of the process (DT-114 §8), named `session`, starting the process if it is not running. */
    connectEngineSession(session) {
      child ??= start();
      const { port1, port2 } = createChannel();
      child.postMessage({ engineSession: session }, [port1]);
      return port2;
    },
    /**
     * A port that holds the OVI `key` in the run service of the process (DT-134) while it lives, starting the process
     * if it is not running. The window speaks a run client's messages over it and hears every event of its Run.
     */
    holdInRunService(key) {
      child ??= start();
      const { port1, port2 } = createChannel();
      child.postMessage({ runHolder: key }, [port1]);
      return port2;
    },
    /**
     * The globals whose keys are `keys` left memory (DT-116 §5): their store forgets their values. Nothing to do while
     * the process is not running, since a new one starts with an empty store.
     */
    forgetGlobals(keys) {
      if (child && keys.length) child.postMessage({ forgetGlobals: keys });
    },
    /** Ends the I/O process, when Solder quits. */
    stop() {
      child?.kill();
      child = null;
    },
  };
}
