// An OVI that waits runs on any Node, with no flag: its clumps park without a stack (DT-063 §8), so
// nothing needs JSPI, whose flag Node 24.19 required and Node 26 refuses (DT-061, "What was
// measured" 1).

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { addonsFolders, platformName } from "../../editor/electron/installed-addons.mjs";
import { RAIZ } from "../helpers.mjs";

const WAITING_OVI = path.join(RAIZ, "test/fixtures/command-line/Add After Wait.sdg");
// A pool of two threads: the behaviour is the same, and the tests do not start one per processor.
const FEW_THREADS = ["--threads", "2"];
// Started before the command line, it takes JSPI away from the engine, if the engine has it.
const WITHOUT_JSPI = "data:text/javascript,delete WebAssembly.Suspending;delete WebAssembly.promising";

test("the command line runs a VI that waits when Node is started with no flag", () => {
  const output = execFileSync(process.execPath, [path.join(RAIZ, "cli/solder.mjs"), "run", WAITING_OVI, ...FEW_THREADS], { encoding: "utf8" });
  assert.equal(output, "Sum = 8\n");
});

test("a VI that waits runs on an engine with no JSPI at all", () => {
  const output = execFileSync(process.execPath, ["--import", WITHOUT_JSPI, path.join(RAIZ, "cli/solder.mjs"), "run", WAITING_OVI, ...FEW_THREADS], { encoding: "utf8" });
  assert.equal(output, "Sum = 8\n");
});

test("neither npm test nor the command line's shebang pass an engine flag, which Node 26 may refuse", () => {
  const packageJson = JSON.parse(readFileSync(path.join(RAIZ, "package.json"), "utf8"));
  assert.doesNotMatch(packageJson.scripts.test, /--experimental/);
  const shebang = readFileSync(path.join(RAIZ, "cli/solder.mjs"), "utf8").split("\n")[0];
  assert.doesNotMatch(shebang, /--experimental/);
});

test("the command line takes the threads of its pool, and refuses a number that is not one", () => {
  const run = (...options) => execFileSync(process.execPath, [path.join(RAIZ, "cli/solder.mjs"), "run", WAITING_OVI, ...options], { encoding: "utf8" });
  assert.equal(run("--threads", "1"), run("--threads", "3"), "one thread and three give the same");
  assert.throws(() => execFileSync(process.execPath, [path.join(RAIZ, "cli/solder.mjs"), "run", WAITING_OVI, "--threads", "0"], { stdio: "pipe" }), (error) => error.status === 2);
});

// S10-#8 (daq-plugin-findings.md): the command line resolves `<ovilib>/…` into the add-ons installed in the user's
// folder, as the editor does (DT-081 §4). The caller is DAQ Start Task with its subOVI stored by its symbolic path.
test("the command line finds a subOVI of an installed add-on through its <ovilib> path", (context) => {
  const userData = mkdtempSync(path.join(tmpdir(), "solder-user-data-"));
  context.after(() => rmSync(userData, { recursive: true, force: true }));
  const environment = { ...process.env, XDG_DATA_HOME: userData, APPDATA: userData };
  const [, userAddons] = addonsFolders({ nodePlatform: process.platform, homeDirectory: userData, environment });
  const platformPart = `daq-${platformName(process.platform, process.arch)}`;
  for (const part of ["daq", platformPart]) cpSync(path.join(RAIZ, "addons", part), path.join(userAddons, part), { recursive: true });
  const startTask = readFileSync(path.join(RAIZ, "addons/daq/1/ovi.lib/DAQ/DAQ Start Task.ovi"), "utf8");
  const caller = path.join(userData, "Caller.ovi");
  writeFileSync(caller, startTask.replace('"vi": "DAQ Fill In Error Info.ovi"', '"vi": "<ovilib>/DAQ/DAQ Fill In Error Info.ovi"'));
  const check = (env) => execFileSync(process.execPath, [path.join(RAIZ, "cli/solder.mjs"), "check", caller], { encoding: "utf8", env, stdio: "pipe" });
  assert.doesNotThrow(() => check(environment));
  const withoutAddons = { ...environment, XDG_DATA_HOME: path.join(userData, "none"), APPDATA: path.join(userData, "none") };
  assert.throws(() => check(withoutAddons), (error) => error.status === 1 && /cannot be found/.test(error.stderr), "without the add-on the subOVI is missing");
});

