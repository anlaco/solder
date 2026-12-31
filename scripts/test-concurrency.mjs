// How many test files `npm test` runs at once. Node's default is one process per core but one, which on a machine
// with many cores and little memory is more than the memory holds: on 2026-12-15, 27 processes on 28 cores and 14 GB
// rose to 12.8 GB and Ubuntu's systemd-oomd killed the whole session that ran them. So the count is the cores' or the
// memory's, whichever is smaller.
//
// The memory is what `process.availableMemory()` says, which already counts a cgroup's limit: inside a systemd scope
// with MemoryHigh or MemoryMax it is the lower limit less what the scope holds, not the machine's free memory
// (measured 2026-12-18, Node 26.15, Ubuntu 26.04). So a suite run in a capped scope sizes itself to the cap, and the
// cap and the count come from one figure. Unverified on Windows, which has no cgroups: there it is the free memory.

/**
 * What one test process may hold, with its compiler, its WebAssembly memories and its pool of threads, rounded up from
 * what was measured on 2026-12-15 (systemd's "memory peak" of the scope the whole suite ran in): 3.9 GB with 8
 * processes at once, about 0.49 GB each, and 4.1 GB with 14, about 0.29 GB each. The larger figure is kept.
 */
export const BYTES_PER_TEST_PROCESS = 512 * 2 ** 20;

/**
 * The share of the memory still available that the tests may take: the rest is left to the desktop and the programs
 * that run beside them, so that the system is never pressed hard enough to kill anything.
 */
export const SHARE_OF_AVAILABLE_MEMORY = 0.75;

/** The environment variable that sets the count by hand, as `node --test --test-concurrency` does. */
export const CONCURRENCY_VARIABLE = "SOLDER_TEST_CONCURRENCY";

/** Node's own default (`node --test`): one process per core but one, never fewer than one. */
const coresAllow = (cores) => Math.max(1, cores - 1);

/** How many processes of BYTES_PER_TEST_PROCESS fit in the share of `availableBytes` the tests may take. */
const memoryAllows = (availableBytes) => Math.floor((availableBytes * SHARE_OF_AVAILABLE_MEMORY) / BYTES_PER_TEST_PROCESS);

/**
 * The number of test files to run at once: the one asked for in CONCURRENCY_VARIABLE when it is a positive whole
 * number, otherwise the smaller of what the cores and what the memory allow, and at least one.
 */
export function testConcurrency({ cores, availableBytes, environment = {} }) {
  const asked = Number(environment[CONCURRENCY_VARIABLE]);
  if (Number.isInteger(asked) && asked > 0) return asked;
  return Math.max(1, Math.min(coresAllow(cores), memoryAllows(availableBytes)));
}

/** Whether `argumentsGiven` already set the count with `--test-concurrency`, which then wins. */
export const setsConcurrency = (argumentsGiven) => argumentsGiven.some((argument) => argument.startsWith("--test-concurrency"));
