// wasmtime's memory as the runtime sees it (DT-114 §3, amendment of 2026-12-09): two classes, one per way of reaching
// it, chosen once per process. In Node the pages are an external ArrayBuffer the runtime views directly; Electron's V8
// refuses external buffers, and there every access is a call to the addon. Each memory brings its own access
// (memory-access.mjs), through which the runtime reads, writes and grows it.
//
// Both keep `engineMemoryId`, which names the memory to the addon, and `engineSizeCell`, the memory's size in bytes
// that the addon writes before every import and after every export and reads by that name (engine.rs).

import { GROW_PAST_MAXIMUM, bufferAccess, callsAccess } from "./memory-access.mjs";

/** The addon's functions a memory reached by calls may use: no `engineMemoryBuffer` among them. */
const CALLS_FUNCTIONS = [
  "engineMemorySize",
  "engineMemoryGrow",
  "engineMemoryGet",
  "engineMemorySet",
  "engineMemoryGetI64",
  "engineMemorySetI64",
  "engineMemoryRead",
  "engineMemoryReadHandle",
  "engineMemoryWrite",
  "engineMemoryAtomic32",
  "engineMemoryAtomic64",
];

/** The addon narrowed to `CALLS_FUNCTIONS`, so that asking it for a buffer cannot be written by mistake. */
export const addonForCalls = (addon) => Object.freeze(Object.fromEntries(CALLS_FUNCTIONS.map((name) => [name, addon[name].bind(addon)])));

/** wasmtime's memory over an external buffer (Node): a `WebAssembly.Memory` as the runtime knows it. */
export class BufferMemory {
  constructor(addon, id) {
    this.addon = addon;
    this.engineMemoryId = id;
    this.engineSizeCell = new Float64Array([addon.engineMemorySize(id)]);
    this.view = null;
    /** Whether threads of a pool run on it: then they may grow it at any moment, and the size cell follows only ours. */
    this.grownByThreads = false;
    this.access = bufferAccess(this);
  }
  get buffer() {
    if (this.grownByThreads) this.engineSizeCell[0] = this.addon.engineMemorySize(this.engineMemoryId);
    if (this.view?.byteLength !== this.engineSizeCell[0]) this.refreshView();
    return this.view;
  }
  refreshView() {
    this.engineSizeCell[0] = this.addon.engineMemorySize(this.engineMemoryId);
    this.view = this.addon.engineMemoryBuffer(this.engineMemoryId);
  }
  grow(pages) {
    const before = this.addon.engineMemoryGrow(this.engineMemoryId, pages);
    if (before < 0) throw new RangeError(GROW_PAST_MAXIMUM);
    this.refreshView();
    return before;
  }
  shareWithThreads() {
    this.grownByThreads = true;
  }
}

/**
 * wasmtime's memory reached by calls (Electron): no buffer and no view, only its access, over an addon narrowed to
 * what calls need. Every call asks the addon, so another thread's growth needs nothing here.
 */
export class CallsMemory {
  constructor(callsAddon, id) {
    this.engineMemoryId = id;
    this.engineSizeCell = new Float64Array([callsAddon.engineMemorySize(id)]);
    this.access = callsAccess(callsAddon, id);
  }
  shareWithThreads() {}
}
