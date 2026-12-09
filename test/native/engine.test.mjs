// The two engines (DT-114) answer a module the same way: what the WebAssembly JavaScript API promises the runtime
// relies on, checked on V8 and on wasmtime with one hand-made module.

import assert from "node:assert/strict";
import { test } from "node:test";

import { encodeModuleForTests } from "./engine-module.mjs";
import { defaultEngineName, engineNamed } from "../../core/runtime/engines.mjs";
import { memoryAccess } from "../../core/runtime/memory-access.mjs";

const ENGINES = ["v8", "wasmtime"];

/** The module and fresh imports over a new memory of `engine`. */
async function instantiate(engineName, bridges) {
  const engine = await engineNamed(engineName);
  const memory = engine.newMemory(1);
  const exports = await engine.instantiate(encodeModuleForTests(), { env: { memory }, js: bridges });
  return { engine, memory, exports };
}

for (const engineName of ENGINES) {
  test(`${engineName}: an import's result and a store are seen by the module and by JavaScript`, async () => {
    const { engine, memory, exports } = await instantiate(engineName, { twice: (x) => 2 * x, again: () => 0, fail: () => 0 });
    assert.equal(exports.call_twice(21), 42);
    exports.store(16, 7);
    const access = memoryAccess(memory);
    assert.equal(access.load32(16), 7, "the module's store is in the memory JavaScript sees");
    access.view().setInt32(20, 9, true);
    assert.equal(exports.load(20), 9, "and JavaScript's write is in the module's");
    engine.endRun(memory);
  });

  test(`${engineName}: an exception thrown by an import reaches the export's caller as the same object`, async () => {
    const thrown = Object.assign(new Error("from the import"), { abortado: true });
    const { engine, memory, exports } = await instantiate(engineName, { twice: () => 0, again: () => 0, fail: () => { throw thrown; } });
    assert.throws(() => exports.call_fail(), (error) => error === thrown);
    assert.equal(exports.call_twice(1), 0, "and the instance goes on working");
    engine.endRun(memory);
  });

  test(`${engineName}: an import may call the instance's exports again`, async () => {
    let exports = null;
    const bridges = { twice: () => 0, fail: () => 0, again: (x) => exports.load(x) + exports.call_twice(0) + 1 };
    ({ exports } = await instantiate(engineName, bridges));
    exports.store(32, 41);
    assert.equal(exports.call_again(32), 42);
  });

  test(`${engineName}: a trap is a WebAssembly.RuntimeError in V8's words`, async () => {
    const { exports } = await instantiate(engineName, { twice: () => 0, again: () => 0, fail: () => 0 });
    assert.throws(() => exports.divide(1, 0), (error) => error instanceof WebAssembly.RuntimeError && /divide by zero/.test(error.message));
    assert.throws(() => exports.trap(), (error) => error instanceof WebAssembly.RuntimeError && /unreachable/.test(error.message));
  });

  test(`${engineName}: an i64 crosses as a BigInt and an i32 result is taken by ToInt32`, async () => {
    const { exports } = await instantiate(engineName, { twice: () => 4294967295 + 2, again: () => 0, fail: () => 0 });
    assert.equal(exports.call_twice(0), 1, "4294967297 wraps to 1");
    assert.equal(exports.add64(2n ** 62n, 1n), 2n ** 62n + 1n);
  });
}

test("wasmtime: the abort of last resort stops a clump that never parks", async () => {
  const { memory, exports } = await instantiate("wasmtime", { twice: () => 0, again: () => 0, fail: () => 0 });
  const started = performance.now();
  // The kill comes from a timer of this thread, which cannot run while the loop holds it: a second thread kills it.
  const { Worker } = await import("node:worker_threads");
  const killer = new Worker(`
    const { workerData } = require("node:worker_threads");
    setTimeout(() => require(workerData.addon).engineKillRun(workerData.memory), 50);`, { eval: true, workerData: { addon: (await import("../../native/solder-io-node/solder-io.mjs")).ADDON_PATH, memory: memory.engineMemoryId } });
  assert.throws(() => exports.spin(), (error) => error instanceof WebAssembly.RuntimeError);
  assert.ok(performance.now() - started < 5000, "it stopped soon after the kill");
  await killer.terminate();
});

test("the engine the tests ask for with SOLDER_ENGINE is the one that runs", async () => {
  const asked = defaultEngineName();
  const { memory } = await instantiate(asked, { twice: () => 0, again: () => 0, fail: () => 0 });
  assert.equal(memory instanceof WebAssembly.Memory, asked === "v8", `SOLDER_ENGINE=${asked} gives ${asked}'s memory`);
});

test("a release refuses an addon built without the engine", async () => {
  const { addonCarriesEngine } = await import("../../scripts/build-native.mjs");
  const { ADDON_PATH } = await import("../../native/solder-io-node/solder-io.mjs");
  const { pathToFileURL } = await import("node:url");
  const { mkdtempSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const path = await import("node:path");
  assert.ok(addonCarriesEngine(pathToFileURL(ADDON_PATH)), "the addon built for the tests carries the engine");
  const older = path.join(mkdtempSync(path.join(tmpdir(), "solder-addon-")), "older.node");
  writeFileSync(older, "an addon of 0.15 with VISA and files only");
  assert.equal(addonCarriesEngine(pathToFileURL(older)), false);
});

test("wasmtime's memory by calls answers what a DataView answers, and refuses what a DataView refuses", async () => {
  // The reference is a DataView over a plain ArrayBuffer given the same bytes, not one over the engine's pages, so the
  // test runs where external buffers are refused too (Electron, DT-114 amendment of 2026-12-09).
  const { engineNamed: named } = await import("../../core/runtime/engines.mjs");
  const engine = await named("wasmtime");
  const addon = (await import("../../native/solder-io-node/solder-io.mjs")).loadEngineAddon();
  const { callsAccess } = await import("../../core/runtime/memory-access.mjs");
  const memory = engine.newMemory(1);
  const access = callsAccess(addon, memory.engineMemoryId);
  const byCalls = access.view();
  const WIDTH = 8;
  const reference = () => new DataView(new ArrayBuffer(WIDTH));
  const cases = [["Int8", -5], ["Uint8", 250], ["Int16", -30000], ["Uint16", 65000], ["Int32", -2], ["Uint32", 4294967295], ["Float32", 1.5], ["Float64", Math.PI]];
  for (const [kind, value] of cases) {
    const written = reference();
    written[`set${kind}`](0, value, true);
    byCalls[`set${kind}`](64, value, true);
    assert.deepEqual(access.bytes(64, WIDTH), new Uint8Array(written.buffer), `${kind} written by calls`);
    access.setBytes(72, new Uint8Array(written.buffer));
    assert.equal(byCalls[`get${kind}`](72, true), written[`get${kind}`](0, true), `${kind} read by calls`);
  }
  byCalls.setInt32(80, -1, true);
  assert.equal(byCalls.getUint32(80, true), 4294967295, "a number is wrapped as a DataView wraps it");
  byCalls.setBigInt64(88, -3n, true);
  const wide = reference();
  wide.setBigInt64(0, -3n, true);
  assert.deepEqual(access.bytes(88, WIDTH), new Uint8Array(wide.buffer));
  assert.throws(() => byCalls.getInt32(65536 - 2, true), /outside the bounds/);
  engine.endRun(memory);
});
