// The run worker of a window whose Runs go to wasmtime (DT-114 §8): the same protocol as the page's own run worker
// (run-worker.mjs), spoken to an engine session in the editor's I/O process instead of a Web Worker. It answers what
// a Worker answers (`postMessage`, `onmessage`, `terminate`), so the window drives either one the same way.

/** The engine the editor runs OVIs on ("v8" or "wasmtime"), asked once of the main process. */
let engineName = null;
export async function runEngineName() {
  engineName ??= (await window.solder?.engine?.nombre?.()) ?? "v8";
  return engineName;
}

/**
 * A port to a new engine session, which the main process sends as a window message because a port cannot cross the
 * context bridge (preload.cjs).
 */
function engineSessionPort() {
  return new Promise((resolve) => {
    const receive = (event) => {
      if (event.source !== window || !event.data?.solderEnginePort) return;
      window.removeEventListener("message", receive);
      resolve(event.ports[0]);
    };
    window.addEventListener("message", receive);
    window.solder.engine.conectar();
  });
}

/**
 * A run worker in the engine process. `terminate()` is the abort of last resort: the session's Runs trap wherever they
 * are, even in a loop that never parks, and the session ends (the next Run gets a new one).
 */
export async function createEngineRunWorker() {
  const port = await engineSessionPort();
  const worker = {
    onmessage: null,
    postMessage: (message) => port.postMessage(message),
    terminate: () => {
      port.postMessage({ orden: "kill" });
      port.close();
    },
  };
  port.onmessage = (event) => worker.onmessage?.(event);
  return worker;
}
