// The Rust host of a Run (native/solder-engine/src/run_host, DT-145 §8) seen from its caller. That it gives what the
// JavaScript host gives is checked by the core's and the end-to-end tests, which `npm test` runs on it too; here is what
// only it does.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { arrayOfStringsToPath } from "../../core/model/paths.ts";
import { engineNamed } from "../../core/runtime/engines.mjs";
import { encodeFlatValue } from "../../core/runtime/flat-value-codec.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const ON_RUST = { engine: "wasmtime", runHost: "rust" };

function compiled(vi) {
  const result = compilar(vi.g, CAT);
  assert.ok(!result.errores, JSON.stringify(result.errores));
  return result;
}

/** A loop that shows the control `number` until the control `stop` is TRUE, a turn every 2 ms. */
const loopUntilStopped = () =>
  buildOVI(CAT, (b) => {
    b.loop("loop", "while-loop");
    b.node("stop", "bool-control", undefined, "loop");
    b.node("number", "control", { type: "i32" }, "loop");
    b.node("shown", "indicator", { type: "i32" }, "loop");
    b.node("ms", "const", { value: 2, type: "u32" }, "loop");
    b.node("wait", "wait-ms", undefined, "loop");
    b.wire("stop.result", "loop:stop.stop");
    b.wire("number.result", "shown.value");
    b.wire("ms.result", "wait.ms");
  });

test("a Run that asks for the Rust host goes on it, with a thread for each port", async () => {
  const { runAddon } = await engineNamed("wasmtime");
  const startRun = runAddon.engineRunStart;
  const threads = [];
  const vi = buildOVI(CAT, (b) => {
    b.node("two", "const", { value: 2, type: "i32" });
    b.node("shown", "indicator", { type: "i32" });
    b.wire("two.result", "shown.value");
  });
  runAddon.engineRunStart = (bytes, start, onEvent) => {
    threads.push(start.threads);
    return startRun(bytes, start, onEvent);
  };
  try {
    const closed = [];
    const ports = [0, 1, 2].map((port) => ({ close: () => closed.push(port) }));
    const written = await ejecutar(compiled(vi), {}, { ...ON_RUST, poolPorts: ports });
    assert.deepEqual(written, { [vi.id.shown]: 2 });
    assert.deepEqual(threads, [3]);
    assert.deepEqual(closed, [0, 1, 2], "the ports of the JavaScript pool, which it does not use, are let go");
  } finally {
    runAddon.engineRunStart = startRun;
  }
});

test("an Abort that comes before the Run is ready stops it, and so does one already pressed", async () => {
  const module = compiled(loopUntilStopped());
  const pressed = new AbortController();
  pressed.abort();
  await assert.rejects(ejecutar(module, {}, { ...ON_RUST, senal: pressed.signal }), (error) => error.abortado === true);
  const early = new AbortController();
  const run = ejecutar(module, {}, { ...ON_RUST, senal: early.signal });
  queueMicrotask(() => early.abort());
  await assert.rejects(run, (error) => error.abortado === true);
});

test("a viewer's malformed block does not take another viewer's with it, though both wait for the same pass", async () => {
  const vi = loopUntilStopped();
  const module = compiled(vi);
  const { runAddon } = await engineNamed("wasmtime");
  const entry = (name, value, byteCount = value.length) => {
    const index = module.controles.findIndex((control) => control.nodo === vi.id[name]);
    return new Uint8Array([...encodeFlatValue("i32", index), ...encodeFlatValue("i32", byteCount), ...value]);
  };
  // The first claims more bytes than it has, which ends the walk of its block; the others are in blocks of their own.
  const blocks = [entry("number", encodeFlatValue("i32", 7), 1000), entry("number", encodeFlatValue("i32", 7)), entry("stop", encodeFlatValue("i32", 1))];
  const refused = [];
  let run = null;
  const write = runAddon.engineRunWrite;
  runAddon.engineRunWrite = (number, block) => {
    run ??= number;
    write(number, block);
  };
  try {
    const inbox = {
      take() {
        if (!blocks.length) return null;
        const [first, ...others] = blocks.splice(0, 2);
        // Once the Run's number is known, the block given back here and the other go one right after the other.
        queueMicrotask(() => others.forEach((block) => write(run, block)));
        return first;
      },
      noteRefused: (count) => refused.push(count),
    };
    const written = await ejecutar(module, { [vi.id.number]: 1, [vi.id.stop]: false }, { ...ON_RUST, inbox });
    assert.equal(written[vi.id.shown], 7);
    assert.deepEqual(refused.slice(0, 2), [1, 0]);
  } finally {
    runAddon.engineRunWrite = write;
  }
});

test("an automatic error nobody is asked about ends the Run with the error", async () => {
  // Open on a file that is not there, its error out unwired.
  const vi = buildOVI(CAT, (b) => {
    b.node("name", "path-constant", { value: arrayOfStringsToPath(["no-such-folder", "no-such-file"], false) });
    b.node("open", "open-create-replace-file");
    b.wire("name.result", "open.file-path");
  });
  await assert.rejects(ejecutar(compiled(vi), {}, ON_RUST), (error) => error.error.code === 7);
});

for (const runHost of ["javascript", "rust"]) {
  test(`a control the last Run left disabled starts the next one with the value the window gives (${runHost} host)`, async () => {
    const vi = buildOVI(CAT, (b) => {
      b.node("number", "control", { type: "i32" });
      b.node("shown", "indicator", { type: "i32" });
      b.wire("number.result", "shown.value");
      b.node("grey", "const", { value: 2, type: "u8" });
      b.node("node", "property-node", { class: "Numeric", link: b.nodeName("number"), rows: [{ property: "Disabled", write: true }] });
      b.wire("grey.result", "node.row-0");
    });
    const module = compiled(vi);
    const estado = {};
    const shownFor = async (value) => (await ejecutar(module, { [vi.id.number]: value }, { engine: "wasmtime", runHost, estado }))[vi.id.shown];
    assert.equal(await shownFor(1), 1);
    assert.equal(await shownFor(2), 2);
  });
}
