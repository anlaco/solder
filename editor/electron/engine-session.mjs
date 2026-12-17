// One window's engine session (DT-114 §8): a worker thread of the engine process that runs the editor's own run
// worker (editor/src/window/run-worker.mjs) on an engine. It speaks the run worker's protocol with the window through
// the engine process, which relays the messages; what the page's run worker got from the page (the pool's ports, the
// port to the I/O process) it gets here: a pool of Node workers that lives as long as the session (DT-063 §11), and
// Solder's I/O in this same process. The engine is wasmtime, the editor's, unless `workerData.engine` names another
// one (the engine interface's contract test runs V8 through this same file).

import { MessageChannel, parentPort, workerData } from "node:worker_threads";

import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { serveSolderIo } from "../../core/runtime/io-protocol.mjs";
import { loadSolderIo, withLibraryLocator } from "../../native/solder-io-node/solder-io.mjs";
import { addonLibraryLocator, handedLibraryFolders } from "./installed-addons.mjs";

// The memories of this session's Runs join its group, so the engine process can kill them from outside (DT-114 §5).
globalThis.solderEngineGroup = workerData.session;
process.env.SOLDER_ENGINE = workerData.engine ?? "wasmtime";

// The run worker talks through the globals a worker has in a page: it sets `onmessage` and calls `postMessage`.
globalThis.onmessage = null;
globalThis.postMessage = (message) => parentPort.postMessage(message);
await import("../src/window/run-worker.mjs");

const pool = createNodePool();
const solderIo = withLibraryLocator(loadSolderIo(), addonLibraryLocator(handedLibraryFolders(process.env)));

/** A port to Solder's I/O in this process for one Run, as the page's run worker gets one to the I/O process. */
function ioPortForRun() {
  const { port1, port2 } = new MessageChannel();
  serveSolderIo(solderIo, { onRequest: (listener) => port2.on("message", listener), answer: (message) => port2.postMessage(message) });
  return port1;
}

parentPort.on("message", (data) => {
  if (data?.orden === "run") globalThis.onmessage({ data: { ...data, poolPorts: pool.connect(), ioPort: ioPortForRun() } });
  else globalThis.onmessage({ data });
});
