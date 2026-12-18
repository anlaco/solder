// The main process's hold on every OVI in memory (DT-134 stage c §1): while the registry has an OVI, the run service
// keeps it, whatever its windows do. A page that reloads or moves between the docked view and its own window closes
// its viewer port, and that must not abort a Run; the OVI leaving memory must. So the registry, which is LabVIEW's
// "VI in memory", holds one port per OVI and closes it when the OVI leaves. Over that port the service says whether
// the OVI runs (run-service-port.mjs `{ running }`), which the titles and Exit's list of running OVIs follow. Electron
// is given from outside (`hold`), so this is tried without it.

/**
 * `hold(key, onMessage)` gives a port into the run service that holds the OVI `key` until the port is closed, and
 * hands what comes over it to `onMessage(message)` (instrument-io-process.mjs `holdInRunService(key, { view: false })`).
 * `onRunningChanged(key)` is told when the OVI `key` starts or stops running.
 */
export function createRunHolds({ hold, onRunningChanged = () => {} }) {
  /** The port of each OVI held, by key. */
  const ports = new Map();
  /** The keys of the OVIs that run now. */
  const running = new Set();

  const setRunning = (key, isRunning) => {
    if (running.has(key) === isRunning) return;
    if (isRunning) running.add(key);
    else running.delete(key);
    onRunningChanged(key);
  };
  const holdOne = (key) => hold(key, (message) => {
    if (ports.has(key) && typeof message?.running === "boolean") setRunning(key, message.running);
  });

  return {
    /** The OVI `key` entered memory; holding it again does nothing. */
    hold(key) {
      if (!ports.has(key)) ports.set(key, holdOne(key));
    },
    /** The OVI `key` left memory: its port closes, and the run service aborts a Run nothing else holds. */
    release(key) {
      ports.get(key)?.close();
      ports.delete(key);
      setRunning(key, false);
    },
    /**
     * The run process ended, and every port into it with it, and every Run: every OVI still in memory is held again
     * in the new one, idle. The old ports are not closed, since nothing is at their other end.
     */
    holdAgain() {
      for (const key of [...running]) setRunning(key, false);
      for (const key of ports.keys()) ports.set(key, holdOne(key));
    },
    /** The keys held now. */
    held: () => [...ports.keys()],
    /** Whether the OVI `key` runs now, as the run service last said. */
    isRunning: (key) => running.has(key),
    /** The keys of the OVIs that run now. */
    running: () => [...running],
  };
}
