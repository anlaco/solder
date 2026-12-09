// The editor runs OVIs on wasmtime unless V8 is asked for (DT-114 §3, amendment of 2026-12-08).

import assert from "node:assert/strict";
import { test } from "node:test";
import { RUN_ENGINES, runEngineAskedFor } from "../../editor/electron/run-engine.mjs";

test("with nothing asked for the editor runs on wasmtime", () => {
  assert.equal(runEngineAskedFor(["electron", "."], {}), RUN_ENGINES.WASMTIME);
});

test("--engine=v8 and SOLDER_ENGINE=v8 are the way back to V8", () => {
  assert.equal(runEngineAskedFor(["electron", ".", "--engine=v8"], {}), RUN_ENGINES.V8);
  assert.equal(runEngineAskedFor(["electron", "."], { SOLDER_ENGINE: "v8" }), RUN_ENGINES.V8);
});

test("the command line wins over the environment", () => {
  assert.equal(runEngineAskedFor(["electron", ".", "--engine=wasmtime"], { SOLDER_ENGINE: "v8" }), RUN_ENGINES.WASMTIME);
  assert.equal(runEngineAskedFor(["electron", ".", "--engine=v8"], { SOLDER_ENGINE: "wasmtime" }), RUN_ENGINES.V8);
});

test("an unknown engine name falls back to wasmtime", () => {
  assert.equal(runEngineAskedFor(["electron", ".", "--engine=spidermonkey"], {}), RUN_ENGINES.WASMTIME);
});
