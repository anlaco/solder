// Random programs of OVIs that call one another, each with any reentrancy, directly, by a Static OVI Reference or started and waited for, and what
// DT-180, DT-181 and DT-182 say that they give: a model that keeps every clone and its state apart, and lives only in the tests.

import { loadHierarchy } from "../../core/model/hierarchy.ts";
import { escribir, leer } from "../../core/model/ovi-format.ts";
import { strictOviReference } from "../../core/model/ovi-references.ts";
import { CAT, buildOVI, callerCatalog } from "../helpers.mjs";

const REENTRANCIES = [undefined, "shared-clone", "preallocated"];
const I32 = { type: "i32" };
const SCALE = 3;
/** How many times each branch follows its calls: a loop is a clump of its own, so the branches are at them at once. */
const TURNS = 5;

/**
 * A program: its OVIs, each `{ name, reentrancy, waits, counts, calls }`, of which one calls only those after it, and the calls of the top
 * level, by branch. `random` is a randomSource (random-diagrams.mjs). With one branch the order of the calls is known, so the OVIs may keep a count.
 */
export function randomProgram(random, { branches }) {
  const count = 2 + random.below(4);
  const callsAfter = (index, most) => Array.from({ length: index + 1 < count ? random.below(most + 1) : 0 }, () => randomCall(random, index + 1 + random.below(count - index - 1)));
  const ovis = Array.from({ length: count }, (_, index) => ({
    name: `/program/o${index}.ovi`, reentrancy: random.pick(REENTRANCIES), waits: random.chance(0.5), counts: branches === 1 && random.chance(0.6), calls: callsAfter(index, 3),
  }));
  const topCalls = Array.from({ length: branches }, () => Array.from({ length: 1 + random.below(4) }, () => randomCall(random, random.below(count))));
  return { ovis, topCalls };
}

/** How a call is made: by a subOVI node, by a static reference, or started by a reference opened for it, waited for and closed. */
export const CALL = { direct: "direct", byReference: "by reference", started: "started" };
const randomCall = (random, callee) => ({ callee, how: random.pick([CALL.direct, CALL.direct, CALL.byReference, CALL.started]) });
const COLLECTED = 0x100;
const COLLECTED_MANY_AT_ONCE = 0x140;

/** Draws a call that is started: its reference is opened and closed around it. */
function drawStartedCall(b, id, source, { name, reentrancy }, type, inside) {
  const wire = (from, to) => b.wire(`${id} ${from}`, `${id} ${to}`);
  b.node(`${id} path`, "path-constant", { value: { kind: 0, components: name.split("/").filter(Boolean) } }, inside);
  b.node(`${id} type`, "refnum-constant", { type }, inside);
  b.node(`${id} options`, "num-const", { value: reentrancy ? COLLECTED_MANY_AT_ONCE : COLLECTED, ...I32 }, inside);
  b.node(`${id} open`, "open-ovi-reference", null, inside);
  b.node(`${id} start`, "start-asynchronous-call", { type }, inside);
  b.node(`${id} wait`, "wait-on-asynchronous-call", { type }, inside);
  b.node(`${id} close`, "close-reference", null, inside);
  wire("path.result", "open.ovi-path");
  wire("type.result", "open.type-specifier");
  wire("options.result", "open.options");
  for (const to of ["start", "wait", "close"]) wire("open.ovi-reference", `${to}.reference`);
  for (const [from, to] of [["open", "start"], ["start", "wait"], ["wait", "close"]]) wire(`${from}.error-out`, `${to}.error-in`);
  b.wire(source, `${id} start.terminal-0`);
  // The error's code, 0, is added to what the call gives, so that what follows waits until the reference is closed and its clone free.
  b.node(`${id} code`, "unbundle-by-name", { items: ["code"] }, inside);
  b.node(`${id} given`, "add", null, inside);
  wire("close.error-out", "code.cluster");
  wire("code.element-0", "given.a");
  wire("wait.terminal-1", "given.b");
  return `${id} given.result`;
}

