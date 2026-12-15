// How many test files `npm test` runs at once: the cores' or the memory's limit, whichever is smaller, so that the
// suite never holds more memory than the machine has (on 2026-12-15, 27 processes on 14 GB were killed by
// systemd-oomd together with the session that ran them).

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { BYTES_PER_TEST_PROCESS, CONCURRENCY_VARIABLE, SHARE_OF_AVAILABLE_MEMORY, setsConcurrency, testConcurrency } from "../../scripts/test-concurrency.mjs";

const GIB = 2 ** 30;

test("with memory to spare, the cores decide, as Node's own default: one per core but one", () => {
  assert.equal(testConcurrency({ cores: 8, availableBytes: 64 * GIB }), 7);
});

test("with many cores and little memory, the memory decides", () => {
  // The machine of 2026-12-15: 28 cores and about 12.6 GB available. Node alone would run 27.
  const concurrency = testConcurrency({ cores: 28, availableBytes: 12.6 * GIB });
  assert.equal(concurrency, Math.floor((12.6 * GIB * SHARE_OF_AVAILABLE_MEMORY) / BYTES_PER_TEST_PROCESS));
  assert.ok(concurrency < 27);
  assert.ok(concurrency * BYTES_PER_TEST_PROCESS <= 12.6 * GIB * SHARE_OF_AVAILABLE_MEMORY);
});

test("the processes chosen never take more than the share of the available memory", () => {
  for (const gibibytes of [1, 2, 3.5, 6, 12.6, 31]) {
    const concurrency = testConcurrency({ cores: 64, availableBytes: gibibytes * GIB });
    assert.ok(concurrency === 1 || concurrency * BYTES_PER_TEST_PROCESS <= gibibytes * GIB * SHARE_OF_AVAILABLE_MEMORY, `${gibibytes} GiB`);
  }
});

test("never fewer than one, however little memory or how few cores", () => {
  assert.equal(testConcurrency({ cores: 1, availableBytes: 64 * GIB }), 1);
  assert.equal(testConcurrency({ cores: 16, availableBytes: 100 * 2 ** 20 }), 1);
  assert.equal(testConcurrency({ cores: 16, availableBytes: 0 }), 1);
});

test("SOLDER_TEST_CONCURRENCY sets the count by hand when it is a positive whole number", () => {
  assert.equal(testConcurrency({ cores: 28, availableBytes: 1 * GIB, environment: { [CONCURRENCY_VARIABLE]: "12" } }), 12);
  for (const ignored of ["0", "-3", "2.5", "many", ""]) {
    assert.equal(testConcurrency({ cores: 4, availableBytes: 64 * GIB, environment: { [CONCURRENCY_VARIABLE]: ignored } }), 3, ignored);
  }
});

test("a --test-concurrency given to npm test wins over the computed one", () => {
  assert.equal(setsConcurrency(["--test-concurrency=2"]), true);
  assert.equal(setsConcurrency(["--test-name-pattern=wire", "test/core/a.test.mjs"]), false);
});

test("npm test passes the computed concurrency to every node --test it runs", () => {
  const runner = readFileSync(new URL("../../scripts/run-tests.mjs", import.meta.url), "utf8");
  assert.match(runner, /const passedArguments = withConcurrency\(argumentsGiven\);/);
  assert.match(runner, /\["--test", \.\.\.passedArguments, \.\.\.files\]/);
});
