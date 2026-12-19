// Node runs Solder's TypeScript with no build (DT-135 §3): a .ts module imported from a test, and a worker thread
// started from a .ts file, as a Run's pool threads are. npm test runs this under Node and under Electron's binary as
// Node, so it covers both Nodes Solder runs on.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Worker } from "node:worker_threads";

import { area } from "../fixtures/typescript/node/shapes.ts";

test("a .ts module is imported with no build", () => {
  assert.equal(area({ kind: "square", side: 3 }), 9);
  assert.equal(process.features.typescript, "strip");
});

test("a worker thread starts from a .ts file", async () => {
  const worker = new Worker(new URL("../fixtures/typescript/node/thread-probe.ts", import.meta.url));
  const answer = await new Promise((resolve, reject) => {
    worker.once("message", resolve);
    worker.once("error", reject);
  });
  assert.equal(answer, 9);
});
