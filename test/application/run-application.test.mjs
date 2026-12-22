// A built application running (DT-145 steps 3 and 4): the program of native/solder-runtime with the folder the builder
// writes and a screen with no window (fake-screen.mjs), which dies, asks, answers and closes when each test says.

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";

import { applicationFiles } from "../../application/build/application-files.ts";
import { defaultCallLibraryConfig } from "../../core/model/call-library.ts";
import { ERROR } from "../../core/model/types.ts";
import { CAT, RAIZ, buildOVI } from "../helpers.mjs";

const WINDOWS = process.platform === "win32"; // the fake screen is a script, which Windows does not start as a program
const PROGRAM = path.join(RAIZ, "target/debug/solder-run");
const LIBRARY_HOST = path.join(RAIZ, "target/debug/solder-library-host");
const FAKE_SCREEN = fileURLToPath(new URL("./fake-screen.mjs", import.meta.url));
const folders = mkdtempSync(path.join(os.tmpdir(), "solder-applications-"));

before(() => {
  if (!WINDOWS) assert.equal(spawnSync("cargo", ["build", "-q", "-p", "solder-runtime", "-p", "solder-library-host"], { stdio: "inherit", cwd: RAIZ }).status, 0, "solder-run builds");
});
after(() => rmSync(folders, { recursive: true, force: true }));

/** Writes the application of `vi` with a screen that does what `script` says; its folder. */
function application(vi, script) {
  const { files, errors } = applicationFiles({ graph: vi.g, catalog: CAT, oviName: "Test.ovi", title: "Test" });
  assert.ok(files, JSON.stringify(errors));
  const folder = mkdtempSync(path.join(folders, "a-"));
  for (const [name, bytes] of files) {
    mkdirSync(path.dirname(path.join(folder, name)), { recursive: true });
    writeFileSync(path.join(folder, name), bytes);
  }
  writeFileSync(path.join(folder, "fake-screen.json"), JSON.stringify(script));
  const screen = path.join(folder, "solder-screen");
  writeFileSync(screen, `#!${process.execPath}\nimport(${JSON.stringify(FAKE_SCREEN)}).then(({ runFakeScreen }) => runFakeScreen(process.argv[2]));\n`);
  chmodSync(screen, 0o755);
  copyFileSync(LIBRARY_HOST, path.join(folder, "solder-library-host"));
  return folder;
}

/** Runs the application of `folder` to its end: its exit code, what it said and what its screens saw. */
function run(folder) {
  return new Promise((resolve) => {
    const process_ = spawn(PROGRAM, [folder], { stdio: ["ignore", "ignore", "pipe"] });
    let said = "";
    process_.stderr.on("data", (data) => (said += data));
    process_.on("exit", (code) => {
      let log = [];
      try {
        log = readFileSync(path.join(folder, "fake-screen.log"), "utf8").trim().split("\n").map((line) => JSON.parse(line));
      } catch {
        // No screen was opened.
      }
      resolve({ code, said, log });
    });
  });
}

/** A loop of 2 ms that counts, shows the control `number` and charts its turns, until `stop` is TRUE. */
const counting = () =>
  buildOVI(CAT, (b) => {
    b.loop("loop", "while-loop");
    b.node("stop", "bool-control", undefined, "loop");
    b.wire("stop.result", "loop:stop.stop");
    b.node("ms", "const", { value: 2, type: "u32" }, "loop");
    b.node("wait", "wait-ms", undefined, "loop");
    b.wire("ms.result", "wait.ms");
    b.node("turns", "indicator", { type: "i32" }, "loop");
    b.wire("loop:i.i", "turns.value");
    b.node("chart", "waveform-chart", { historyLength: 1024 }, "loop");
    b.wire("loop:i.i", "chart.value");
    b.node("number", "control", { type: "number", value: 1.5 }, "loop");
    b.node("shown", "indicator", { type: "number" }, "loop");
    b.wire("number.result", "shown.value");
  });

