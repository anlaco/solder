// TypeScript's check of Solder's code, pinned in package.json. Two kinds of file, two rules:
// - the .ts files (DT-135): checked strict, erasable syntax only, with no error at all; tsconfig.json for the code that
//   runs in Node, editor/src/tsconfig.json for the windows';
// - the .mjs files of core/ not moved yet: checked over their JSDoc, not strict (DT-093 §2, tsconfig.checkjs.json).
//   When that check came in (2026-11-16) it found 48 errors, all JSDoc that says less than the code (an optional
//   parameter not marked so, a type guessed from a default); they are listed by file and code in
//   test/fixtures/typecheck/baseline.json, as a ratchet: a file may lose errors, never gain one, and the list follows
//   when they are fixed. A file moved to .ts leaves the list. The .ts files a .mjs imports are checked again here, not
//   strict, which says nothing the strict check does not: only the .mjs files' errors count.

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { test } from "node:test";

import { RAIZ } from "../helpers.mjs";

const BASELINE = path.join(RAIZ, "test/fixtures/typecheck/baseline.json");
const TSC = path.join(RAIZ, "node_modules/typescript/bin/tsc");
const ERROR_LINE = /^(.+?)\(\d+,\d+\): error (TS\d+): /;
const STRICT_PROJECTS = ["tsconfig.json", "editor/src/tsconfig.json"];
const CHECKJS_PROJECT = "tsconfig.checkjs.json";

/** TypeScript's output for the project `project`, a path from the repository's root. */
function check(project) {
  const run = spawnSync(process.execPath, [TSC, "-p", path.join(RAIZ, project), "--pretty", "false"], { cwd: RAIZ, encoding: "utf8" });
  return { status: run.status, output: run.stdout + run.stderr };
}

/** The errors of the .mjs check today in the .mjs files, counted by `file code`. */
function checkjsErrors() {
  const counts = {};
  for (const line of check(CHECKJS_PROJECT).output.split("\n")) {
    const match = ERROR_LINE.exec(line);
    if (match?.[1].endsWith(".mjs")) counts[`${match[1]} ${match[2]}`] = (counts[`${match[1]} ${match[2]}`] ?? 0) + 1;
  }
  return counts;
}

for (const project of STRICT_PROJECTS) {
  test(`the TypeScript of ${project} has no error, strict and erasable`, () => {
    const { status, output } = check(project);
    assert.equal(status, 0, `npx tsc -p ${project}:\n${output}`);
  });
}

test("core/'s .mjs files gain no type error over the baseline, and the baseline lists only errors still there", () => {
  const baseline = JSON.parse(readFileSync(BASELINE, "utf8"));
  const current = checkjsErrors();
  for (const [key, count] of Object.entries(current)) {
    assert.ok(count <= (baseline[key] ?? 0), `${key}: ${count} errors, the baseline allows ${baseline[key] ?? 0} (run npx tsc -p ${CHECKJS_PROJECT})`);
  }
  for (const [key, count] of Object.entries(baseline)) {
    assert.ok((current[key] ?? 0) === count, `${key}: the baseline says ${count}, there are ${current[key] ?? 0} now: update test/fixtures/typecheck/baseline.json`);
  }
});
