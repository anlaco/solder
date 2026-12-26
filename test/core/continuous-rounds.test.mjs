// The rounds of Run Continuously (DT-160): the diagram runs again and again on one instance and one set of threads, and each round is a new
// Run (measured in LabVIEW 2026 Q3 for Linux, labview-captures/reports/2026-12-25-errors-and-run.md, "Run Continuously").

import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readlinkSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { engineNamed } from "../../core/runtime/engines.mjs";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { createControlInbox } from "../../core/runtime/panel-inbox-writer.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { loadSolderIo } from "../../native/solder-io-node/solder-io.mjs";
import { EMPTY_PATH, NOT_A_PATH, pathFromText } from "../../core/model/paths.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const RUN_LIMIT_MS = 10_000;
const ROUNDS = 12;
const pool = createNodePool(2);
const folder = mkdtempSync(join(tmpdir(), "solder-rounds-"));
after(() => {
  pool.close();
  rmSync(folder, { recursive: true, force: true });
});

/** Runs `ovi` for `rounds` rounds; `between(round)` is called after each one that another follows. What the indicators show at the end, by name. */
async function runRounds(ovi, rounds, { values = {}, between = () => {}, ...options }) {
  const compiled = compilar(ovi.g, CAT);
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  let round = 0;
  const goesOn = () => {
    if (++round === rounds) return false;
    between(round);
    return true;
  };
  const valuesById = Object.fromEntries(Object.entries(values).map(([name, value]) => [ovi.id[name], value]));
  const shown = await ejecutar(compiled, valuesById, { senal: AbortSignal.timeout(RUN_LIMIT_MS), goesOn, ...options });
  assert.equal(round, rounds);
  return Object.fromEntries(Object.entries(ovi.id).map(([name, node]) => [name, shown[node]]));
}

/** Sums the control `step`, and 1 for each round where a constant is new, in shift registers with nothing wired from outside. */
const summing = () => buildOVI(CAT, (b) => {
  b.node("step", "control");
  b.node("same", "num-const", { type: "i32", value: 7 });
  b.node("changed", "is-value-changed");
  b.node("isNew", "boolean-to-0-1");
  b.wire("same.result", "changed.value");
  b.wire("changed.result", "isNew.boolean");
  for (const [name, added] of [["total", "step.result"], ["news", "isNew.result"]]) {
    b.loop(`${name}Loop`, "while-loop");
    b.shiftRegister(`${name}Sum`, `${name}Loop`);
    b.node(`${name}Add`, "add", null, `${name}Loop`);
    b.node(name, "indicator", null, `${name}Loop`);
    b.node(`${name}Yes`, "bool-const", { value: true }, `${name}Loop`);
    b.wire(`${name}Sum.left.value`, `${name}Add.a`);
    b.wire(added, `${name}Add.b`);
    b.wire(`${name}Add.result`, `${name}Sum.right.value`);
    b.wire(`${name}Add.result`, `${name}.value`);
    b.wire(`${name}Yes.result`, `${name}Loop:stop.stop`);
  }
});

/** A file opened at each round and never closed. */
const leavingAFileOpen = () => buildOVI(CAT, (b) => {
  b.node("file", "path-control");
  b.node("open", "open-create-replace-file");
  b.wire("file.result", "open.file-path");
});

/** An Event Structure, with no loop around it, that waits for one change of `knob` and shows it. */
const waitingForAChange = () => buildOVI(CAT, (b) => {
  b.node("knob", "control");
  b.loop("events", "event-structure");
  b.frames("events", [{ de: 0, eventos: [{ event: "value-change", source: b.nodeName("knob") }] }]);
  b.node("data", "event-data-node", { items: ["NewVal"] }, "events", 0);
  b.node("got", "indicator", null, "events", 0);
  b.wire("data.row-0", "got.value");
});

const openHandlesOf = (file) => readdirSync("/proc/self/fd").filter((descriptor) => {
  try {
    return readlinkSync(`/proc/self/fd/${descriptor}`) === file;
  } catch {
    return false; // The descriptor of this very listing.
  }
}).length;

for (const [where, options] of [["one thread", () => ({})], ["a pool", () => ({ poolPorts: pool.connect() })]]) {
  test(`on ${where}, each round is a new Run that goes on from what the one before left`, async () => {
    const shown = await runRounds(summing(), ROUNDS, { values: { step: 3 }, ...options() });
    assert.equal(shown.total, 3 * ROUNDS, "the control and the shift register keep their values");
    assert.equal(shown.news, ROUNDS, "a first call in each round");
  });

  test(`on ${where}, all the rounds run on one instance`, async () => {
    const engine = await engineNamed();
    const { instantiate } = engine;
    let instances = 0;
    engine.instantiate = (...given) => (instances++, instantiate(...given));
    try {
      // The Rust host makes a Run of each round.
      await runRounds(summing(), ROUNDS, { runHost: "javascript", ...options() });
    } finally {
      engine.instantiate = instantiate;
    }
    assert.equal(instances, 1);
  });

  test(`on ${where}, a file a round left open is closed before the next one`, { skip: process.platform !== "linux" && "it counts the handles in /proc" }, async () => {
    const file = join(folder, `${where.replace(" ", "-")}.txt`);
    writeFileSync(file, "x");
    const handles = [];
    await runRounds(leavingAFileOpen(), 4, { values: { file: pathFromText(file) }, io: loadSolderIo(), between: () => handles.push(openHandlesOf(file)), ...options() });
    assert.ok(Math.max(...handles) <= 1, `open at the end of each round: ${handles}`);
    assert.equal(openHandlesOf(file), 0);
  });

  test(`on ${where}, a control changed between two rounds is an event of the next`, async () => {
    const ovi = waitingForAChange();
    const inbox = createControlInbox();
    inbox.everyWrite = true;
    inbox.write(ovi.id.knob, 1);
    const shown = await runRounds(ovi, 3, { inbox, between: (round) => inbox.write(ovi.id.knob, 10 * round), ...options() });
    assert.equal(shown.got, 20);
  });

  test(`on ${where}, an Abort between two rounds ends them`, async () => {
    const abort = new AbortController();
    await assert.rejects(runRounds(summing(), ROUNDS, { senal: abort.signal, between: (round) => round === 2 && abort.abort(), ...options() }), (error) => error.abortado);
  });
}