/** Compiles `source`, Rust, as the library `name`, in the folder where an application brings its own. */
function bringLibrary(folder, name, source) {
  const libraries = path.join(folder, "libraries");
  mkdirSync(libraries);
  const file = path.join(folders, `${name}.rs`);
  writeFileSync(file, source);
  const compiled = spawnSync("rustc", ["--edition", "2024", "--crate-type", "cdylib", "--crate-name", name, file, "-o", path.join(libraries, `lib${name}.so`)], { stdio: "inherit" });
  assert.equal(compiled.status, 0, `${name} compiles`);
}

/** A node that calls `functionName`, which takes nothing and returns an I32, of the application's library `brought`. */
const callsBrought = (b, name, functionName, owner) =>
  b.node(name, "call-library", { ...defaultCallLibraryConfig(), library: "brought.*", function: functionName, "calling-convention": "c", thread: "any", "return-type": { type: "numeric", "data-type": "i32" }, parameters: [] }, owner);

const did = (log, what) => log.filter((entry) => JSON.stringify(entry.did) === JSON.stringify(what));

test("a screen that dies is opened again with the whole panel, and the Run went on meanwhile", { skip: WINDOWS }, async () => {
  const vi = counting();
  const { turns, chart, number, shown, stop } = vi.id;
  const write = { write: { [number]: 7.25 } };
  const folder = application(vi, {
    lives: [
      { steps: [{ do: write }, { when: { [shown]: 7.25, [turns]: 50 }, do: "crash" }] },
      { steps: [{ when: { [shown]: 7.25 }, do: { write: { [stop]: true } } }, { when: "ended", do: "close" }] },
    ],
  });
  const { code, said, log } = await run(folder);
  assert.equal(code, 0, said);
  assert.equal(log.filter((entry) => entry.opened).length, 2, "two screens");
  const [crash] = did(log, "crash");
  const [seen] = did(log, { write: { [stop]: true } });
  assert.equal(seen.controls[number], 7.25, "the new screen is told what the user of the old one set");
  // The pause before a screen that died young is opened again: a second, at 2 ms a turn.
  assert.ok(seen.shown[turns] > crash.shown[turns] + 200, `${crash.shown[turns]} turns at the crash, ${seen.shown[turns]} when it was seen again`);
  const points = seen.charts[chart];
  assert.ok(points.length >= seen.shown[turns], "the chart comes with its history");
  assert.ok(points.every((point, index) => point === index), "every point once, in order");
  assert.deepEqual(did(log, "close")[0].ended, { how: "done" });
});

test("closing the window aborts the Run and ends the application", { skip: WINDOWS }, async () => {
  const vi = counting();
  const folder = application(vi, { lives: [{ steps: [{ when: { [vi.id.turns]: 5 }, do: "close" }] }] });
  const started = performance.now();
  assert.equal((await run(folder)).code, 0);
  assert.ok(performance.now() - started < 5000);
});

test("a question to the user is answered from the screen, and asked again of the next one if the first dies", { skip: WINDOWS }, async () => {
  const vi = buildOVI(CAT, (b) => {
    b.node("size", "file-dialog");
    b.node("cancelled", "bool-indicator");
    b.wire("size.cancelled", "cancelled.value");
  });
  const CANCEL = { answer: { file: { error: 43, yes: false } } };
  // Its error out is unwired, so the Cancel's error 43 is then asked about too (automatic error handling).
  const GO_ON = { answer: {} };
  const folder = application(vi, {
    lives: [{ steps: [{ when: { question: 1 }, do: "crash" }] }, { steps: [{ when: { question: 1 }, do: CANCEL }, { when: { question: 2 }, do: GO_ON }, { when: "ended", do: "close" }] }],
  });
  const { code, said, log } = await run(folder);
  assert.equal(code, 0, said);
  assert.deepEqual(did(log, CANCEL)[0].question, did(log, "crash")[0].question);
  const { error } = did(log, GO_ON)[0].question;
  assert.deepEqual([error.automatic, error.code], [true, 43]);
  assert.equal(did(log, "close")[0].shown[vi.id.cancelled], true);
});

