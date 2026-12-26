// The two engines a Run may execute on (DT-113 §4, DT-114 §7): V8's own WebAssembly, and wasmtime inside Solder's
// addon. Both give the runtime the same four things: a shared memory, an instance of the module on this thread, what
// to hand a pool thread so that it makes its own instance over the same memory, and the end of a Run's memory.
//
// wasmtime's memory belongs to wasmtime: in Node the runtime sees it as an ArrayBuffer over its pages; Electron refuses
// external buffers, and there it is reached by calls (engine-memories.mjs). `SOLDER_ENGINE_MEMORY=calls` asks for calls
// in plain Node, a quick override; the tests of that path run under Electron's own binary (DT-114, amendment of 2026-12-09).

import { HOST_CONTRACT_VERSION } from "../compiler/host-imports.ts";
import { MAXIMUM_PAGES } from "../compiler/memory-map.ts";
import { BufferMemory, CallsMemory, addonForCalls } from "./engine-memories.mjs";

export const ENGINE_NAMES = ["v8", "wasmtime"];

/** The engine of a Run when none is asked for: `SOLDER_ENGINE` in Node, V8 otherwise and by default. */
export const defaultEngineName = () => globalThis.process?.env?.SOLDER_ENGINE || "v8";

const v8Engine = {
  name: "v8",
  newMemory: (initialPages, maximumPages = MAXIMUM_PAGES) => new WebAssembly.Memory({ initial: initialPages, maximum: maximumPages, shared: true }),
  instantiate: async (bytes, imports) => (await WebAssembly.instantiate(bytes, imports)).instance.exports,
  /** What a pool thread gets to instantiate the module: V8 shares the compiled module between workers. */
  forThreads: async (bytes, memory) => ({ module: await WebAssembly.compile(bytes), memory }),
  instantiateOnThread: ({ module }, imports) => new WebAssembly.Instance(module, imports).exports,
  memoryOnThread: ({ memory }) => memory,
  /** V8's shared memory is seen at its current size from every thread: nothing to do. */
  shareWithThreads: () => {},
  /** V8's imports are all JavaScript, which wakes its own waits: no queue of finished operations. */
  openFinishedQueue: () => {},
  endRound: () => {},
  endRun: () => {},
  kill: () => {},
};

let addonLoad = null;

/** The addon's loader, outside core/: named by a URL, so that the core's type check does not follow it into Node's code. */
const ADDON_LOADER = new URL("../../native/solder-io-node/solder-io.mjs", import.meta.url).href;

/** The addon, loaded once; only in Node, since a page cannot load native code. */
async function engineAddon() {
  addonLoad ??= import(ADDON_LOADER).then(({ loadEngineAddon }) => loadEngineAddon());
  return addonLoad;
}

/**
 * Whether this host's JavaScript reaches wasmtime's memory by calls: when `SOLDER_ENGINE_MEMORY` says "calls", or when
 * its V8 refuses an external buffer (Electron's sandbox, DT-114).
 */
function reachesMemoryByCalls(addon) {
  const asked = globalThis.process?.env?.SOLDER_ENGINE_MEMORY;
  if (asked) return asked === "calls";
  const probe = addon.engineNewMemory(1, 1);
  try {
    addon.engineMemoryBuffer(probe);
    return false;
  } catch {
    return true;
  } finally {
    addon.engineForgetMemory(probe);
  }
}

/** How this process makes a memory of `id`: by calls where buffers are refused or calls are asked for, else over a buffer. */
function memoryMaker(addon) {
  if (!reachesMemoryByCalls(addon)) return (id) => new BufferMemory(addon, id);
  const callsAddon = addonForCalls(addon);
  return (id) => new CallsMemory(callsAddon, id);
}

/** Throws unless the addon's Rust answers the host contract this JavaScript compiles against (DT-126 §4). */
function checkAddonContract(addon) {
  // An addon older than the contract has no such function.
  const version = addon.engineHostContract?.() ?? "none";
  if (version !== HOST_CONTRACT_VERSION) throw new Error(`Solder's engine answers host contract ${version}, and its JavaScript compiles for ${HOST_CONTRACT_VERSION}: the addon is from another version of Solder (DT-126 §4).`);
}

/** The wasmtime engine over a loaded addon. */
function wasmtimeEngineOver(addon) {
  checkAddonContract(addon);
  const withMemory = (exports, imports) => ({ ...exports, memoria: imports.env.memory });
  const memoryOver = memoryMaker(addon);
  return {
    name: "wasmtime",
    /** The addon, whose Rust host can take a whole Run (rust-host.ts). */
    runAddon: addon,
    newMemory: (initialPages, maximumPages = MAXIMUM_PAGES) => {
      const id = addon.engineNewMemory(initialPages, maximumPages);
      // The editor's engine session (one per window) names its group, so that it can be killed from outside (DT-114 §5).
      if (globalThis.solderEngineGroup !== undefined) addon.engineJoinGroup(id, globalThis.solderEngineGroup);
      return memoryOver(id);
    },
    instantiate: async (bytes, imports) => withMemory(addon.engineInstantiate(bytes, imports), imports),
    /** The module goes to the threads as its bytes (the addon compiles it once per process), the memory as its id. */
    forThreads: async (bytes, memory) => ({ bytes, memoryId: memory.engineMemoryId }),
    instantiateOnThread: ({ bytes }, imports) => withMemory(addon.engineInstantiate(bytes, imports), imports),
    memoryOnThread: ({ memoryId }) => memoryOver(memoryId),
    shareWithThreads: (memory) => memory.shareWithThreads(),
    /**
     * Opens the Run's queue of finished operations (DT-128 §2): the imports answered in Rust that wait (VISA) finish
     * there, and `onFinished` is called on this thread to drain it. An addon older than the queue (the Windows one until
     * it is rebuilt) answers those imports through the bridges, and has none.
     */
    openFinishedQueue: (memory, onFinished) => addon.engineOpenFinishedQueue?.(memory.engineMemoryId, onFinished),
    /** A round of Run Continuously ended and another follows: the files it left open are closed, as at the end of a Run (DT-142 §5). */
    endRound: (memory) => addon.engineEndRound(memory.engineMemoryId),
    endRun: (memory) => addon.engineForgetMemory(memory.engineMemoryId),
    /** The abort of last resort (DT-114 §5): every clump of the Run traps at its next check. */
    kill: (memory) => addon.engineKillRun(memory.engineMemoryId),
    nativeImports: () => addon.engineNativeImports(),
  };
}

let wasmtimeEngine = null;

/** The engine named `name` ("v8" or "wasmtime"): one object per engine, so a test may wrap one of its steps. */
export async function engineNamed(name = defaultEngineName()) {
  if (name === "v8") return v8Engine;
  if (name === "wasmtime") return (wasmtimeEngine ??= wasmtimeEngineOver(await engineAddon()));
  throw new Error(`There is no engine "${name}": the engines are ${ENGINE_NAMES.join(" and ")}.`);
}

/** The engine on a pool thread, loaded with what the coordinator sent: synchronous once the addon is loaded. */
export const engineForThread = (name) => engineNamed(name);
