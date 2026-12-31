// One OVI's engine session (DT-114 §8, DT-134): a worker thread of the run process that runs the editor's own run
// worker (editor/src/window/run-worker.mjs) on an engine, V8 or wasmtime (`workerData.engine`). The run service reaches
// it through session-thread-connection.mjs and speaks the run worker's protocol; what a page's run worker got from its
// page it gets here: the port to Solder's I/O, in this same process. The ports of the threads that the run process lends each
// Run (DT-063 §11) come in its message.

import { MessageChannel, parentPort, workerData } from "node:worker_threads";

import { serveSolderIo } from "../../core/runtime/io-protocol.mjs";
import { loadSolderIo } from "../../native/solder-io-node/solder-io.mjs";
import { withHandedLibraryFolders } from "./installed-addons.mjs";

// The memories of this session's Runs join its group, so the engine process can kill them from outside (DT-114 §5).
globalThis.solderEngineGroup = workerData.session;
process.env.SOLDER_ENGINE = workerData.engine ?? "wasmtime";

// The run worker talks through the globals a worker has in a page: it sets `onmessage` and calls `postMessage`.
globalThis.onmessage = null;
globalThis.postMessage = (message) => parentPort.postMessage(message);
await import("../src/window/run-worker.mjs");

const solderIo = withHandedLibraryFolders(loadSolderIo(), process.env);

/** A port to Solder's I/O in this process for one Run, as the page's run worker gets one to the I/O process. */
function ioPortForRun() {
  const { port1, port2 } = new MessageChannel();
  serveSolderIo(solderIo, { onRequest: (listener) => port2.on("message", listener), answer: (message) => port2.postMessage(message) });
  return port1;
}

parentPort.on("message", (data) => {
  if (data?.orden === "run") globalThis.onmessage({ data: { ...data, ioPort: ioPortForRun() } });
  else globalThis.onmessage({ data });
});
