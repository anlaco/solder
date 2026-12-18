// The main process's hold on every OVI in memory (DT-134 stage c §1): while the registry has an OVI, the run service
// keeps it, whatever its windows do. A page that reloads or moves between the docked view and its own window closes
// its viewer port, and that must not abort a Run; the OVI leaving memory must. So the registry, which is LabVIEW's
// "VI in memory", holds one port per OVI and closes it when the OVI leaves. Electron is given from outside (`hold`),
// so this is tried without it.

/**
 * `hold(key)` gives a port into the run service that holds the OVI `key` until the port is closed
 * (instrument-io-process.mjs `holdInRunService(key, { view: false })`).
 */
export function createRunHolds({ hold }) {
  /** The port of each OVI held, by key. */
  const ports = new Map();
  return {
    /** The OVI `key` entered memory; holding it again does nothing. */
    hold(key) {
      if (!ports.has(key)) ports.set(key, hold(key));
    },
    /** The OVI `key` left memory: its port closes, and the run service aborts a Run nothing else holds. */
    release(key) {
      ports.get(key)?.close();
      ports.delete(key);
    },
    /**
     * The run process ended, and every port into it with it: every OVI still in memory is held again in the new one.
     * The old ports are not closed, since nothing is at their other end.
     */
    holdAgain() {
      for (const key of ports.keys()) ports.set(key, hold(key));
    },
    /** The keys held now. */
    held: () => [...ports.keys()],
  };
}