test("a folder with a damaged file, or another form, is refused with its reason", { skip: WINDOWS }, async () => {
  const folder = application(counting(), { lives: [{ steps: [{ do: "close" }] }] });
  const module = path.join(folder, "application.wasm");
  const bytes = readFileSync(module);
  bytes[bytes.length >> 1] ^= 1;
  writeFileSync(module, bytes);
  const damaged = await run(folder);
  assert.deepEqual([damaged.code, damaged.log.length], [1, 0]);
  assert.match(damaged.said, /application\.wasm is not the file the application was built with/);
  writeFileSync(path.join(folder, "application.json"), JSON.stringify({ format: 99 }));
  assert.match((await run(folder)).said, /has form 99, and this program reads form 1/);
});

test("a screen of another protocol, one that never speaks and one that says nonsense do not hang the application", { skip: WINDOWS }, async () => {
  const vi = counting();
  const other = await run(application(vi, { hello: { protocol: 99, decimalSeparator: "." }, lives: [{ steps: [] }] }));
  assert.equal(other.code, 1);
  assert.match(other.said, /speaks version 99/);
  const silent = application(vi, { lives: [{ steps: [] }] });
  writeFileSync(path.join(silent, "solder-screen"), "#!/bin/sh\nexit 0\n");
  const never = await run(silent);
  assert.match(never.said, /ended 3 times without opening its window/);
  const nonsense = { raw: [255, 255, 255, 255, 1, 2, 3] };
  const folder = application(vi, { lives: [{ steps: [{ when: { [vi.id.turns]: 5 }, do: nonsense }] }, { steps: [{ when: { [vi.id.turns]: 20 }, do: "close" }] }] });
  const { code, log } = await run(folder);
  assert.deepEqual([code, log.filter((entry) => entry.opened).length], [0, 2], "it is treated as a screen that died");
});

test("a library that faults is error 1097 at its node, and the Run goes on with the library's process gone", { skip: WINDOWS }, async () => {
  const vi = buildOVI(CAT, (b) => {
    callsBrought(b, "process", "process_number");
    b.node("library-process", "indicator", { type: "i32" });
    b.wire("process.return", "library-process.value");
    callsBrought(b, "faulting", "write_nowhere");
    b.wire("process.error-out", "faulting.error-in");
    b.node("fault", "cluster-indicator", { type: ERROR, style: "error-out" });
    b.wire("faulting.error-out", "fault.value");
    // A loop that has nothing to do with the library, and turns before, during and after its fault.
    b.loop("loop", "while-loop");
    b.node("stop", "bool-control", undefined, "loop");
    b.wire("stop.result", "loop:stop.stop");
    b.node("ms", "const", { value: 2, type: "u32" }, "loop");
    b.node("wait", "wait-ms", undefined, "loop");
    b.wire("ms.result", "wait.ms");
    b.node("turns", "indicator", { type: "i32" }, "loop");
    b.wire("loop:i.i", "turns.value");
  });
  const { turns, stop } = vi.id;
  const [libraryProcess, fault] = [vi.id["library-process"], vi.id.fault];
  const STOP = { write: { [stop]: true } };
  const folder = application(vi, { lives: [{ steps: [{ when: { [turns]: 400 }, do: STOP }, { when: "ended", do: "close" }] }] });
  bringLibrary(folder, "brought", `
    #[unsafe(no_mangle)] pub extern "C" fn process_number() -> i32 { std::process::id() as i32 }
    #[unsafe(no_mangle)] pub extern "C" fn write_nowhere() -> i32 { unsafe { std::ptr::write_volatile(std::ptr::without_provenance_mut::<i32>(8), 1) }; 0 }
  `);
  const { code, said, log } = await run(folder);
  assert.equal(code, 0, said);
  const [end] = did(log, "close");
  assert.deepEqual(end.ended, { how: "done" });
  const { status, code: errorCode } = end.shown[fault];
  assert.deepEqual([status, errorCode], [true, 1097]);
  assert.ok(end.shown[libraryProcess] > 0, "the library ran");
  assert.throws(() => process.kill(end.shown[libraryProcess], 0), { code: "ESRCH" }, "in a process that is gone");
});