// Issue #5: a repeated name is refused when the file is read, with a message that names it (spec/02 §3.1,
// spec/03 Rule 6), and every error the compiler reports says which wire or node it is about.
const DUP_NAME_OVI = {
  solder: 14,
  "front-panel": [{ name: "r", role: "indicator", type: "number" }],
  "block-diagram": {
    nodes: [
      { name: "r", type: "indicator" },
      { name: "k", type: "const", config: { default: 1 } },
      { name: "k", type: "const", config: { default: 2 } },
    ],
    wires: [{ from: "k.result", to: "r.value" }],
  },
};
const BAD_WIRE_OVI = {
  solder: 14,
  "front-panel": [{ name: "r", role: "indicator", type: "string" }],
  "block-diagram": {
    nodes: [
      { name: "r", type: "indicator" },
      { name: "b", type: "bool-const", config: { default: true } },
    ],
    wires: [{ from: "b.result", to: "r.value" }],
  },
};

test("check and run refuse an OVI with a repeated name, naming the name", (context) => {
  const dir = mkdtempSync(path.join(tmpdir(), "solder-dup-name-"));
  context.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "dup.ovi");
  writeFileSync(file, JSON.stringify(DUP_NAME_OVI));
  for (const orden of ["check", "run"]) {
    assert.throws(
      () => execFileSync(process.execPath, [path.join(RAIZ, "cli/solder.mjs"), orden, file, ...FEW_THREADS], { stdio: "pipe" }),
      (error) => error.status === 1 && /"k" is repeated/.test(error.stderr),
      `${orden} refuses the repeated name "k"`,
    );
  }
});

test("a wire error says which wire it is about, with its two ends", (context) => {
  const dir = mkdtempSync(path.join(tmpdir(), "solder-bad-wire-"));
  context.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "badwire.ovi");
  writeFileSync(file, JSON.stringify(BAD_WIRE_OVI));
  assert.throws(
    () => execFileSync(process.execPath, [path.join(RAIZ, "cli/solder.mjs"), "check", file, ...FEW_THREADS], { stdio: "pipe" }),
    (error) => error.status === 1 && /the wire b\.result → r\.value: Incompatible types/.test(error.stderr),
  );
});

/** A 2D array of 65536 x 65536 elements, more than an array holds (issue #2): it takes no memory to fail. */
const HUGE_ARRAY_OVI = {
  solder: 15,
  "front-panel": [{ name: "r", role: "indicator", type: "i32" }],
  "block-diagram": {
    nodes: [
      { name: "r", type: "indicator" },
      { name: "element", type: "num-const", config: { type: "u8", default: 0 } },
      { name: "size", type: "num-const", config: { type: "i32", default: 65536 } },
      { name: "array", type: "initialize-array", config: { dims: 2 } },
      { name: "sizes", type: "array-size" },
      { name: "rows", type: "index-array" },
    ],
    wires: [
      { from: "element.result", to: "array.element" },
      { from: "size.result", to: "array.size" },
      { from: "size.result", to: "array.size-1" },
      { from: "array.result", to: "sizes.array" },
      { from: "sizes.size", to: "rows.array" },
      { from: "rows.element", to: "r.value" },
    ],
  },
};

test("a Run that fails says why in one line, with no JavaScript stack (issue #3)", (context) => {
  const dir = mkdtempSync(path.join(tmpdir(), "solder-failed-run-"));
  context.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = path.join(dir, "huge.ovi");
  writeFileSync(file, JSON.stringify(HUGE_ARRAY_OVI));
  assert.throws(
    () => execFileSync(process.execPath, [path.join(RAIZ, "cli/solder.mjs"), "run", file, ...FEW_THREADS], { stdio: "pipe" }),
    (error) => error.status === 1 && String(error.stderr) === `${file}: The OVI ran out of memory.\n`,
  );
});
