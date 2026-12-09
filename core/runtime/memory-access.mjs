// How the JavaScript runtime reads and writes a Run's memory (DT-114 §3): one seam over three memories. V8's
// `WebAssembly.Memory` and wasmtime's memory in Node are an ArrayBuffer the runtime views directly; in Electron,
// whose V8 refuses an external buffer, wasmtime's memory is reached through calls to the addon. Every access of the
// runtime goes through here, so the same host functions run on the three.
//
// `view()` answers what a DataView over the memory answers (little-endian always, as WebAssembly is), `bytes` copies
// bytes out and `setBytes` copies them in, `handleBytes` copies the bytes of the block a handle points to (a string or
// a path, DT-042 b), the atomics are the ones the panel's records need (DT-063 §10), and `grow(pages)` grows the memory
// as WebAssembly.Memory.grow does, answering its size in pages before (DT-114, amendment of 2026-12-09).

/** What WebAssembly.Memory.grow throws past the maximum, so that both engines fail with the same words (DT-114 §6). */
export const GROW_PAST_MAXIMUM = "WebAssembly.Memory.grow(): Maximum memory size exceeded";

/** The access to `memory`: its own when it brings one (wasmtime's memories), else one over its buffer (V8's). */
export const memoryAccess = (memory) => memory.access ?? bufferAccess(memory);

/** The access over a memory whose `buffer` is the memory itself, looked at again each time since it may grow. */
export function bufferAccess(memory) {
  const int32 = () => new Int32Array(memory.buffer);
  const int64 = () => new BigInt64Array(memory.buffer);
  return {
    view: () => new DataView(memory.buffer),
    bytes: (address, length) => new Uint8Array(memory.buffer, address, length).slice(),
    handleBytes: (handle) => {
      // A shared memory's `buffer` is a new object at every access: it is taken once.
      const buffer = memory.buffer;
      const view = new DataView(buffer);
      const block = view.getInt32(handle, true);
      return block ? new Uint8Array(buffer, block + 4, view.getInt32(block, true)).slice() : new Uint8Array(0);
    },
    setBytes: (address, bytes) => new Uint8Array(memory.buffer, address, bytes.length).set(bytes),
    byteLength: () => memory.buffer.byteLength,
    load32: (address) => Atomics.load(int32(), address / 4),
    store32: (address, value) => void Atomics.store(int32(), address / 4, value),
    add32: (address, value) => Atomics.add(int32(), address / 4, value),
    load64: (address) => Atomics.load(int64(), address / 8),
    store64: (address, value) => void Atomics.store(int64(), address / 8, value),
    grow: (pages) => memory.grow(pages),
  };
}

/** The kinds of number the addon reads and writes by calls, by the DataView method's name. */
export const NUMBER_KINDS = { Int8: 0, Uint8: 1, Int16: 2, Uint16: 3, Int32: 4, Uint32: 5, Float32: 6, Float64: 7 };

/** The atomic operations on an i32 the addon does by calls. */
export const ATOMIC_OPERATIONS = { load: 0, store: 1, add: 2 };

/**
 * The access to wasmtime's memory `id` through calls to `addon` (Electron): a view whose every get and set is one
 * call, and copies of bytes in and out.
 */
export function callsAccess(addon, id) {
  const grow = (pages) => {
    const before = addon.engineMemoryGrow(id, pages);
    if (before < 0) throw new RangeError(GROW_PAST_MAXIMUM);
    return before;
  };
  const view = { };
  for (const [kind, code] of Object.entries(NUMBER_KINDS)) {
    view[`get${kind}`] = (address) => addon.engineMemoryGet(id, address, code);
    view[`set${kind}`] = (address, value) => addon.engineMemorySet(id, address, code, value);
  }
  view.getBigInt64 = (address) => addon.engineMemoryGetI64(id, address);
  view.getBigUint64 = (address) => BigInt.asUintN(64, addon.engineMemoryGetI64(id, address));
  view.setBigInt64 = (address, value) => addon.engineMemorySetI64(id, address, BigInt.asIntN(64, value));
  view.setBigUint64 = view.setBigInt64;
  return {
    view: () => view,
    bytes: (address, length) => addon.engineMemoryRead(id, address, length),
    handleBytes: (handle) => addon.engineMemoryReadHandle(id, handle),
    setBytes: (address, bytes) => addon.engineMemoryWrite(id, address, bytes),
    byteLength: () => addon.engineMemorySize(id),
    load32: (address) => addon.engineMemoryAtomic32(id, address, ATOMIC_OPERATIONS.load, 0),
    store32: (address, value) => void addon.engineMemoryAtomic32(id, address, ATOMIC_OPERATIONS.store, value),
    add32: (address, value) => addon.engineMemoryAtomic32(id, address, ATOMIC_OPERATIONS.add, value),
    load64: (address) => addon.engineMemoryAtomic64(id, address, ATOMIC_OPERATIONS.load, 0n),
    store64: (address, value) => void addon.engineMemoryAtomic64(id, address, ATOMIC_OPERATIONS.store, value),
    grow,
  };
}

/** The whole memory as bytes, copied: what a Run keeps for the next one (DT-045). */
export const memorySnapshot = (access) => access.bytes(0, access.byteLength());
