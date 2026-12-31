// What the tests of the built applications share: the programs, a folder for the applications they make, a screen with no
// window (fake-screen.mjs) that does what a script says, and how to run an application to its end.

import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { CAT, RAIZ, buildOVI } from "../helpers.mjs";

export const WINDOWS = process.platform === "win32";
/** A program's file name on this system. */
export const executable = (name) => (WINDOWS ? `${name}.exe` : name);
export const PROGRAM = path.join(RAIZ, "target/debug", executable("solder-run"));
export const LIBRARY_HOST = path.join(RAIZ, "target/debug", executable("solder-library-host"));
/** The file name of the library `name` on this system. */
export const libraryFile = (name) => (WINDOWS ? `${name}.dll` : `lib${name}.so`);
const FAKE_SCREEN = fileURLToPath(new URL("./fake-screen.mjs", import.meta.url));

/** A folder for this test file's applications, removed by [`removeFolders`]. */
export const folders = mkdtempSync(path.join(os.tmpdir(), "solder-applications-"));
export const removeFolders = () => rmSync(folders, { recursive: true, force: true });

export function buildPrograms() {
  assert.equal(spawnSync("cargo", ["build", "-q", "-p", "solder-runtime", "-p", "solder-library-host"], { stdio: "inherit", cwd: RAIZ }).status, 0, "the programs build");
}

/** Starts the fake screen for Windows, which starts no script as a program: it runs Node on it, over its own pipes. */
const LAUNCHER = `fn main() {
    let mut arguments = std::env::args_os().skip(1);
    let ended = std::process::Command::new(NODE).args(["--input-type=module", "-e", SCRIPT]).arg(arguments.next().unwrap()).status().unwrap();
    std::process::exit(ended.code().unwrap_or(1));
}`;

/** The one line that runs the screen; `argumentIndex` is where Node leaves the application's folder. */
const screenScript = (argumentIndex) => `import(${JSON.stringify(pathToFileURL(FAKE_SCREEN).href)}).then(({ runFakeScreen }) => runFakeScreen(process.argv[${argumentIndex}]));`;

/** Puts in `folder` a program that is a screen with no window. */
export function putFakeScreen(folder) {
  const screen = path.join(folder, executable("solder-screen"));
  if (WINDOWS) return copyFileSync(compiledLauncher(), screen);
  writeFileSync(screen, `#!${process.execPath}\n${screenScript(2)}\n`);
  chmodSync(screen, 0o755);
}

let launcher = null;
function compiledLauncher() {
  if (launcher) return launcher;
  const source = path.join(folders, "launcher.rs");
  // Rust's strings and JSON's agree on what these hold: quotes and backslashes.
  writeFileSync(source, `const NODE: &str = ${JSON.stringify(process.execPath)};\nconst SCRIPT: &str = ${JSON.stringify(screenScript(1))};\n${LAUNCHER}`);
  launcher = path.join(folders, "launcher.exe");
  assert.equal(spawnSync("rustc", ["--edition", "2024", source, "-o", launcher], { stdio: "inherit" }).status, 0, "the launcher compiles");
  return launcher;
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
  const compiled = spawnSync("rustc", ["--edition", "2024", "--crate-type", "cdylib", "--crate-name", name, file, "-o", path.join(libraries, libraryFile(name))], { stdio: "inherit" });
  assert.equal(compiled.status, 0, `${name} compiles`);
}

export const did = (log, what) => log.filter((entry) => JSON.stringify(entry.did) === JSON.stringify(what));
