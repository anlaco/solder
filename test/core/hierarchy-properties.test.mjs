// Properties of the calls between OVIs, over programs drawn at random (random-hierarchies.mjs): whatever the reentrancy of each OVI, whoever
// calls it and whether directly, by reference or started and waited for, it gives what the model of DT-180, DT-181 and DT-182 says, in every Run, on one thread and on a pool.
// The variables of compiler-properties.test.mjs ask for a longer hunt here too; a failure names its seed.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { randomSource } from "./random-diagrams.mjs";
import { CALL, drawProgram, modelOf, randomProgram } from "./random-hierarchies.mjs";

const FIRST_SEED = Number(process.env.SOLDER_PROPERTY_FIRST_SEED ?? 1);
const PROGRAMS = Number(process.env.SOLDER_PROPERTY_DIAGRAMS ?? 40);
const RUNS = 3;
const onlySeed = process.env.SOLDER_PROPERTY_SEED;
const seeds = onlySeed ? [Number(onlySeed)] : Array.from({ length: PROGRAMS }, (_, index) => FIRST_SEED + index);

const pool = createNodePool(4);
after(() => pool.close());

function compiledProgram(program, context) {
  const { g, cat, indicators } = drawProgram(program);
  const compiled = compilar(g, cat, { name: "top.ovi", key: "/program/top.ovi" });
  assert.equal(compiled.errores, undefined, `${context}: ${JSON.stringify(compiled.errores)}`);
  return { compiled, indicators };
}

/** Runs the program `runs` times, each from what the one before left, on a pool or on one thread, and compares each with the model. */
async function checkRuns(program, { compiled, indicators }, { runs, onPool, context, options = () => ({}) }) {
  const [expected, estado] = [modelOf(program), {}];
  for (let turn = 0; turn < runs; turn++) {
    const shown = await ejecutar(compiled, {}, { estado, senal: AbortSignal.timeout(20_000), ...(onPool && { poolPorts: pool.connect() }), ...options() });
    assert.deepEqual(indicators.map((id) => shown[id]), expected(), `${context}, ${onPool ? "on a pool" : "on one thread"}, Run ${turn + 1}`);
  }
}

async function checkProgram(seed, branches) {
  const program = randomProgram(randomSource(seed), { branches });
  const context = `seed ${seed}, ${JSON.stringify(program)}`;
  const drawn = compiledProgram(program, context);
  for (const onPool of [false, true]) await checkRuns(program, drawn, { runs: RUNS, onPool, context });
}

test("one branch of calls: each OVI keeps its count where its reentrancy says", async () => {
  for (const seed of seeds) await checkProgram(seed, 1);
});

test("several branches of calls at once: none sees another's values", async () => {
  for (const seed of seeds) await checkProgram(seed, 4);
});

/** A debugger that stops the Run at every node and lets it go on at once. */
function stoppingEverywhere() {
  const depurador = { alConectar: () => depurador.activar(true), alValor: () => {}, alNodo: () => Promise.resolve() };
  return { depurador };
}

test("a Run that the debugger stops at every node gives the same", async () => {
  const PROGRAMS_DEBUGGED = 8;
  for (const seed of seeds.slice(0, PROGRAMS_DEBUGGED)) {
    const program = randomProgram(randomSource(seed), { branches: 1 });
    const context = `seed ${seed}, stopped at every node, ${JSON.stringify(program)}`;
    await checkRuns(program, compiledProgram(program, context), { runs: 2, onPool: false, context, options: stoppingEverywhere });
  }
});

const direct = (callee) => ({ callee, how: CALL.direct });
const byReference = (callee) => ({ callee, how: CALL.byReference });
const ovi = (index, calls, reentrancy) => ({ name: `/program/o${index}.ovi`, reentrancy, waits: false, counts: false, calls });

/** Programs of OVIs that never wait but for their turn at another one, which is what was forgotten: until 2026-12-31 one Run in six went wrong. */
const TURN_INSIDE_A_CALL = [
  ["a shared clone that calls a non-reentrant OVI", { ovis: [ovi(0, [direct(1), direct(1)], "shared-clone"), ovi(1, [])], topCalls: [[direct(0)], [direct(0)], [direct(1)]] }],
  ["a non-reentrant OVI that calls another, called by reference", { ovis: [ovi(0, [direct(1), direct(1)]), ovi(1, [])], topCalls: [[byReference(0)], [byReference(0)], [byReference(1)]] }],
];

for (const [what, program] of TURN_INSIDE_A_CALL) {
  test(`${what} may park inside the call and goes on from there`, async () => {
    const drawn = compiledProgram(program, what);
    await checkRuns(program, drawn, { runs: 60, onPool: true, context: what });
  });
}
