// What a Run held is let go once it is over (DT-114): its instance is garbage, though the functions the module calls remember
// the whole Run and the instance needs them. On wasmtime each instance left behind kept its memory, 4 GB of addresses.

import assert from "node:assert/strict";
import { test } from "node:test";
import { setFlagsFromString } from "node:v8";
import { runInNewContext } from "node:vm";

import { compilar } from "../../core/compiler/compiler.ts";
import { engineNamed } from "../../core/runtime/engines.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const RUNS = 20;
/** The last one or two may still be reached from a stack or a timer that has not run yet. */
const STILL_REACHED = 2;

setFlagsFromString("--expose-gc");
const collectGarbage = runInNewContext("gc");
const nextTurn = () => new Promise((resolve) => setImmediate(resolve));

/** Collects until nothing more is freed: a finalizer runs at a later turn, and what it frees frees more. */
async function collectAll() {
  for (let pass = 0; pass < 6; pass++) {
    collectGarbage();
    await nextTurn();
  }
}

test("the instance of a Run that is over is let go", async () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("number", "num-const", { type: "i32", value: 12345 });
    b.node("text", "number-to-decimal-string");
    b.wire("number.result", "text.number");
    b.node("length", "string-length");
    b.wire("text.decimal-integer-string", "length.string");
    b.node("out", "indicator", { type: "i32" });
    b.wire("length.length", "out.value");
  });
  const compiled = compilar(ovi.g, CAT);
  const engine = await engineNamed();
  const { instantiate } = engine;
  const instances = [];
  engine.instantiate = async (...given) => {
    const exports = await instantiate(...given);
    instances.push(new WeakRef(exports.run_thread));
    return exports;
  };
  try {
    // On the JavaScript host: the Rust one makes no instance JavaScript sees.
    for (let run = 0; run < RUNS; run++) assert.equal((await ejecutar(compiled, {}, { runHost: "javascript" }))[ovi.id.out], 5);
  } finally {
    engine.instantiate = instantiate;
  }
  assert.equal(instances.length, RUNS);
  await collectAll();
  const alive = instances.filter((instance) => instance.deref()).length;
  assert.ok(alive <= STILL_REACHED, `${alive} of ${RUNS} instances are still held`);
});
