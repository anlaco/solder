// Properties of the compiler, over diagrams drawn at random (random-diagrams.mjs): whatever the diagram and whatever
// the panel holds, the compiled OVI shows what the reference evaluator computes (numeric-oracle.mjs), and it shows the
// same wherever the diagram is drawn: on the diagram, in a loop, in a Case, split into clumps or not, and in every Run
// of the loaded OVI, not only the first. The examples of
// the other tests check the cases someone thought of; these check the ones nobody did.
//
// The seeds are fixed, so a run is repeatable: a failure names its seed, which SOLDER_PROPERTY_SEED runs alone.
// SOLDER_PROPERTY_DIAGRAMS=2000 tries that many diagrams instead of the few of every run, from SOLDER_PROPERTY_FIRST_SEED on,
// so a long hunt can be shared between processes.

import assert from "node:assert/strict";
import { test } from "node:test";

import { withoutDebugging } from "../../application/build/application-files.ts";
import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { connectorPortName, strictOviReference } from "../../core/model/ovi-references.ts";
import { CAT, buildOVI, callerCatalog } from "../helpers.mjs";
import { asShown, interestingValues } from "./numeric-oracle.mjs";
import { FINAL, PLACEMENTS, buildDiagram, buildIteratedDiagram, expectedAfterTurns, expectedValues, randomDiagram, randomSource, resolveTypes } from "./random-diagrams.mjs";

const FIRST_SEED = Number(process.env.SOLDER_PROPERTY_FIRST_SEED ?? 1);
// Enough to pass in a few seconds with the rest of the tests; SOLDER_PROPERTY_DIAGRAMS asks for a longer hunt.
const DIAGRAMS = Number(process.env.SOLDER_PROPERTY_DIAGRAMS ?? 60);
const PANELS_PER_DIAGRAM = 4;
const onlySeed = process.env.SOLDER_PROPERTY_SEED ? Number(process.env.SOLDER_PROPERTY_SEED) : null;
const seeds = onlySeed === null ? Array.from({ length: DIAGRAMS }, (_, index) => FIRST_SEED + index) : [onlySeed];

/** A way to say a diagram in a failure message: each node with what it is wired from. */
const describe = (diagram) =>
  [...diagram.controls.map((control) => `${control.name}: ${control.type}`), ...diagram.nodes.map((node) => `${node.name} = ${node.block}(${Object.entries(node.inputs).map(([port, source]) => `${port}: ${source.from}.${source.port}`).join(", ")})`)].join("; ");

/** Panel values for the controls of `diagram`, each drawn from the interesting ones of its type. */
const randomPanel = (diagram, random) => Object.fromEntries(diagram.controls.map((control) => [control.name, random.pick(interestingValues(control.type))]));

const sayPanel = (panel) => JSON.stringify(panel, (_, value) => (typeof value === "bigint" ? `${value}n` : Number.isNaN(value) ? "NaN" : value));

/** The representation of the indicator named `indicator`, as resolveTypes fixed it. */
const indicatorType = (built, indicator) => built.g.nodos.find((node) => node.id === built.id[indicator])?.config?.type;
const sameValue = (actual, expected) => Object.is(actual, expected) || (Number.isNaN(actual) && Number.isNaN(expected));

const asDrawn = (graph) => graph;

/**
 * Compiles `diagram` in `placement` and checks what it shows for each panel; false when its types do not resolve. The
 * panels are Runs of one loaded OVI: the first starts afresh, each later one from the memory the one before left
 * (DT-045), a lifecycle the editor goes through at every Run after the first (DT-114, amendment of 2026-12-09 §4).
 * `prepare` changes the diagram before it is compiled, and `runOptions` gives each Run its own.
 */
