// Every kind of process the editor has loads TypeScript with no build (DT-135 step 4.1), in real Electron: the main
// process started from a .ts, a Node worker thread, a utility process (the run process is one, DT-134), and a window
// served by a scheme that strips types with the editor's own code (editor/electron/typescript-source.mjs), that window
// importing a .ts and starting a Web Worker from one. An error thrown in the window names the line written. Skipped
// where Electron has no display to start on.

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { test } from "node:test";

import { RAIZ } from "../helpers.mjs";

const ELECTRON = createRequire(import.meta.url)("electron");
const APP = path.join(RAIZ, "test/fixtures/typescript/node/electron-main.ts");
const PAGE_PROBE = path.join(RAIZ, "test/fixtures/typescript/window/page-probe.ts");
/** Longer than the check ever takes; past it Electron is stuck. */
const CHECK_TIME_LIMIT_MS = 60_000;
const hasDisplay = process.platform !== "linux" || !!process.env.DISPLAY || !!process.env.WAYLAND_DISPLAY;

/** Runs the app in Electron and gives the report it prints. */
function runApp() {
  return new Promise((resolve, reject) => {
    // The tests may themselves run under Electron as Node (scripts/run-tests.mjs): this child is a real Electron app.
    const { ELECTRON_RUN_AS_NODE, ...environment } = process.env;
    const electron = spawn(ELECTRON, ["--no-sandbox", APP], { env: environment });
    let output = "";
    electron.stdout.on("data", (chunk) => (output += chunk));
    electron.stderr.on("data", (chunk) => (output += chunk));
    const stuck = setTimeout(() => electron.kill(), CHECK_TIME_LIMIT_MS);
    electron.on("error", reject);
    electron.on("close", () => {
      clearTimeout(stuck);
      const line = output.split("\n").find((text) => text.startsWith("REPORT "));
      if (!line) return reject(new Error(`No report from Electron:\n${output}`));
      resolve(JSON.parse(line.slice("REPORT ".length)));
    });
  });
}

/** The line of page-probe.ts that throws, counted from 1. */
const markedLine = () => readFileSync(PAGE_PROBE, "utf8").split("\n").findIndex((line) => line.includes("// MARK:")) + 1;

test("the main process, a thread, a utility process, a window and its worker all run TypeScript", { skip: !hasDisplay && "no display for Electron" }, async () => {
  const report = await runApp();
  assert.equal(report.error, undefined);
  assert.equal(report.main, 4);
  assert.equal(report.thread, 9);
  assert.equal(report.utility, 16);
  assert.deepEqual(report.window, { imported: 36, worker: 25, errorLine: markedLine() });
});
