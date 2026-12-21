// The targets for the bridges DT-136's step 3 removed (DT-134, "Targets for removing the bridges"), measured inside a Run
// on wasmtime: a Call Library Function Node's call and the panel's Value writes. Run it on an idle machine; it takes
// under a minute. It is not a test: the wall clock fails under load (CLAUDE.md rule 6). `--json` prints the numbers;
// `--engine v8` measures the other engine, which has no target.
//
// A call is timed by the library itself: each turn of a loop asks the system's clock through the node and nothing else,
// so the difference between two turns is one call's whole round trip, with the loop's own turn in it.
//
// Build the addon optimized first (`node scripts/build-native.mjs --release`): the debug one of `npm test` takes about
// five times as long. The few calls over a millisecond are the garbage collector of the JavaScript that still drives a
// Run's turns (`node --trace-gc`), not the bridge (DT-144).

import { compilar } from "../core/compiler/compiler.ts";
import { defaultCallLibraryConfig } from "../core/model/call-library.ts";
import { ejecutar } from "../core/runtime/runtime.mjs";
import { loadSolderIo } from "../native/solder-io-node/solder-io.mjs";
import { CAT, buildOVI } from "../test/helpers.mjs";

const ON_WINDOWS = process.platform === "win32";
const CALLS = 100_000;
/** The first calls load the library and start the threads. */
const WARM_UP_CALLS = 2_000;
const VALUE_WRITES = 10_000;

/** The targets, in microseconds; the panel's is LabVIEW's own time for the same writes (DT-127). */
const TARGETS = Object.freeze({ callMedian: ON_WINDOWS ? 60 : 30, callP999: 250, callMaximum: 1000, valueWritesMs: 3200 });

const engineArgument = process.argv.indexOf("--engine");
const engine = engineArgument < 0 ? "wasmtime" : process.argv[engineArgument + 1];

/** The call that reads the system's monotonic clock into an array of two I64, and how many nanoseconds each is worth. */
const CLOCK = ON_WINDOWS
  ? { library: "kernel32.dll", function: "QueryPerformanceCounter", parameters: [timeArray()], nanoseconds: ([ticks]) => Number(ticks) * 100 } // Windows 10 and later count at 10 MHz.
  : { library: "libc.so.6", function: "clock_gettime", parameters: [{ name: "clock", type: "numeric", "data-type": "i32", pass: "value" }, timeArray()], nanoseconds: ([seconds, rest]) => Number(seconds) * 1e9 + Number(rest) };

function timeArray() {
  return { name: "time", type: "array", "data-type": "i64" };
}
const CLOCK_MONOTONIC = 1;

/** A For Loop of `turns` with what `body` builds inside. */
const loopOf = (turns, body) =>
  buildOVI(CAT, (b) => {
    b.loop("loop", "for-loop");
    b.node("count", "const", { value: turns, type: "i32" });
    b.wire("count.result", "loop:N.count");
    body(b);
  });

const clockReadings = (thread) =>
  loopOf(CALLS, (b) => {
    const timeIndex = CLOCK.parameters.length - 1;
    b.node("room", "arr-const", { type: { array: "i64" }, value: [0, 0] }, "loop");
    b.node("call", "call-library", { ...defaultCallLibraryConfig(), library: CLOCK.library, function: CLOCK.function, parameters: CLOCK.parameters, thread }, "loop");
    if (timeIndex > 0) {
      b.node("clock", "const", { value: CLOCK_MONOTONIC, type: "i32" }, "loop");
      b.wire("clock.result", "call.arg-0-in");
    }
    b.wire("room.result", `call.arg-${timeIndex}-in`);
    b.node("times", "arr-indicator", { type: { array: "i64", dims: 2 } });
    b.wire(`call.arg-${timeIndex}-out`, "times.value");
  });

const valueWrites = () =>
  loopOf(VALUE_WRITES, (b) => {
    b.node("shown", "indicator", { type: "i32" });
    b.node("node", "property-node", { class: "Numeric", link: b.nodeName("shown"), rows: [{ property: "Value", write: true }] }, "loop");
    b.wire("loop:i.i", "node.row-0");
  });

function compiled(ovi) {
  const result = compilar(ovi.g, CAT);
  if (result.errores) throw new Error(JSON.stringify(result.errores));
  return result;
}

const percentile = (sorted, fraction) => sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * fraction))];

/** The round trips of the calls with the thread setting `thread` ("any" or "ui"), in microseconds. */
async function measureCalls(thread) {
  const ovi = clockReadings(thread);
  const written = await ejecutar(compiled(ovi), {}, { io: loadSolderIo(), engine });
  const times = written[ovi.id.times].map(CLOCK.nanoseconds);
  const roundTrips = times.slice(1).map((time, index) => (time - times[index]) / 1000).slice(WARM_UP_CALLS).sort((a, b) => a - b);
  return { median: percentile(roundTrips, 0.5), p99: percentile(roundTrips, 0.99), p999: percentile(roundTrips, 0.999), maximum: roundTrips.at(-1), overAMillisecond: roundTrips.filter((time) => time > TARGETS.callMaximum).length };
}

async function measureValueWrites() {
  const ovi = compiled(valueWrites());
  const start = performance.now();
  await ejecutar(ovi, {}, { engine });
  return performance.now() - start;
}

const results = { engine, callAnyThread: await measureCalls("any"), callUiThread: await measureCalls("ui"), valueWritesMs: await measureValueWrites() };
if (process.argv.includes("--json")) console.log(JSON.stringify(results, null, 2));
else {
  const verdict = (value, target) => `${value.toFixed(1)} (target ${target}: ${value <= target ? "met" : "MISSED"})`;
  for (const [name, call] of [["Run in any thread", results.callAnyThread], ["Run in UI thread", results.callUiThread]]) {
    console.log(`Call Library Function Node, ${name}, on ${engine}, µs of ${CALLS - WARM_UP_CALLS} calls:`);
    console.log(`  median ${verdict(call.median, TARGETS.callMedian)}  p99 ${call.p99.toFixed(1)}  p99.9 ${verdict(call.p999, TARGETS.callP999)}  maximum ${verdict(call.maximum, TARGETS.callMaximum)}, ${call.overAMillisecond} over a millisecond`);
  }
  console.log(`${VALUE_WRITES} Value writes: ${verdict(results.valueWritesMs, TARGETS.valueWritesMs)} ms`);
}