/** Draws `calls` one after another, in the structure `inside` when given, the first with what `from` leaves; the source of what the last one gives. */
function drawCalls(b, calls, from, { ovis, prefix, type, inside }) {
  return calls.reduce((source, { callee, how }, index) => {
    const id = `${prefix}${index}`;
    if (how === CALL.started) return drawStartedCall(b, id, source, ovis[callee], type, inside);
    if (how === CALL.direct) {
      b.node(id, "subvi", { vi: ovis[callee].name }, inside);
      b.wire(source, `${id}.control_1`);
      return `${id}.indicator_1`;
    }
    b.node(`${id} reference`, "static-ovi-reference", { vi: ovis[callee].name, strict: true }, inside);
    b.node(id, "call-by-reference", { type }, inside);
    b.wire(`${id} reference.reference`, `${id}.reference`);
    b.wire(source, `${id}.terminal-0`);
    return `${id}.terminal-1`;
  }, from);
}

/** out = 3 · (what the calls give of a) + a, and, when it counts, how many times it was called with the same data. */
function drawOvi(b, { waits, counts, calls, reentrancy }, tools) {
  b.node("a", "control", I32);
  b.node("scale", "num-const", { value: SCALE, ...I32 });
  b.node("scaled", "mul");
  b.node("sum", "add");
  b.node("out", "indicator", I32);
  b.wire(drawCalls(b, calls, "a.result", { ...tools, prefix: "call" }), "scaled.a");
  b.wire("scale.result", "scaled.b");
  b.wire("scaled.result", "sum.a");
  b.wire("a.result", "sum.b");
  if (waits) {
    b.node("ms", "num-const", { value: 0, ...I32 });
    b.node("wait", "wait-ms");
    b.wire("ms.result", "wait.ms");
  }
  if (counts) {
    b.loop("once", "while-loop");
    b.shiftRegister("times", "once");
    b.node("next", "increment", null, "once");
    b.node("true", "bool-const", { value: true }, "once");
    b.node("counted", "add");
    b.wire("times.left.value", "next.x");
    b.wire("next.result", "times.right.value");
    b.wire("true.result", "once:stop.stop");
    b.wire("sum.result", "counted.a");
    b.wire("times.right.result", "counted.b");
  }
  b.wire(counts ? "counted.result" : "sum.result", "out.value");
  b.connector(["a"], ["out"]);
  if (reentrancy) b.execution({ reentrancy });
}

/** The top-level OVI of the program as the compiler takes it, read from its files, and its indicators in the order of the branches. */
export function drawProgram({ ovis, topCalls }) {
  const drawn = {};
  const plain = buildOVI(CAT, (b) => drawOvi(b, { calls: [] }, {}));
  const type = strictOviReference(callerCatalog({ plain }).puertos({ tipo: "subvi", config: { vi: "plain" } }));
  for (const ovi of ovis.toReversed()) drawn[ovi.name] = buildOVI(callerCatalog(drawn), (b) => drawOvi(b, ovi, { ovis, type }));
  const top = buildOVI(callerCatalog(drawn), (b) => topCalls.forEach((calls, branch) => {
    const [loop, register] = [`loop${branch}`, `register${branch}`];
    b.loop(loop, "for-loop");
    b.shiftRegister(register, loop);
    b.node(`turns${branch}`, "num-const", { value: TURNS, ...I32 });
    b.wire(`turns${branch}.result`, `${loop}:N.count`);
    b.node(`start${branch}`, "num-const", { value: branch + 1, ...I32 });
    b.wire(`start${branch}.result`, `${register}.left.init`);
    b.wire(drawCalls(b, calls, `${register}.left.value`, { ovis, type, prefix: `branch${branch} `, inside: loop }), `${register}.right.value`);
    b.node(`shown${branch}`, "indicator", I32);
    b.wire(`${register}.right.result`, `shown${branch}.value`);
  }));
  const texts = new Map(Object.entries({ ...drawn, "/program/top.ovi": top }).map(([name, { g }]) => [name, JSON.stringify(escribir(g, callerCatalog(drawn)))]));
  const { ovis: loaded, errors } = loadHierarchy("/program/top.ovi", CAT, { resolvePath: (_caller, stored) => stored, loadOVI: (key, cat) => (texts.has(key) ? leer(texts.get(key), cat) : null) });
  if (errors.length) throw new Error(JSON.stringify(errors));
  const program = loaded.get("/program/top.ovi");
  // The file keeps the nodes' names, not their numbers.
  const nameOf = (id) => top.g.nodos.find((node) => node.id === id).name;
  return { ...program, indicators: topCalls.map((_, branch) => program.g.nodos.find((node) => node.name === nameOf(top.id[`shown${branch}`])).id) };
}

