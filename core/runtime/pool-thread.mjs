// One thread of a Run's pool (DT-063 §1, §9, §11): it instantiates the Run's module over the Run's
// shared memory and runs `run_thread` blocking until the Run is over. It never receives a message in
// the middle of a Run: Abort and the panel are in the memory. What only the coordinator may do —show a
// dialog and wait for the user— it asks the coordinator for, after parking the clump that called.
//
// The same code serves a worker of the editor and one of Node: each gives `servePoolThread` a way
// to hear the ports the coordinator connects to it, once per Run.

import { GLOBAL_FUNCTION_NAMES } from "./global-store.mjs";
import { NO_DEBUG_VALUE, createHostFunctions, debugValueReader, millisecondTimerOf } from "./runtime.mjs";
import { sharedClock } from "./run-clock.mjs";
import { SHARED_MEMORY_IMPORT } from "../compiler/memory-map.ts";
import { engineNamed } from "./engines.mjs";
import { memoryAccess } from "./memory-access.mjs";
import { wallClock } from "./wall-clock.mjs";
import { answerContract } from "./host-contract.mjs";
import { VISA_FUNCTION_NAMES } from "./instrument-io.mjs";
import { FILE_FUNCTION_NAMES } from "./file-requests.mjs";
import { DIALOG_FUNCTION_NAMES, TAKE_BACK_FUNCTION } from "./dialog-requests.mjs";
import { LIBRARY_FUNCTION_NAMES } from "./library-requests.mjs";

const BLOCKING = 1;

/**
 * Serves the Runs whose ports arrive through `onPort(listener)`. A port gets first
 * `{ start: { engine, forThreads, thread, compilado, pathRules } }` (`forThreads`: what the
 * engine hands a thread to instantiate the module over the Run's memory, engines.mjs), and answers
 * `{ externalWait: { name, clump, args } }` for each external wait of a clump on this thread and `{ takenBack: record }` for a question to take back, then
 * `{ status }` when the diagram is over for this thread, or `{ error }` if a clump failed here. Each `{ round: true }` after that runs it
 * again on the same instance (Run Continuously, DT-160). The Run is over when its port closes, and `onDone` is called.
 */
export function servePoolThread(onPort, onDone = () => {}) {
  onPort((port) => {
    let runRound = null;
    port.onmessage = async ({ data }) => {
      if (data.start) runRound = createThreadRun(await engineNamed(data.start.engine), data.start, port);
      port.postMessage(runRound());
    };
    // Also a Run that turned out not to need the thread, one on the Rust host, which closes its port without a word.
    port.addEventListener("close", () => onDone());
  });
}

/** This thread's part in a Run: a function that runs the diagram's clumps once, over an instance made the first time. */
function createThreadRun(engine, { forThreads, thread, compilado, pathRules }, port) {
  let exports = null;
  const memory = engine.memoryOnThread(forThreads);
  const host = createHostFunctions({ compilado, pathRules, memory, exports: () => exports });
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
    ...wallClock(memoryAccess(memory)),
  };
  // Debugging turned on in the middle of a Run (DT-047): each output's value is read here, before the
  // clump changes it, and sent; at each node the clump parks until the coordinator's debugger lets it go.
  const readDebugValue = debugValueReader(compilado, host);
  const sendDebugValue = (nodo, salida, valor) => {
    const value = readDebugValue(nodo, salida, valor);
    if (value !== NO_DEBUG_VALUE) port.postMessage({ debugValue: [nodo, salida, value] });
  };
  const dep = { valor_i32: sendDebugValue, valor_i64: sendDebugValue, valor_f32: sendDebugValue, valor_f64: sendDebugValue, nodo: askCoordinator("debugger_node") };
  const io = Object.fromEntries([...DIALOG_FUNCTION_NAMES, ...VISA_FUNCTION_NAMES, ...FILE_FUNCTION_NAMES, ...LIBRARY_FUNCTION_NAMES].map((name) => [name, askCoordinator(name)]));
  io[TAKE_BACK_FUNCTION] = (record) => port.postMessage({ takenBack: record });
  // The store of globals (DT-116 §4): the coordinator reaches it on V8; on wasmtime the engine answers in Rust first.
  const glb = Object.fromEntries(GLOBAL_FUNCTION_NAMES.map((name) => [name, askCoordinator(name)]));
  const sharedMemory = { [SHARED_MEMORY_IMPORT.modulo]: { [SHARED_MEMORY_IMPORT.nombre]: memory } };
  return () => {
    try {
      exports ??= engine.instantiateOnThread(forThreads, { ...sharedMemory, ...answerContract({ tiempo, dep, io, glb }) });
      return { status: exports.run_thread(thread, BLOCKING) };
    } catch (error) {
      return { error: { message: error.message, abortado: !!error.abortado } };
    }
  };
}
