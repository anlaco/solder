// What a thread that runs an OVI loads. Every OVI open has a pool of as many threads as processors, each with its own copy of all it imports: when that was the whole
// compiler, 60 MB a thread, the engine ran out of memory at the fifth OVI that ran in one session (0.22.1 and before).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

/** All it loads today is 256 KB; the compiler with its library is 2 MB. */
const MOST_BYTES = 400_000;
const IMPORT = /^(?:import|export)\s+(?!type\b)[^;"]*?from\s+"(\.[^"]+)"|^import\s+"(\.[^"]+)"/gm;

/** The files that `entry` loads, itself included, by what they import when they load. */
function loadedBy(entry) {
  const loaded = new Map();
  const pending = [new URL(entry, import.meta.url)];
  while (pending.length > 0) {
    const file = pending.pop();
    if (loaded.has(file.href)) continue;
    const source = readFileSync(file, "utf8");
    loaded.set(file.href, source.length);
    for (const [, from, alone] of source.matchAll(IMPORT)) pending.push(new URL(from ?? alone, file));
  }
  return loaded;
}

for (const entry of ["../../core/runtime/pool-thread.mjs", "../../core/runtime/pool-thread-node.mjs", "../../core/runtime/runtime.mjs"]) {
  test(`${entry.split("/").at(-1)} loads neither the runtime library nor the diagram's model`, () => {
    const loaded = loadedBy(entry);
    const heavy = [...loaded.keys()].filter((file) => /runtime-library|model\/graph|compiler\/compiler|linear-memory/.test(file));
    assert.deepEqual(heavy.map((file) => fileURLToPath(file)), []);
    const bytes = [...loaded.values()].reduce((total, own) => total + own, 0);
    assert.ok(bytes < MOST_BYTES, `${bytes} bytes of source`);
  });
}
