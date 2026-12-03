// The editor's instrument I/O process (DT-065 §3), also its engine process (DT-114 §8): an Electron utilityProcess
// that loads Solder's addon, native code, so that a fault in it ends this process and not the editor. The main
// process hands it one message port per Run that talks to instruments; the Run's coordinator asks through it
// (core/runtime/io-protocol.mjs). One resource manager serves every Run, as VISA's default one does.

import { Worker } from "node:worker_threads";

import { IO_OPERATIONS, serveSolderIo } from "../../core/runtime/io-protocol.mjs";
import { loadEngineAddon, loadSolderIo, withLibraryLocator } from "../../native/solder-io-node/solder-io.mjs";
import { addonLibraryLocator, handedLibraryFolders } from "./installed-addons.mjs";

/** Solder's VISA and files, or, when this build has no addon, operations that each say so. */
function solderIoOrMissing() {
  try {
    // A library an add-on brings is loaded by its full path (DT-087, amendment of 2026-11-13 §8).
    return withLibraryLocator(loadSolderIo(), addonLibraryLocator(handedLibraryFolders(process.env)));
  } catch (error) {
    const missing = () => Promise.reject(new Error(`Solder's I/O could not be loaded: ${error.message}`));
    // Every operation the protocol serves, the file ones included, so that none of them fails with "not a function".
    return Object.fromEntries(IO_OPERATIONS.map((operation) => [operation, missing]));
  }
}

const solderIo = solderIoOrMissing();

process.parentPort.on("message", ({ data, ports }) => {
  if (data?.engineSession !== undefined) return startEngineSession(data.engineSession, ports[0]);
  // The editor's word that these globals left memory (DT-116 §5); a key that is not a global's forgets nothing.
  if (data?.forgetGlobals) return data.forgetGlobals.forEach((key) => solderIo.globalForget?.(key));
  for (const port of ports) {
    serveSolderIo(solderIo, {
      onRequest: (listener) => port.on("message", ({ data }) => listener(data)),
      answer: (message) => port.postMessage(message),
    });
    port.start();
  }
});

/**
 * A window's engine session (DT-114 §8): its Runs execute on wasmtime in a worker thread of this process
 * (engine-session.mjs), whose messages this thread relays, since an Electron port cannot be handed to a worker. The
 * window's `{ orden: "kill" }` is the abort of last resort: every Run of the session traps and its thread ends.
 */
function startEngineSession(session, port) {
  const worker = new Worker(new URL("./engine-session.mjs", import.meta.url), { workerData: { session } });
  worker.on("message", (message) => port.postMessage(message));
  worker.on("error", (error) => port.postMessage({ fin: true, error: `The engine stopped: ${error.message}` }));
  port.on("message", ({ data }) => {
    if (data?.orden !== "kill") return worker.postMessage(data);
    loadEngineAddon().engineKillGroup(session);
    worker.terminate();
  });
  port.on("close", () => worker.terminate());
  port.start();
}
