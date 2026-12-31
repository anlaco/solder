// `npm test`: every test of the repository. First Solder's addon (its VISA, DT-065, and the engine, DT-114) is
// built and its Rust tests run, since the Node tests load it. Arguments are passed on to `node --test`; with no file
// among them, every test file runs. As many test files run at once as the cores and the free memory allow
// (test-concurrency.mjs); `--test-concurrency=N` or SOLDER_TEST_CONCURRENCY=N sets it by hand.

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { availableParallelism, tmpdir } from "node:os";
import path from "node:path";
import { buildNative, libraryHostProgram } from "./build-native.mjs";
import { setsConcurrency, testConcurrency } from "./test-concurrency.mjs";

const EVERY_TEST_FILE = "test/**/*.test.mjs";

const argumentsGiven = process.argv.slice(2);
const namesAFile = argumentsGiven.some((argument) => !argument.startsWith("-"));
const testFiles = namesAFile ? [] : [EVERY_TEST_FILE];

buildNative();
// Every temporary file of the tests goes in one folder that ends with them, also what a test that is killed or a program it opens leaves.
const temporaryFiles = mkdtempSync(path.join(tmpdir(), "solder-tests-"));
const removeTemporaryFiles = () => rmSync(temporaryFiles, { recursive: true, force: true });
process.on("exit", removeTemporaryFiles);
Object.assign(process.env, { TMPDIR: temporaryFiles, TEMP: temporaryFiles, TMP: temporaryFiles }); // Windows reads the last two
const rustTests = spawnSync("cargo", ["test", "--quiet", "--workspace"], { stdio: "inherit" });
if (rustTests.status !== 0) process.exit(rustTests.status ?? 1);

/** `--test-concurrency` from the cores and the memory left once the Rust side is built, unless the caller set it. */
function withConcurrency(givenArguments) {
  if (setsConcurrency(givenArguments)) return givenArguments;
  const concurrency = testConcurrency({ cores: availableParallelism(), availableBytes: process.availableMemory(), environment: process.env });
  console.log(`Test files run ${concurrency} at a time (the cores' and the free memory's limit).`);
  return [`--test-concurrency=${concurrency}`, ...givenArguments];
}

const passedArguments = withConcurrency(argumentsGiven);

/**
 * Runs `node --test` on `files` with `engine` as the Runs' engine (DT-114 §7); exits if they fail. `executable` runs
 * them: Node, or Electron's own binary as Node, whose V8 refuses external buffers as the editor's does.
 */
function runTests(files, engine, { executable = process.execPath, environment = {} } = {}) {
  const { status, signal } = spawnSync(executable, ["--test", ...passedArguments, ...files], {
    stdio: "inherit",
    env: { ...process.env, SOLDER_ENGINE: engine, SOLDER_ENGINE_MEMORY: "", ...environment },
  });
  if (signal) {
    removeTemporaryFiles(); // a process that ends by a signal says no "exit"
    process.kill(process.pid, signal);
  }
  if (status !== 0) process.exit(status);
}

/** Electron's binary run as Node (DT-114, amendment of 2026-12-09 §3): the editor's V8, with no window. */
const ELECTRON_AS_NODE = { executable: createRequire(import.meta.url)("electron"), environment: { ELECTRON_RUN_AS_NODE: "1" } };

// Every test on V8, the default engine; then, while bridges remain (DT-113 §4), the tests that run OVIs again on
// wasmtime, where a difference between the engines is a failing test. Named files run on SOLDER_ENGINE or V8.
const TESTS_THAT_RUN_OVIS = ["test/core/**/*.test.mjs", "test/end-to-end/**/*.test.mjs", "test/native/**/*.test.mjs"];
runTests(testFiles, namesAFile ? process.env.SOLDER_ENGINE || "v8" : "v8", { environment: { SOLDER_ENGINE_MEMORY: process.env.SOLDER_ENGINE_MEMORY ?? "" } });
if (!namesAFile) {
  console.log("\nThe tests that run OVIs, again on wasmtime (DT-114):");
  runTests(TESTS_THAT_RUN_OVIS, "wasmtime");
  // What a built application runs on (DT-145): it has to give what the JavaScript host gives, its libraries in another process.
  console.log("\nAnd on wasmtime with the Rust host and the library host (DT-145 §3, §8):");
  runTests(TESTS_THAT_RUN_OVIS, "wasmtime", { environment: { SOLDER_RUN_HOST: "rust", SOLDER_LIBRARY_HOST: libraryHostProgram() } });
  // The editor's path: Electron's V8 refuses an external buffer, so the probe chooses calls there, as in the editor.
  console.log("\nAnd on wasmtime under Electron's binary, its memory reached by calls as in the editor (DT-114 §3):");
  runTests(TESTS_THAT_RUN_OVIS, "wasmtime", ELECTRON_AS_NODE);
}
