// The two engines a Run may execute on (DT-113 §4, DT-114 §7): V8's own WebAssembly, and wasmtime inside Solder's
// addon. Both give the runtime the same four things: a shared memory, an instance of the module on this thread, what
// to hand a pool thread so that it makes its own instance over the same memory, and the end of a Run's memory.
//
// wasmtime's memory belongs to wasmtime: in Node the runtime sees it as an ArrayBuffer over its pages (an external
// buffer, refreshed when the memory grows); Electron refuses external buffers, and there it is reached by calls
// (memory-access.mjs). `SOLDER_ENGINE_MEMORY=calls` reaches it by calls in Node too, as the tests of that path do.

import { HOST_CONTRACT_VERSION } from "../compiler/host-imports.mjs";
import { MAXIMUM_PAGES } from "../compiler/runtime-functions.mjs";
import { callsAccess } from "./memory-access.mjs";

export const ENGINE_NAMES = ["v8", "wasmtime"];

/** The engine of a Run when none is asked for: `SOLDER_ENGINE` in Node, V8 otherwise and by default. */
export const defaultEngineName = () => globalThis.process?.env?.SOLDER_ENGINE || "v8";

const v8Engine = {
  name: "v8",
  newMemory: (initialPages) => new WebAssembly.Memory({ initial: initialPages, maximum: MAXIMUM_PAGES, shared: true }),
  instantiate: async (bytes, imports) => (await WebAssembly.instantiate(bytes, imports)).instance.exports,
  /** What a pool thread gets to instantiate the module: V8 shares the compiled module between workers. */
  forThreads: async (bytes, memory) => ({ module: await WebAssembly.compile(bytes), memory }),
  instantiateOnThread: ({ module }, imports) => new WebAssembly.Instance(module, imports).exports,
  memoryOnThread: ({ memory }) => memory,
  endRun: () => {},
  kill: () => {},
};

/**
 * A memory of the engine as the runtime uses a `WebAssembly.Memory`: `buffer` (the pages as they are now) and
 * `grow(pages)`. `engineMemoryId` names it to the addon, which links it into each instance.
 */
class EngineMemory {
  constructor(addon, id, byCalls) {
    this.addon = addon;
    this.engineMemoryId = id;
    /** The memory's size in bytes, which the addon writes before every import and after every export (DT-114 §3). */
    this.engineSizeCell = new Float64Array([addon.engineMemorySize(id)]);
    this.view = null;
    /** Whether other threads run on this memory: then they may grow it at any moment (a pool's coordinator). */
    this.sharedWithThreads = false;
    /** Where the memory is reached by calls, the access memory-access.mjs takes instead of a buffer. */
    if (byCalls) this.engineAccess = callsAccess(addon, id);
  }
  get buffer() {
    if (this.engineAccess) throw new Error("This memory is reached through calls to the engine (DT-114 §3): use memory-access.mjs.");
    // The size cell follows only this thread's instance; a pool thread may have grown the memory since.
    if (this.sharedWithThreads) this.engineSizeCell[0] = this.addon.engineMemorySize(this.engineMemoryId);
    if (this.view?.byteLength !== this.engineSizeCell[0]) this.refreshView();
    return this.view;
  }
  refreshView() {
    this.engineSizeCell[0] = this.addon.engineMemorySize(this.engineMemoryId);
    this.view = this.addon.engineMemoryBuffer(this.engineMemoryId);
  }
  grow(pages) {
    const before = this.addon.engineMemoryGrow(this.engineMemoryId, pages);
    if (before < 0) throw new RangeError("WebAssembly.Memory.grow(): Maximum memory size exceeded");
    this.refreshView();
    return before;
  }
}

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
  const byCalls = reachesMemoryByCalls(addon);
  return {
    name: "wasmtime",
    memoryByCalls: byCalls,
    newMemory: (initialPages) => {
      const id = addon.engineNewMemory(initialPages, MAXIMUM_PAGES);
      // The editor's engine session (one per window) names its group, so that it can be killed from outside (DT-114 §5).
      if (globalThis.solderEngineGroup !== undefined) addon.engineJoinGroup(id, globalThis.solderEngineGroup);
      return new EngineMemory(addon, id, byCalls);
    },
    instantiate: async (bytes, imports) => withMemory(addon.engineInstantiate(bytes, imports), imports),
    /** The module goes to the threads as its bytes (the addon compiles it once per process), the memory as its id. */
    forThreads: async (bytes, memory) => ({ bytes, memoryId: memory.engineMemoryId }),
    instantiateOnThread: ({ bytes }, imports) => withMemory(addon.engineInstantiate(bytes, imports), imports),
    memoryOnThread: ({ memoryId }) => new EngineMemory(addon, memoryId, byCalls),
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
