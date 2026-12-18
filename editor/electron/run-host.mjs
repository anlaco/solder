// The run service in the run process (DT-134 and its amendment of 2026-12-18): today's engine process
// (io-process.mjs) holds every OVI in memory and its Runs, on V8 or wasmtime, each engine reached through a session
// thread of this process (session-thread-connection.mjs). A window gets a port from the main process, and the port
// holds its OVI here for as long as it lives (core/runtime/run-service-port.mjs). Nothing here knows Electron: the
// port is given already adapted, so the same host runs under plain Node in the tests.

import { registerEngine } from "../../core/runtime/engine-interface.mjs";
import { createRunService } from "../../core/runtime/run-service.mjs";
import { serveHolderOnPort } from "../../core/runtime/run-service-port.mjs";
import { RUN_ENGINES } from "./run-engine.mjs";
import { createSessionThreadConnection } from "./session-thread-connection.mjs";

/** The last session number given: each OVI's engine is one session thread of this process. */
let lastSession = 0;

for (const engine of Object.values(RUN_ENGINES)) {
  registerEngine(engine, () => createSessionThreadConnection({ engine, session: ++lastSession }));
}

/**
 * The run service of this process, whose Runs execute on `engineName` ("v8" or "wasmtime", run-engine.mjs), and the
 * way a port holds an OVI in it: `serve(key, port, { view })`, `port` being `{ post, onMessage, onClose }` and `view`
 * false for a holder that is sent nothing (run-service-port.mjs).
 */
export function createRunHost({ engineName }) {
  const service = createRunService({ engineName });
  return {
    service,
    serve: (key, port, options) => serveHolderOnPort(service, key, port, options),
  };
}
