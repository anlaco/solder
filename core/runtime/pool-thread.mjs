// One thread of a Run's pool (DT-063 §1, §9, §11): it instantiates the Run's module over the Run's
// shared memory and runs `run_thread` blocking until the Run is over. It never receives a message in
// the middle of a Run: Abort and the panel are in the memory. What only the coordinator may do —show a
// dialog and wait for the user— it asks the coordinator for, after parking the clump that called.
//
// The same code serves a worker of the editor and one of Node: each gives `servePoolThread` a way
// to hear the ports the coordinator connects to it, once per Run.

import { GLOBAL_FUNCTION_NAMES } from "./global-store.mjs";
import { NO_DEBUG_VALUE, createHostFunctions, debugValueReader, millisecondTimerOf, sharedClock } from "./runtime.mjs";
import { SHARED_MEMORY_IMPORT } from "../compiler/runtime-functions.mjs";
import { engineNamed } from "./engines.mjs";
import { VISA_FUNCTION_NAMES } from "./instrument-io.mjs";
import { FILE_FUNCTION_NAMES } from "./file-io.mjs";
import { PROPERTY_NODE_FUNCTION_NAMES } from "./property-node.mjs";
import { CALL_LIBRARY_FUNCTION_NAMES } from "./call-library.mjs";

const BLOCKING = 1;

/**
 * Serves the Runs whose ports arrive through `onPort(listener)`. A port gets one message,
 * `{ start: { engine, forThreads, thread, compilado, separador, pathRules } }` (`forThreads`: what the
 * engine hands a thread to instantiate the module over the Run's memory, engines.mjs), and answers
 * `{ externalWait: { name, clump, args } }` for each external wait of a clump on this thread, then
 * `{ status }` when the Run is over for this thread, or `{ error }` if a clump failed here.
 */
export function servePoolThread(onPort) {
  onPort((port) => {
    port.onmessage = async ({ data }) => {
      if (!data.start) return;
      port.onmessage = null;
      const engine = await engineNamed(data.start.engine);
      port.postMessage(runThread(engine, data.start, port));
      port.close();
    };
  });
}

function runThread(engine, { forThreads, thread, compilado, separador, pathRules }, port) {
  let exports = null;
  const memory = engine.memoryOnThread(forThreads);
  const host = createHostFunctions({ compilado, separador, pathRules, memory, exports: () => exports });
  const { cad, arr, math, pth } = host;
  // An external wait (a dialog, the debugger, an instrument) parks the clump that asked for it; the
  // coordinator answers it and wakes the clump with the answer.
  const askCoordinator = (name) => (...args) => {
    const clump = exports.park_external();
    port.postMessage({ externalWait: { name, clump, args } });
    return 0;
  };
  const tiempo = {
    reloj: millisecondTimerOf(sharedClock),
    ahora: sharedClock,
    reloj_real: sharedClock,
    error_automatico: askCoordinator("error_automatico"),
    dialogo_error: askCoordinator("dialogo_error"),
  };
  // Debugging turned on in the middle of a Run (DT-047): each output's value is read here, before the
  // clump changes it, and sent; at each node the clump parks until the coordinator's debugger lets it go.
  const readDebugValue = debugValueReader(compilado, host);
  const sendDebugValue = (nodo, salida, valor) => {
    const value = readDebugValue(nodo, salida, valor);
    if (value !== NO_DEBUG_VALUE) port.postMessage({ debugValue: [nodo, salida, value] });
  };
  const dep = { valor_i32: sendDebugValue, valor_i64: sendDebugValue, valor_f32: sendDebugValue, valor_f64: sendDebugValue, nodo: askCoordinator("debugger_node") };
  const io = Object.fromEntries([...VISA_FUNCTION_NAMES, ...FILE_FUNCTION_NAMES, ...PROPERTY_NODE_FUNCTION_NAMES, ...CALL_LIBRARY_FUNCTION_NAMES].map((name) => [name, askCoordinator(name)]));
  // The store of globals (DT-116 §4): the coordinator reaches it on V8; on wasmtime the engine answers in Rust first.
  const glb = Object.fromEntries(GLOBAL_FUNCTION_NAMES.map((name) => [name, askCoordinator(name)]));
  const sharedMemory = { [SHARED_MEMORY_IMPORT.modulo]: { [SHARED_MEMORY_IMPORT.nombre]: memory } };
  try {
    exports = engine.instantiateOnThread(forThreads, { ...sharedMemory, tiempo, cad, arr, math, dep, io, pth, glb });
    return { status: exports.run_thread(thread, BLOCKING) };
  } catch (error) {
    return { error: { message: error.message, abortado: !!error.abortado } };
  }
}
