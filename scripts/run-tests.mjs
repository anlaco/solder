// `npm test`: every test of the repository. First Solder's addon (its VISA, DT-065, and the engine, DT-114) is
// built and its Rust tests run, since the Node tests load it. Arguments are passed on to `node --test`; with no file
// among them, every test file runs.

import { spawnSync } from "node:child_process";
import { buildNative } from "./build-native.mjs";

const EVERY_TEST_FILE = "test/**/*.test.mjs";

const passedArguments = process.argv.slice(2);
const namesAFile = passedArguments.some((argument) => !argument.startsWith("-"));
const testFiles = namesAFile ? [] : [EVERY_TEST_FILE];

buildNative();
const rustTests = spawnSync("cargo", ["test", "--quiet", "--workspace"], { stdio: "inherit" });
if (rustTests.status !== 0) process.exit(rustTests.status ?? 1);

/** Runs `node --test` on `files` with `engine` as the Runs' engine (DT-114 §7); exits if they fail. */
function runTests(files, engine, engineMemory = "") {
  const { status, signal } = spawnSync(process.execPath, ["--test", ...passedArguments, ...files], {
    stdio: "inherit",
    env: { ...process.env, SOLDER_ENGINE: engine, SOLDER_ENGINE_MEMORY: engineMemory },
  });
  if (signal) process.kill(process.pid, signal);
  if (status !== 0) process.exit(status);
}

// Every test on V8, the default engine; then, while bridges remain (DT-113 §4), the tests that run OVIs again on
// wasmtime, where a difference between the engines is a failing test. Named files run on SOLDER_ENGINE or V8.
const TESTS_THAT_RUN_OVIS = ["test/core/**/*.test.mjs", "test/end-to-end/**/*.test.mjs", "test/native/**/*.test.mjs"];
runTests(testFiles, namesAFile ? process.env.SOLDER_ENGINE || "v8" : "v8");
if (!namesAFile) {
  console.log("\nThe tests that run OVIs, again on wasmtime (DT-114):");
  runTests(TESTS_THAT_RUN_OVIS, "wasmtime", "buffer");
  // The editor's path: Electron refuses an external buffer, so there the runtime reaches the memory by calls.
  console.log("\nAnd on wasmtime with its memory reached by calls, as in the editor (DT-114 §3):");
  runTests(TESTS_THAT_RUN_OVIS, "wasmtime", "calls");
}
