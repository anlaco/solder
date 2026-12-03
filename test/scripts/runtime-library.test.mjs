// The runtime library's committed bytes (core/compiler/library/runtime-library-bytes.mjs) are what native/solder-library
// builds (DT-121 §2): checked where Rust's wasm32 target and wasi-sdk's clang (DT-123) are installed, skipped where not.

import assert from "node:assert/strict";
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const hasWasmTarget = () => {
  try {
    return execFileSync("rustup", ["target", "list", "--installed"], { encoding: "utf8" }).split("\n").includes("wasm32-unknown-unknown");
  } catch {
    return false;
  }
};

/** wasi-sdk's clang, where native/solder-library/build.rs looks for it. */
const hasWasiSdk = () => existsSync(join(process.env.WASI_SDK_PATH ?? join(homedir(), ".local/share/wasi-sdk"), "bin", "clang"));

const missing = !hasWasmTarget() ? "Rust's wasm32-unknown-unknown target is not installed" : !hasWasiSdk() ? "wasi-sdk is not installed" : false;

test("the committed runtime library is what the crate builds", { skip: missing }, () => {
  const check = spawnSync("node", ["scripts/build-library.mjs", "--check"], { encoding: "utf8" });
  assert.equal(check.status, 0, check.stderr);
});
