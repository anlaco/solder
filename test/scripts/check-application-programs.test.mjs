import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

import { problemsOfPrograms } from "../../scripts/check-application-programs.mjs";
import { RAIZ } from "../helpers.mjs";

const LINUX = ["solder-run", "solder-screen", "solder-library-host", "memory-bridge/libsolder_memory_bridge.so", "components.json"];
const WINDOWS = ["solder-run.exe", "solder-screen.exe", "solder-library-host.exe", "memory-bridge/lvrt.dll", "components.json"];

test("the installers are not packed without the applications' programs, nor with another version's", () => {
  const root = mkdtempSync(path.join(tmpdir(), "solder-programs-"));
  const folderOf = (system) => path.join(root, system);
  const put = (system, files, version) => {
    mkdirSync(path.join(folderOf(system), "memory-bridge"), { recursive: true });
    for (const file of files) writeFileSync(path.join(folderOf(system), file), "");
    if (version) writeFileSync(path.join(folderOf(system), "solder-version.txt"), `${version}\n`);
  };
  try {
    assert.equal(problemsOfPrograms("1.0.0", folderOf).length, 2);
    put("linux-x64", LINUX, "1.0.0");
    put("win32-x64", WINDOWS);
    assert.match(problemsOfPrograms("1.0.0", folderOf).join(), /^win32-x64: .*unknown version/);
    put("win32-x64", WINDOWS, "0.9.0");
    assert.match(problemsOfPrograms("1.0.0", folderOf).join(), /are of 0\.9\.0, not of 1\.0\.0/);
    put("win32-x64", WINDOWS, "1.0.0");
    assert.deepEqual(problemsOfPrograms("1.0.0", folderOf), []);
  } finally {
    rmSync(root, { recursive: true });
  }
});

test("each installer carries its system's programs, and what builds with them", () => {
  const { build, scripts } = JSON.parse(readFileSync(path.join(RAIZ, "package.json"), "utf8"));
  assert.deepEqual(build.linux.extraResources, [{ from: "application/programs/linux-x64", to: "application-programs" }]);
  assert.deepEqual(build.win.extraResources, [{ from: "application/programs/win32-x64", to: "application-programs" }]);
  for (const files of ["application/build/**/*", "application/panel/**/*"]) assert.ok(build.files.includes(files), files);
  assert.match(scripts.dist, /^node scripts\/check-application-programs\.mjs && /);
});
