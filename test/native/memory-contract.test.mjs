// One contract for the three memories a Run may have (DT-114, amendment of 2026-12-09 §4): V8's WebAssembly.Memory,
// wasmtime's over an external buffer and wasmtime's reached by calls. The same cases run on each through its access,
// so none of them drifts from the others; V8's is the reference. wasmtime's by buffer is left out where the host
// refuses external buffers (Electron), as the engine never makes one there.

import assert from "node:assert/strict";
import { test } from "node:test";
import { MAXIMUM_PAGES } from "../../core/compiler/runtime-functions.mjs";
import { BufferMemory, CallsMemory, addonForCalls } from "../../core/runtime/engine-memories.mjs";
import { GROW_PAST_MAXIMUM, memoryAccess, memorySnapshot } from "../../core/runtime/memory-access.mjs";
import { loadEngineAddon } from "../../native/solder-io-node/solder-io.mjs";

const PAGE_BYTES = 65536;
const addon = loadEngineAddon();

/** Whether this host gives external buffers: plain Node does, Electron's V8 does not. */
function hostGivesBuffers() {
  const probe = addon.engineNewMemory(1, 1);
  try {
    addon.engineMemoryBuffer(probe);
    return true;
  } catch {
    return false;
  } finally {
    addon.engineForgetMemory(probe);
  }
}

/** Each kind of memory: how to make one of `pages`, how another thread grows it, and how it is let go. */
const KINDS = {
  "V8's memory": {
    make: (pages) => new WebAssembly.Memory({ initial: pages, maximum: MAXIMUM_PAGES, shared: true }),
    growElsewhere: (memory, pages) => memory.grow(pages),
    forget: () => {},
  },
  "wasmtime's memory over a buffer": {
    skip: !hostGivesBuffers() && "this host refuses external buffers",
    make: (pages) => new BufferMemory(addon, addon.engineNewMemory(pages, MAXIMUM_PAGES)),
    growElsewhere: (memory, pages) => addon.engineMemoryGrow(memory.engineMemoryId, pages),
    forget: (memory) => addon.engineForgetMemory(memory.engineMemoryId),
  },
  "wasmtime's memory by calls": {
    make: (pages) => new CallsMemory(addonForCalls(addon), addon.engineNewMemory(pages, MAXIMUM_PAGES)),
    growElsewhere: (memory, pages) => addon.engineMemoryGrow(memory.engineMemoryId, pages),
    forget: (memory) => addon.engineForgetMemory(memory.engineMemoryId),
  },
};

/** Runs `check` on a fresh memory of `kind` with `pages` pages, letting it go after. */
async function withMemory(kind, pages, check) {
  const memory = kind.make(pages);
  try {
    await check(memory, memoryAccess(memory));
  } finally {
    kind.forget(memory);
  }
}

for (const [name, kind] of Object.entries(KINDS)) {
  test(`${name}: grow answers the pages before and the length follows`, { skip: kind.skip }, () =>
    withMemory(kind, 1, (memory, access) => {
      assert.equal(access.grow(2), 1);
      assert.equal(access.byteLength(), 3 * PAGE_BYTES);
      assert.equal(access.grow(0), 3);
    }));

  test(`${name}: after growing, it reads and writes past the old end`, { skip: kind.skip }, () =>
    withMemory(kind, 1, (memory, access) => {
      access.view().setInt32(PAGE_BYTES - 4, -7, true);
      access.grow(1);
      access.view().setInt32(PAGE_BYTES + 8, 123456, true);
      access.setBytes(2 * PAGE_BYTES - 3, Uint8Array.of(1, 2, 3));
      assert.equal(access.view().getInt32(PAGE_BYTES - 4, true), -7, "what was there before growing stays");
      assert.equal(access.view().getInt32(PAGE_BYTES + 8, true), 123456);
      assert.deepEqual(access.bytes(2 * PAGE_BYTES - 3, 3), Uint8Array.of(1, 2, 3));
    }));

  test(`${name}: a snapshot is restored into a fresh, smaller memory, as a second Run does (DT-045)`, { skip: kind.skip }, () =>
    withMemory(kind, 1, async (first, firstAccess) => {
      firstAccess.grow(2);
      firstAccess.view().setFloat64(2 * PAGE_BYTES + 16, Math.E, true);
      const snapshot = memorySnapshot(firstAccess);
      await withMemory(kind, 1, (second, secondAccess) => {
        secondAccess.grow((snapshot.byteLength - secondAccess.byteLength()) / PAGE_BYTES);
        secondAccess.setBytes(0, snapshot);
        assert.equal(secondAccess.view().getFloat64(2 * PAGE_BYTES + 16, true), Math.E);
        assert.deepEqual(memorySnapshot(secondAccess), snapshot);
      });
    }));

  test(`${name}: what another thread grew is seen at once`, { skip: kind.skip }, () =>
    withMemory(kind, 1, (memory, access) => {
      memory.shareWithThreads?.();
      kind.growElsewhere(memory, 1);
      assert.equal(access.byteLength(), 2 * PAGE_BYTES);
      access.view().setUint8(2 * PAGE_BYTES - 1, 9);
      assert.equal(access.bytes(2 * PAGE_BYTES - 1, 1)[0], 9);
    }));

  test(`${name}: growing past the maximum fails with V8's words`, { skip: kind.skip }, () =>
    withMemory(kind, 1, (memory, access) => {
      assert.throws(() => access.grow(MAXIMUM_PAGES), { name: "RangeError", message: GROW_PAST_MAXIMUM });
      assert.equal(access.byteLength(), PAGE_BYTES, "a failed grow leaves the memory as it was");
    }));
}

test("a memory by calls is given no way to ask for a buffer", () => {
  assert.equal(addonForCalls(addon).engineMemoryBuffer, undefined);
  withMemory(KINDS["wasmtime's memory by calls"], 1, (memory) => assert.equal(memory.buffer, undefined));
});
