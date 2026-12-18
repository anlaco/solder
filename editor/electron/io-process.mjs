// The editor's instrument I/O process (DT-065 §3), also its engine process (DT-114 §8) and, by DT-134's amendment of
// 2026-12-18, its run process: an Electron utilityProcess that loads Solder's addon, native code, so that a fault in
// it ends this process and not the editor. The main process hands it one message port per Run that talks to
// instruments; the Run's coordinator asks through it (core/runtime/io-protocol.mjs). One resource manager serves
// every Run, as VISA's default one does. It also holds the run service (run-host.mjs): a port given with
// `{ runHolder: key }` holds that OVI in it.

import { IO_OPERATIONS, serveSolderIo } from "../../core/runtime/io-protocol.mjs";
import { loadSolderIo, withLibraryLocator } from "../../native/solder-io-node/solder-io.mjs";
import { addonLibraryLocator, handedLibraryFolders } from "./installed-addons.mjs";
import { createRunHost } from "./run-host.mjs";
import { runEngineAskedFor } from "./run-engine.mjs";
import { createSessionThreadConnection } from "./session-thread-connection.mjs";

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

/** The run service of this process, on the engine the main process asked for in `SOLDER_ENGINE`; created when first needed. */
let runHost = null;

/** An Electron port as the run service's holder sees one (run-service-port.mjs). */
function holderPort(port) {
  return {
    post: (message) => port.postMessage(message),
    onMessage: (listener) => port.on("message", ({ data }) => listener(data)),
    onClose: (listener) => port.on("close", listener),
  };
}

/** Holds the OVI `key` in the run service for the window at the other end of `port`, as long as the port lives. */
function serveRunHolder(key, port) {
  runHost ??= createRunHost({ engineName: runEngineAskedFor([], process.env) });
  runHost.serve(key, holderPort(port));
  port.start();
}

process.parentPort.on("message", ({ data, ports }) => {
  if (data?.engineSession !== undefined) return startEngineSession(data.engineSession, ports[0]);
  if (data?.runHolder !== undefined) return serveRunHolder(data.runHolder, ports[0]);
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
 * A window's engine session (DT-114 §8): its Runs execute on wasmtime in a session thread of this process, whose
 * messages this thread relays, since an Electron port cannot be handed to a worker. The window's `{ orden: "kill" }`
 * is the abort of last resort: every Run of the session traps and its thread ends.
 */
function startEngineSession(session, port) {
  const connection = createSessionThreadConnection({ engine: "wasmtime", session });
  connection.onmessage = ({ data }) => port.postMessage(data);
  port.on("message", ({ data }) => (data?.orden === "kill" ? connection.kill() : connection.send(data)));
  port.on("close", () => connection.close());
  port.start();
}
