// A library is replaced while a process has it loaded (scripts/replace-file.ts): `npm test` builds Solder's addon with an editor open.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { replaceFile } from "../../scripts/replace-file.ts";
import { ADDON_PATH } from "../../native/solder-io-node/solder-io.mjs";

const REPLACE_FILE_MODULE = new URL("../../scripts/replace-file.ts", import.meta.url).href;

function inFolder(body) {
  const folder = mkdtempSync(path.join(tmpdir(), "solder-replace-"));
  try {
    body(folder);
  } finally {
    rmSync(folder, { recursive: true, force: true });
  }
}

/** A process that loads the addon, has its file replaced, and then loads it from a new thread, as an editor's first Run does. */
const HOLDER = `
  import { Worker } from "node:worker_threads";
  import { replaceFile } from ${JSON.stringify(REPLACE_FILE_MODULE)};
  const [source, addon] = process.argv.slice(-2);
  process.dlopen({ exports: {} }, addon);
  replaceFile(source, addon);
  new Worker("process.dlopen({ exports: {} }, process.getBuiltinModule('node:worker_threads').workerData)", { eval: true, workerData: addon });
`;

test("a process goes on when the library it has loaded is replaced", { skip: process.platform === "win32" && "Windows does not let a loaded library be replaced" }, () =>
  inFolder((folder) => {
    const addon = path.join(folder, "addon.node");
    copyFileSync(ADDON_PATH, addon);
    const { status, signal, stderr } = spawnSync(process.execPath, ["--input-type=module", "--eval", HOLDER, "--", ADDON_PATH, addon], { encoding: "utf8" });
    assert.deepEqual({ status, signal }, { status: 0, signal: null }, stderr);
  }));

test("a replaced file has the new bytes and leaves nothing beside it, also when the new one cannot be read", () =>
  inFolder((folder) => {
    const [source, target] = [path.join(folder, "source"), path.join(folder, "target")];
    writeFileSync(source, "new");
    writeFileSync(target, "old");
    replaceFile(source, target);
    assert.equal(readFileSync(target, "utf8"), "new");
    assert.throws(() => replaceFile(path.join(folder, "missing"), target), { code: "ENOENT" });
    assert.equal(readFileSync(target, "utf8"), "new");
    assert.deepEqual(readdirSync(folder).sort(), ["source", "target"]);
  }));
