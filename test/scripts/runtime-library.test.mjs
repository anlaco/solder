// The runtime library's committed bytes (core/compiler/library/runtime-library-bytes.mjs) are what native/solder-library
// builds (DT-121 §2): checked where Rust's wasm32 target is installed, skipped where it is not.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { test } from "node:test";

const hasWasmTarget = () => {
  try {
    return execFileSync("rustup", ["target", "list", "--installed"], { encoding: "utf8" }).split("\n").includes("wasm32-unknown-unknown");
  } catch {
    return false;
  }
};

test("the committed runtime library is what the crate builds", { skip: !hasWasmTarget() && "Rust's wasm32-unknown-unknown target is not installed" }, () => {
  const check = spawnSync("node", ["scripts/build-library.mjs", "--check"], { encoding: "utf8" });
  assert.equal(check.status, 0, check.stderr);
});