async function checkPlacement(diagram, placement, panels, context, { runOptions = () => ({}), prepare = asDrawn } = {}) {
  const built = buildDiagram(diagram, placement, CAT);
  const types = resolveTypes(built, CAT);
  if (!types) return false;
  const compiled = compilar(prepare(built.g), CAT);
  assert.ok(!compiled.errores, `${context}, ${placement.name}: ${JSON.stringify(compiled.errores)}`);
  const keptBetweenRuns = {};
  for (const panel of panels) {
    const written = await ejecutar(compiled, Object.fromEntries(Object.entries(panel).map(([control, value]) => [built.id[control], value])), { estado: keptBetweenRuns, ...runOptions() });
    const expected = expectedValues(diagram, built, types, panel, CAT);
    for (const { indicator, node, port } of built.shown) {
      const [actual, wanted] = [written[built.id[indicator]], asShown(expected[indicator], indicatorType(built, indicator))];
      assert.ok(sameValue(actual, wanted), `${context}, ${placement.name}: ${node}.${port} is ${actual}, not ${wanted}, with ${sayPanel(panel)}`);
    }
  }
  return true;
}

test("a random numeric diagram shows what the reference evaluator computes, wherever it is drawn", async () => {
  let checked = 0;
  for (const seed of seeds) {
    const random = randomSource(seed);
    const diagram = randomDiagram(random, CAT);
    const panels = Array.from({ length: PANELS_PER_DIAGRAM }, () => randomPanel(diagram, random));
    const context = `seed ${seed} (${describe(diagram)})`;
    for (const placement of PLACEMENTS) if (await checkPlacement(diagram, placement, panels, context)) checked++;
  }
  // Most diagrams must be valid ones: a generator that drew only broken wires would check nothing.
  assert.ok(onlySeed !== null || checked >= (seeds.length * PLACEMENTS.length) / 2, `only ${checked} placements had types that resolve`);
});

/** An OVI that calls `built` twice at once, each call with controls and indicators of its own: "0:c1", "1:o2"; `byReference`, by a Call By Reference. */
function twoCallsAtOnce(diagram, built, execution, byReference) {
  const nameOf = (built_name) => built.g.nodos.find((node) => node.id === built.id[built_name]).name;
  const connector = { inputs: diagram.controls.map(({ name }) => nameOf(name)), outputs: built.shown.map(({ indicator }) => nameOf(indicator)) };
  const cat = callerCatalog({ "called.ovi": { g: { ...built.g, vi: { ...built.g.vi, execution, connector } } } });
  const ports = cat.puertos({ tipo: "subvi", config: { vi: "called.ovi" } });
  const portOf = (name) => (byReference ? connectorPortName([...ports.in, ...ports.out].findIndex((port) => port.name === name)) : name);
  const caller = buildOVI(cat, (b) => {
    for (const call of [0, 1]) {
      if (byReference) {
        // Each call has a reference of its own, so a clone of its own (DT-181).
        b.node(`reference ${call}`, "static-ovi-reference", { vi: "called.ovi", strict: true });
        b.node(`${call}`, "call-by-reference", { type: strictOviReference(ports) });
        b.wire(`reference ${call}.reference`, `${call}.reference`);
      } else b.node(`${call}`, "subvi", { vi: "called.ovi" });
      for (const { name, type } of diagram.controls) {
        b.node(`${call}:${name}`, "control", { type });
        b.wire(`${call}:${name}.result`, `${call}.${portOf(nameOf(name))}`);
      }
      for (const { indicator } of built.shown) {
        const { tipo, config } = built.g.nodos.find((node) => node.id === built.id[indicator]);
        b.node(`${call}:${indicator}`, tipo, config);
        b.wire(`${call}.${portOf(nameOf(indicator))}`, `${call}:${indicator}.value`);
      }
    }
  });
  return { caller, cat };
}

const PLACEMENTS_IN_A_SUBOVI = PLACEMENTS.filter(({ structure }) => structure !== "event-structure"); // its Property Node links a control of the top level