/** What the program gives, Run after Run: a function of no arguments for each. */
export function modelOf({ ovis, topCalls }) {
  const moduleData = new Map(); // the counts of what is not in a clone, by instance
  const pools = new Map(); // of each class of clones: all of them from the first made, and the free ones, the next to be taken last
  let references; // by the instance and the node they are in: the clone of each static reference in this Run

  const poolOf = (instance) => pools.get(instance) ?? pools.set(instance, { all: [], free: [] }).get(instance);
  function acquire(instance) {
    const pool = poolOf(instance);
    const clone = pool.free.pop() ?? { counts: new Map() };
    if (!pool.all.includes(clone)) pool.all.push(clone);
    return clone;
  }
  function run(ovi, instance, data, a) {
    const given = follow(ovi.calls, instance, data, a, "call");
    const count = ovi.counts ? (data.get(instance) ?? 0) + 1 : 0;
    if (ovi.counts) data.set(instance, count);
    return (Math.imul(given, SCALE) + a + count) | 0;
  }
  function callByReference(ovi, place, a) {
    if (!ovi.reentrancy) return run(ovi, ovi.name, moduleData, a);
    const instance = ovi.reentrancy === "preallocated" ? `${ovi.name}@references` : ovi.name;
    if (!references.has(place)) {
      const taken = acquire(instance);
      taken.counts.clear();
      references.set(place, taken);
    }
    return run(ovi, instance, references.get(place).counts, a);
  }
  /** By a reference opened for this call alone: its clone begins with no count, and is free when the reference is closed. */
  function start(ovi, a) {
    if (!ovi.reentrancy) return run(ovi, ovi.name, moduleData, a);
    const instance = ovi.reentrancy === "preallocated" ? `${ovi.name}@references` : ovi.name;
    const clone = acquire(instance);
    clone.counts.clear();
    const given = run(ovi, instance, clone.counts, a);
    poolOf(instance).free.push(clone);
    return given;
  }
  function callDirectly(ovi, place, data, a) {
    if (!ovi.reentrancy) return run(ovi, ovi.name, moduleData, a);
    if (ovi.reentrancy === "preallocated") return run(ovi, `${ovi.name}@${place}`, data, a);
    const clone = acquire(ovi.name);
    const given = run(ovi, ovi.name, clone.counts, a);
    poolOf(ovi.name).free.push(clone);
    return given;
  }
  function follow(calls, instance, data, a, prefix) {
    return calls.reduce((value, { callee, how }, index) => {
      const place = `${instance}/${prefix}${index}`;
      if (how === CALL.started) return start(ovis[callee], value);
      return how === CALL.byReference ? callByReference(ovis[callee], place, value) : callDirectly(ovis[callee], place, data, value);
    }, a);
  }
  return () => {
    references = new Map();
    for (const pool of pools.values()) pool.free = pool.all.toReversed();
    const oneTurn = (value, branch) => follow(topCalls[branch], "", moduleData, value, `branch${branch} `);
    return topCalls.map((_, branch) => Array.from({ length: TURNS }).reduce((value) => oneTurn(value, branch), branch + 1));
  };
}
