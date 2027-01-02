// The packed Solder takes Chromium's debugging switches out of its command line (DT-169); the repository's editor keeps them.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { DEBUGGING_SWITCHES, closeDebuggingPort } from "../../editor/electron/debugging-port.ts";

const removedBy = (isPackaged) => {
  const removed = [];
  closeDebuggingPort({ isPackaged, commandLine: { removeSwitch: (name) => removed.push(name) } });
  return removed;
};

test("the packed Solder takes every debugging switch out, and the repository's editor none", () => {
  assert.ok(DEBUGGING_SWITCHES.includes("remote-debugging-port") && DEBUGGING_SWITCHES.includes("remote-debugging-pipe"));
  assert.deepEqual([removedBy(true), removedBy(false)], [DEBUGGING_SWITCHES, []]);
});

test("the main process does it as its module loads, before the application is ready", () => {
  const main = readFileSync(new URL("../../editor/electron/main.mjs", import.meta.url), "utf8");
  const call = main.indexOf("\ncloseDebuggingPort(app);");
  assert.ok(call > 0 && call < main.indexOf("app.whenReady()"));
});
