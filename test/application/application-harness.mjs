// What the tests of the built applications share: the programs, a folder for the applications they make, a screen with no
// window (fake-screen.mjs) that does what a script says, and how to run an application to its end.

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CAT, RAIZ, buildOVI } from "../helpers.mjs";

export const WINDOWS = process.platform === "win32"; // the fake screen is a script, which Windows does not start as a program
export const PROGRAM = path.join(RAIZ, "target/debug/solder-run");
export const LIBRARY_HOST = path.join(RAIZ, "target/debug/solder-library-host");
const FAKE_SCREEN = fileURLToPath(new URL("./fake-screen.mjs", import.meta.url));

/** A folder for this test file's applications, removed by [`removeFolders`]. */
export const folders = mkdtempSync(path.join(os.tmpdir(), "solder-applications-"));
export const removeFolders = () => rmSync(folders, { recursive: true, force: true });

export function buildPrograms() {
  if (!WINDOWS) assert.equal(spawnSync("cargo", ["build", "-q", "-p", "solder-runtime", "-p", "solder-library-host"], { stdio: "inherit", cwd: RAIZ }).status, 0, "the programs build");
}

/** Puts in `folder` a program that is a screen with no window. */
export function putFakeScreen(folder) {
  const screen = path.join(folder, "solder-screen");
  writeFileSync(screen, `#!${process.execPath}\nimport(${JSON.stringify(FAKE_SCREEN)}).then(({ runFakeScreen }) => runFakeScreen(process.argv[2]));\n`);
  chmodSync(screen, 0o755);
}

/** Says what the fake screen of the application in `folder` does. */
export const setScript = (folder, script) => writeFileSync(path.join(folder, "fake-screen.json"), JSON.stringify(script));

/** Runs the application of `folder` to its end, with `program`: its exit code, what it said and what its screens saw. */
export function run(folder, program = PROGRAM) {
  return new Promise((resolve) => {
    const process_ = spawn(program, [folder], { stdio: ["ignore", "ignore", "pipe"] });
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

/** `vi` with the objects `names` on its panel, one under another, each labelled with its name. */
export const onPanel = (vi, ...names) => {
  const place = (node) => {
    const index = names.findIndex((name) => vi.id[name] === node.id);
    return index < 0 ? node : { ...node, label: { text: names[index] }, panel: { x: 20, y: 20 + 250 * index } };
  };
  return { ...vi, g: { ...vi.g, nodos: vi.g.nodos.map(place) } };
};

/** A loop of 2 ms that counts, shows the control `number` and charts its turns, until `stop` is TRUE. */
export const counting = () => onPanel(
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
  }), "stop", "turns", "chart", "number", "shown");

/** Compiles `source`, Rust, as the library `name`, in the folder `libraries`. */
export function compileLibrary(libraries, name, source) {
  mkdirSync(libraries, { recursive: true });
  const file = path.join(folders, `${name}.rs`);
  writeFileSync(file, source);
  const compiled = spawnSync("rustc", ["--edition", "2024", "--crate-type", "cdylib", "--crate-name", name, file, "-o", path.join(libraries, `lib${name}.so`)], { stdio: "inherit" });
  assert.equal(compiled.status, 0, `${name} compiles`);
}

export const did = (log, what) => log.filter((entry) => JSON.stringify(entry.did) === JSON.stringify(what));