/** Two calls at once to `diagram` as a subOVI of shared clones (DT-180): each gives what the evaluator does for its own panel. */
async function checkSharedClones(diagram, placement, panels, context, byReference = false) {
  const built = buildDiagram(diagram, placement, CAT);
  const types = resolveTypes(built, CAT);
  if (!types) return false;
  const { caller, cat } = twoCallsAtOnce(diagram, built, { reentrancy: "shared-clone" }, byReference);
  const compiled = compilar(caller.g, cat);
  assert.ok(!compiled.errores, `${context}, ${placement.name}: ${JSON.stringify(compiled.errores)}`);
  const keptBetweenRuns = {};
  for (let first = 0; first + 1 < panels.length; first++) {
    const values = [0, 1].flatMap((call) => Object.entries(panels[first + call]).map(([control, value]) => [caller.id[`${call}:${control}`], value]));
    const written = await ejecutar(compiled, Object.fromEntries(values), { estado: keptBetweenRuns });
    for (const call of [0, 1]) {
      const expected = expectedValues(diagram, built, types, panels[first + call], CAT);
      for (const { indicator, node, port } of built.shown) {
        const [actual, wanted] = [written[caller.id[`${call}:${indicator}`]], asShown(expected[indicator], indicatorType(built, indicator))];
        assert.ok(sameValue(actual, wanted), `${context}, ${placement.name}, call ${call}: ${node}.${port} is ${actual}, not ${wanted}, with ${sayPanel(panels[first + call])}`);
      }
    }
  }
  return true;
}

for (const byReference of [false, true]) test(`a random diagram in two shared clones at once${byReference ? ", called by reference," : ""} gives each call its own values`, async () => {
  let checked = 0;
  for (const seed of seeds) {
    const random = randomSource(seed);
    const diagram = randomDiagram(random, CAT);
    const panels = Array.from({ length: PANELS_PER_DIAGRAM }, () => randomPanel(diagram, random));
    if (await checkSharedClones(diagram, random.pick(PLACEMENTS_IN_A_SUBOVI), panels, `seed ${seed} (${describe(diagram)})`, byReference)) checked++;
  }
  assert.ok(onlySeed !== null || checked >= seeds.length / 2, `only ${checked} diagrams had types that resolve`);
});

const TURNS = [0, 1, 2, 3, 6];

/**
 * Compiles `diagram` fed back through a shift register, or a Feedback Node of `feedbackDelay` (DT-109), and checks what
 * it shows after `turns` turns; false when its types do not resolve.
 */
async function checkTurns(diagram, turns, waits, panel, context, memory = {}, prepare = asDrawn) {
  const built = buildIteratedDiagram(diagram, turns, waits, CAT, memory);
  const types = resolveTypes(built, CAT);
  if (!types) return false;
  const where = `${context}, ${turns} turns${waits ? " of a subplan" : ""}${memory.feedbackDelay ? `, through a Feedback Node of delay ${memory.feedbackDelay}` : ""}`;
  const compiled = compilar(prepare(built.g), CAT);
  assert.ok(!compiled.errores, `${where}: ${JSON.stringify(compiled.errores)}`);
  const written = await ejecutar(compiled, Object.fromEntries(Object.entries(panel).map(([control, value]) => [built.id[control], value])));
  const expected = expectedAfterTurns(diagram, built, types, panel, turns, CAT, memory);
  for (const indicator of [FINAL, ...built.shown.map((output) => output.indicator)]) {
    const [actual, wanted] = [written[built.id[indicator]], asShown(expected[indicator], indicatorType(built, indicator))];
    assert.ok(sameValue(actual, wanted), `${where}: "${indicator}" is ${actual}, not ${wanted}, with ${sayPanel(panel)}`);
  }
  return true;
}

test("a random diagram fed back through a shift register gives, after N turns, the evaluator applied N times", async () => {
  let checked = 0;
  for (const seed of seeds) {
    const random = randomSource(seed);
    const diagram = randomDiagram(random, CAT);
    const panel = randomPanel(diagram, random);
    const context = `seed ${seed} (${describe(diagram)})`;
    for (const waits of [false, true]) if (await checkTurns(diagram, random.pick(TURNS), waits, panel, context)) checked++;
  }
  assert.ok(onlySeed !== null || checked >= seeds.length, `only ${checked} loops had types that resolve`);
});

