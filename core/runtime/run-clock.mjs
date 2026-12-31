// The clock a Run's memory tells Rust (DT-116 §10): on wasmtime the `tiempo` imports are answered in Rust, which reads
// from two cells of the scheduler's header which clock is the host's. V8 keeps its JavaScript clocks and ignores them.

import { HEADER } from "../compiler/scheduler-layout.ts";
import { SCHEDULER } from "../compiler/memory-map.ts";

/** The clock the threads of a pool share: each thread's `performance.now()` starts at its own origin. */
export const sharedClock = () => performance.timeOrigin + performance.now();

/** What the real clock is measured from: the epoch on a pool (`sharedClock`), the page's origin on one thread (`performance.now()`). */
const POOL_ORIGIN = 0;
/** `virtualNow` while the clock is the real one. */
const REAL_CLOCK = NaN;

/**
 * Writes the Run's clock into its memory, `memoryView()` giving a view of it: the real one, or the time of a host that
 * tells of its changes (`watchTime`, createVirtualHost), kept up to date. Gives what stops following the host.
 * A pool always runs on the real clock, as its threads' V8 clocks do (pool-thread.mjs).
 */
export function publishRunClock({ host, onPool, memoryView }) {
  const origin = onPool ? POOL_ORIGIN : performance.timeOrigin;
  memoryView().setFloat64(SCHEDULER + HEADER.clockOrigin, origin, true);
  const writeVirtualNow = (now) => memoryView().setFloat64(SCHEDULER + HEADER.virtualNow, now, true);
  if (onPool || typeof host?.watchTime !== "function") {
    writeVirtualNow(REAL_CLOCK);
    return () => {};
  }
  return host.watchTime(writeVirtualNow);
}
