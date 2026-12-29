// The memory functions alone, in a module that exports them all, for the tests of the Run's heap (DT-148): each instance over
// one memory is a thread, as in a Run's pool.

import { Worker } from "node:worker_threads";

import { MEMORY_FUNCTION_NAMES, funcionesMemoria } from "../../core/compiler/linear-memory.ts";
import { MAXIMUM_PAGES, SHARED_MEMORY_IMPORT } from "../../core/compiler/memory-map.ts";
import { codificar } from "../../core/compiler/wasm-encoder.ts";

const THREAD_TABLE_GLOBAL = 0;
/** Where the heap begins: past everything the memory map puts before it. */
export const HEAP_START = 4096;
/** The address of the word that says where the heap ends. */
export const HEAP_END = 4;
/** A thread that has not answered by then is stuck, and is ended so that the test fails instead of hanging. */
const THREAD_DEADLINE_MS = 20_000;

/** The bytes of the module, with `added` functions of a test after the memory's. */
export function heapModule(added = []) {
  const functions = [...funcionesMemoria((name) => MEMORY_FUNCTION_NAMES.indexOf(name), THREAD_TABLE_GLOBAL), ...added];
  return codificar({
    tipos: functions.map((f) => ({ params: f.params, results: f.results })),
    importaciones: [],
    funciones: functions.map((f, index) => ({ tipo: index, locales: f.locales, cuerpo: f.cuerpo })),
    globales: ["i32"],
    memoria: { paginas: 1, maximo: MAXIMUM_PAGES, compartida: true, importada: SHARED_MEMORY_IMPORT },
    exportaciones: functions.map((f, index) => ({ nombre: f.nombre, funcion: index })),
  });
}

/** A memory with an empty heap that may grow to `maximum` pages. */
export function emptyHeap(maximum = MAXIMUM_PAGES) {
  const memory = new WebAssembly.Memory({ initial: 1, maximum, shared: true });
  new DataView(memory.buffer).setInt32(HEAP_END, HEAP_START, true);
  return memory;
}

/** Where the heap of `memory` ends. */
export const heapEnd = (memory) => new DataView(memory.buffer).getUint32(HEAP_END, true);

/** The memory functions as the thread of a new instance sees them. */
export function heapInstance(memory, bytes = heapModule()) {
  return new WebAssembly.Instance(new WebAssembly.Module(bytes), { [SHARED_MEMORY_IMPORT.modulo]: { [SHARED_MEMORY_IMPORT.nombre]: memory } }).exports;
}

/** One Run's worth of preparation: the coordinator's instance, with the tables of `threads` threads ready. */
export function prepareHeap(memory, threads) {
  const coordinator = heapInstance(memory);
  coordinator.prepare_thread_tables(threads);
  return coordinator;
}

/**
 * Runs each of `bodies`, `(heap, memory, thread, data) => result`, on a worker thread of its own over `memory`, all let go at once;
 * resolves to their results. A body is sent as its source, so it uses nothing from outside it; `added` are functions of the module besides the memory's.
 */
export function onThreads(memory, bodies, data = {}, added = []) {
  const start = new Int32Array(new SharedArrayBuffer(4));
  const bytes = heapModule(added);
  const runs = bodies.map((body, thread) => {
    const source = `
      const { workerData, parentPort } = require("node:worker_threads");
      const { bytes, memory, start, thread, data, moduleName, memoryName } = workerData;
      const heap = new WebAssembly.Instance(new WebAssembly.Module(bytes), { [moduleName]: { [memoryName]: memory } }).exports;
      heap.use_thread_table(thread);
      Atomics.wait(start, 0, 0);
      parentPort.postMessage((${body})(heap, memory, thread, data));`;
    const worker = new Worker(source, { eval: true, workerData: { bytes, memory, start, thread, data, moduleName: SHARED_MEMORY_IMPORT.modulo, memoryName: SHARED_MEMORY_IMPORT.nombre } });
    return new Promise((resolve, reject) => {
      const deadline = setTimeout(() => reject(new Error(`Thread ${thread} did not finish in ${THREAD_DEADLINE_MS} ms.`)), THREAD_DEADLINE_MS);
      worker.once("message", resolve);
      worker.once("error", reject);
      worker.once("exit", () => clearTimeout(deadline));
    }).finally(() => worker.terminate());
  });
  setTimeout(() => {
    Atomics.store(start, 0, 1);
    Atomics.notify(start, 0);
  }, 50);
  return Promise.all(runs);
}