const FEEDBACK_DELAYS = [1, 2, 3];

test("a random diagram fed back through a Feedback Node gives, after N turns, the evaluator applied through its delay", async () => {
  let checked = 0;
  for (const seed of seeds) {
    const random = randomSource(seed);
    const diagram = randomDiagram(random, CAT);
    const panel = randomPanel(diagram, random);
    const context = `seed ${seed} (${describe(diagram)})`;
    const memory = { feedbackDelay: random.pick(FEEDBACK_DELAYS) };
    for (const waits of [false, true]) if (await checkTurns(diagram, random.pick(TURNS), waits, panel, context, memory)) checked++;
  }
  assert.ok(onlySeed !== null || checked >= seeds.length, `only ${checked} loops had types that resolve`);
});

const STACKED_ELEMENTS = [2, 3];

test("a random diagram fed back through a stacked shift register gives, after N turns, the evaluator applied through its oldest element", async () => {
  let checked = 0;
  for (const seed of seeds) {
    const random = randomSource(seed);
    const diagram = randomDiagram(random, CAT);
    const panel = randomPanel(diagram, random);
    const context = `seed ${seed} (${describe(diagram)}), through a stacked shift register`;
    const memory = { stackedElements: random.pick(STACKED_ELEMENTS) };
    for (const waits of [false, true]) if (await checkTurns(diagram, random.pick(TURNS), waits, panel, context, memory)) checked++;
  }
  assert.ok(onlySeed !== null || checked >= seeds.length, `only ${checked} loops had types that resolve`);
});

// A debugged clump runs a version of its code of its own, its locals in memory (stackless-debugging.ts), and turning
// debugging on or off changes from one version to the other in the middle of the clump.
test("a random diagram shows the same while it is debugged, its nodes stopping, and debugging goes on and off", async () => {
  // Every diagram is run node by node, much slower than free: a third of the seeds is enough.
  const DEBUGGED_SHARE = 3;
  const STOPS_BEFORE_OFF = 20;
  let stops = 0;
  for (const seed of seeds.slice(0, Math.max(1, Math.ceil(seeds.length / DEBUGGED_SHARE)))) {
    const random = randomSource(seed);
    const diagram = randomDiagram(random, CAT);
    const panels = Array.from({ length: 2 }, () => randomPanel(diagram, random));
    const context = `seed ${seed}, debugged (${describe(diagram)})`;
    const debuggedRun = () => {
      const depurador = {
        alValor() {},
        alConectar: () => depurador.activar(true),
        alNodo() {
          stops++;
          // Off at some stop: the clump goes on in the version without hooks after its next wait, if it has one.
          if (random.chance(1 / STOPS_BEFORE_OFF)) depurador.activar(false);
          // Half of the stops are answered at once and the others later, so that the clump parks at them.
          return random.chance(0.5) ? Promise.resolve() : undefined;
        },
      };
      return { depurador };
    };
    for (const placement of PLACEMENTS) await checkPlacement(diagram, placement, panels, context, { runOptions: debuggedRun });
  }
  assert.ok(stops > 0, "the debugger stopped at the nodes");
});

// A built application is compiled without the debugger's hooks (DT-145 §5), so its clumps are other code than the editor's.
test("a random diagram compiled as an application shows what the reference evaluator computes", async () => {
  let checked = 0;
  for (const seed of seeds) {
    const random = randomSource(seed);
    const diagram = randomDiagram(random, CAT);
    const panels = Array.from({ length: 2 }, () => randomPanel(diagram, random));
    const context = `seed ${seed}, as an application (${describe(diagram)})`;
    for (const placement of PLACEMENTS) if (await checkPlacement(diagram, placement, panels, context, { prepare: withoutDebugging })) checked++;
    for (const waits of [false, true]) if (await checkTurns(diagram, random.pick(TURNS), waits, panels[0], context, {}, withoutDebugging)) checked++;
  }
  assert.ok(onlySeed !== null || checked >= (seeds.length * PLACEMENTS.length) / 2, `only ${checked} diagrams had types that resolve`);
});
