// The store of globals as a Run on V8 reaches it (DT-116 §4): the engine's store, in Rust, through Solder's addon in
// Node or through the I/O process in a page (io-protocol.mjs). A Run on wasmtime reaches the same store natively for
// its reads and writes (native/solder-engine/src/native_imports.rs) and through here only to find its items' slots.
// Nothing here keeps a value: the bytes are the module's flat values (core/compiler/flat-values.mjs), moved as they are.

import { GLOBAL_ABSENT } from "../compiler/global-variables.mjs";
/** Solder's I/O loader, outside core/: named by a URL, so that the core's type check does not follow it into Node's code. */
const SOLDER_IO_LOADER = new URL("../../native/solder-io-node/solder-io.mjs", import.meta.url).href;

/** The operations a store of globals has, as the addon and the I/O process name them. */
const STORE_OPERATIONS = ["globalSlot", "globalRead", "globalWrite", "globalInit"];

const offersTheStore = (io) => !!io && STORE_OPERATIONS.every((operation) => typeof io[operation] === "function");

/** What a store-of-globals import answers when it is done, as native_imports.rs does. */
const ANSWERED = 0;

/**
 * The store a Run uses: the one its options give, the I/O's when it serves one, or in Node the addon's. Null where
 * there is none (a page with no I/O process yet): a Run that uses globals then fails as it starts.
 * @param {{ globals?: object, io?: object }} options
 */
export async function globalStoreFor({ globals, io }) {
  if (globals) return globals;
  if (offersTheStore(io)) return io;
  if (!globalThis.process?.versions?.node) return null;
  const solderIo = (await import(SOLDER_IO_LOADER)).loadSolderIo();
  return offersTheStore(solderIo) ? solderIo : null;
}

/** Writes into each item's cell its slot in the store, before the Run's first clump. */
export async function bindGlobalItems(store, globalItems, memoryView) {
  if (!globalItems?.length) return;
  if (!store) throw new Error("This Run uses globals, and there is no store of globals to keep them (DT-116).");
  for (const { globalKey, signature, slotCell } of globalItems) memoryView().setInt32(slotCell, await store.globalSlot(globalKey, signature), true);
}

/**
 * The three imports of the store, each `(slot, cell) → ANSWERED | GLOBAL_ABSENT | Promise` as an external wait:
 * `readBytes(cell)` and `putBytes(cell, bytes)` move a string block's bytes (createHostFunctions).
 */
export function createGlobalFunctions({ store, host }) {
  const { readBytes, putBytes } = host;
  const settle = (answer, then) => (answer && typeof answer.then === "function" ? answer.then(then) : then(answer));
  return {
    global_read: (slot, cell) =>
      settle(store.globalRead(slot), (bytes) => {
        if (bytes == null) return GLOBAL_ABSENT;
        putBytes(cell, bytes);
        return ANSWERED;
      }),
    global_write: (slot, cell) => settle(store.globalWrite(slot, readBytes(cell)), () => ANSWERED),
    global_init: (slot, cell) => settle(store.globalInit(slot, readBytes(cell)), () => ANSWERED),
  };
}

export const GLOBAL_FUNCTION_NAMES = ["global_read", "global_write", "global_init"];
