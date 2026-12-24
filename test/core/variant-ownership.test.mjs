// Who keeps a variant (DT-147, amendment of 2026-12-23 §4): a cell owns one reference to a counted value, so every place that keeps
// one, a shift register, a tunnel, an array's element, a cluster's field, counts one more and lets go of the one it had. One
// forgotten is memory lost for ever, one too many a value freed while it is seen. Each structure runs few turns and many,
// which end with the same values: the blocks in use have to be as many (heap-census.mjs), and the values the same.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI, callerCatalog } from "../helpers.mjs";
import { blocksInUse } from "./heap-census.mjs";

const pool = createNodePool(4);
after(() => pool.close());

// Every value of a turn repeats after 3, 4 or 5 turns, so a number of turns and that one plus 60 end alike.
const FEW_TURNS = 60;
const MANY_TURNS = 600;
const WITH_VARIANT = { cluster: [{ name: "label", type: "string" }, { name: "held", type: "variant" }] };

/** Leaves in the node `name` the turn of `loop` modulo `divisor`, as "name.remainder". */
function remainder(b, name, loop, divisor, inside = loop) {
  b.node(`${name} by`, "num-const", { type: "i32", value: divisor }, inside);
  b.node(name, "quotient-remainder", null, inside);
  b.wire(`${loop}:i.i`, `${name}.x`);
  b.wire(`${name} by.result`, `${name}.y`);
}

/** The variant of the turn, "made.variant-out": a number, with an attribute whose name and value change from turn to turn. */
function makeVariant(b) {
  remainder(b, "third", "loop", 3);
  remainder(b, "quarter", "loop", 4);
  b.node("number", "to-variant", null, "loop");
  b.wire("third.remainder", "number.anything");
  b.node("name", "number-to-decimal-string", null, "loop");
  b.wire("quarter.remainder", "name.number");
  b.node("made", "set-variant-attribute", null, "loop");
  b.wire("number.variant", "made.variant");
  b.wire("name.decimal-integer-string", "made.name");
  b.wire("third.remainder", "made.value");
}

const show = (b, from, name = "shown", inside = "loop") => {
  b.node(name, "variant-indicator", null, inside);
  b.wire(from, `${name}.value`);
};
const showArray = (b, from, name = "shown", inside = "loop") => {
  b.node(name, "arr-indicator", { type: { array: "variant" } }, inside);
  b.wire(from, `${name}.value`);
};
/** An inner For Loop of as many turns as the outer one's modulo 5, so what it gathers grows and shrinks. */
const innerLoop = (b) => {
  remainder(b, "fifth", "loop", 5);
  b.loop("inner", "for-loop");
  b.inside("inner", "loop");
  b.wire("fifth.remainder", "inner:N.count");
};

const STRUCTURES = {
  "a shift register that gathers attributes": (b) => {
    b.shiftRegister("register", "loop");
    b.node("nothing", "variant-constant");
    b.wire("nothing.result", "register.left.init");
    b.node("gathered", "set-variant-attribute", null, "loop");
    b.wire("register.left.value", "gathered.variant");
    b.wire("name.decimal-integer-string", "gathered.name");
    b.wire("made.variant-out", "gathered.value");
    b.wire("gathered.variant-out", "register.right.value");
    show(b, "register.right.result", "after", null);
  },
  "attributes set and taken away again": (b) => {
    b.node("less", "delete-variant-attribute", null, "loop");
    b.wire("made.variant-out", "less.variant");
    b.wire("name.decimal-integer-string", "less.name");
    show(b, "less.variant-out");
  },
  "an array gathered by a tunnel, longer and shorter": (b) => {
    innerLoop(b);
    b.node("each", "to-variant", null, "inner");
    b.wire("inner:i.i", "each.anything");
    showArray(b, "each.variant");
  },
  "the last value of an inner loop, which may have no turns": (b) => {
    innerLoop(b);
    b.node("each", "to-variant", null, "inner");
    b.wire("inner:i.i", "each.anything");
    b.tunnel("last", "inner", "out");
    b.tunnelMode("last", "last-value");
    b.wire("each.variant", "last.x");
    show(b, "last.y");
  },
  "a Case's tunnel": (b) => {
    b.node("zero", "num-const", { type: "i32", value: 0 }, "loop");
    b.node("is first", "equal", null, "loop");
    b.wire("third.remainder", "is first.x");
    b.wire("zero.result", "is first.y");
    b.loop("case", "case-structure");
    b.inside("case", "loop");
    b.wire("is first.result", "case:sel.selector");
    b.tunnel("chosen", "case", "out");
    b.wire("made.variant-out", "chosen.x-0");
    b.wire("number.variant", "chosen.x-1");
    show(b, "chosen.y");
  },
  "a Feedback Node of several turns": (b) => {
    b.node("before", "feedback-node", { delay: 3 }, "loop");
    b.wire("made.variant-out", "before.input");
    show(b, "before.output");
  },
  "a cluster's field": (b) => {
    b.node("bundled", "bundle", { type: WITH_VARIANT }, "loop");
    b.wire("name.decimal-integer-string", "bundled.campo-0");
    b.wire("made.variant-out", "bundled.campo-1");
    b.shiftRegister("register", "loop");
    b.wire("bundled.result", "register.right.value");
    b.node("taken", "unbundle", { type: WITH_VARIANT }, "loop");
    b.wire("register.left.value", "taken.value");
    show(b, "taken.campo-1");
  },
  "an array built, turned, cut and indexed": (b) => {
    b.node("built", "build-array", { inputs: 3 }, "loop");
    for (const [index, from] of ["made.variant-out", "number.variant", "made.variant-out"].entries()) b.wire(from, `built.element-${index}`);
    b.node("turned", "reverse-1d-array", null, "loop");
    b.wire("built.result", "turned.array");
    b.node("cut", "array-subset", null, "loop");
    b.wire("turned.result", "cut.array");
    b.wire("third.remainder", "cut.index");
    showArray(b, "cut.result", "rest");
    b.node("one", "index-array", { dims: 1 }, "loop");
    b.wire("turned.result", "one.array");
    b.wire("quarter.remainder", "one.index");
    show(b, "one.element");
  },
  "every name and value of a variant": (b) => {
    b.node("all", "get-variant-attribute", null, "loop");
    b.wire("made.variant-out", "all.variant");
    showArray(b, "all.values");
  },
  "an attribute asked for as a variant, there or not": (b) => {
    b.node("zero", "str-const", { value: "0" }, "loop");
    b.node("one", "get-variant-attribute", null, "loop");
    b.wire("made.variant-out", "one.variant");
    b.wire("zero.result", "one.name");
    b.wire("number.variant", "one.default-value");
    show(b, "one.values");
  },
  "variants inside variants, and out again": (b) => {
    b.node("outer", "to-variant", null, "loop");
    b.wire("made.variant-out", "outer.anything");
    b.node("inner", "variant-to-data", null, "loop");
    b.wire("outer.variant", "inner.variant");
    b.wire("number.variant", "inner.type");
    show(b, "inner.data");
  },
  "a cluster with a variant, into a variant and back": (b) => {
    b.node("bundled", "bundle", { type: WITH_VARIANT }, "loop");
    b.wire("name.decimal-integer-string", "bundled.campo-0");
    b.wire("made.variant-out", "bundled.campo-1");
    b.node("outer", "to-variant", null, "loop");
    b.wire("bundled.result", "outer.anything");
    b.node("back", "variant-to-data", null, "loop");
    b.wire("outer.variant", "back.variant");
    b.wire("bundled.result", "back.type");
    b.node("taken", "unbundle", { type: WITH_VARIANT }, "loop");
    b.wire("back.data", "taken.value");
    show(b, "taken.campo-1");
  },
  "a queue": (b) => {
    b.node("nothing", "variant-constant");
    b.node("queue", "obtain-queue");
    b.wire("nothing.result", "queue.element-data-type");
    b.node("in", "enqueue-element", null, "loop");
    b.wire("queue.queue-out", "in.queue");
    b.wire("made.variant-out", "in.element");
    b.node("out", "dequeue-element", null, "loop");
    b.wire("in.queue-out", "out.queue");
    b.wire("in.error-out", "out.error-in");
    show(b, "out.element");
  },
  "a Local Variable": (b) => {
    b.node("panel", "variant-indicator", null, "loop");
    b.node("written", "local-variable", { link: b.nodeName("panel"), write: true }, "loop");
    b.wire("made.variant-out", "written.value");
    b.wire("number.variant", "panel.value");
  },
};

/** Compiles the structure `body` in a loop of `turns`. */
function compiled(body, turns, cat = CAT) {
  const ovi = buildOVI(cat, (b) => {
    b.loop("loop", "for-loop");
    b.node("turns", "num-const", { type: "i32", value: turns });
    b.wire("turns.result", "loop:N.count");
    makeVariant(b);
    body(b);
  });
  const module = compilar(ovi.g, cat);
  assert.equal(module.errores, undefined, JSON.stringify(module.errores));
  return { module, name: (id) => Object.keys(ovi.id).find((name) => ovi.id[name] === id) };
}

/** What a Run shows, by name, and how many blocks it leaves in use. */
async function runOnce({ module, name }, { state = {}, ...options } = {}) {
  const shown = await ejecutar(module, {}, { estado: state, runHost: "javascript", ...options });
  const memory = new DataView(state.memory.buffer, state.memory.byteOffset, state.memory.byteLength);
  return { shown: Object.fromEntries(Object.entries(shown).map(([id, value]) => [name(id), value])), inUse: blocksInUse(module, memory).size };
}

for (const [structure, body] of Object.entries(STRUCTURES)) {
  test(`${structure}: many turns leave the values and the blocks that few do`, async () => {
    const [few, many] = [await runOnce(compiled(body, FEW_TURNS)), await runOnce(compiled(body, MANY_TURNS))];
    assert.ok(Object.keys(few.shown).length > 0);
    // Which of two writers of the panel came last is not told: only its blocks are compared.
    if (structure !== "a Local Variable") assert.deepEqual(many.shown, few.shown);
    assert.equal(many.inUse, few.inUse);
  });
}

test("a subOVI's terminals keep the variant of each call, and let go of the one before", async () => {
  const called = buildOVI(CAT, (b) => {
    b.node("in", "variant-control");
    b.node("label", "str-const", { value: "seen" });
    b.node("set", "set-variant-attribute");
    b.wire("in.result", "set.variant");
    b.wire("label.result", "set.name");
    b.wire("in.result", "set.value");
    b.node("out", "variant-indicator");
    b.wire("set.variant-out", "out.value");
    b.connector(["in"], ["out"]);
  });
  const names = called.g.vi.connector;
  const cat = callerCatalog({ "called.ovi": called });
  const portOf = (entry) => (typeof entry === "string" ? entry : entry.name);
  const body = (b) => {
    b.node("call", "subvi", { vi: "called.ovi" }, "loop");
    b.wire("made.variant-out", `call.${portOf(names.inputs[0])}`);
    show(b, `call.${portOf(names.outputs[0])}`);
  };
  const [few, many] = [await runOnce(compiled(body, FEW_TURNS, cat)), await runOnce(compiled(body, MANY_TURNS, cat))];
  assert.deepEqual(many, few);
});

test("Runs of an OVI that stays loaded leave the blocks its first one did", async () => {
  const ovi = compiled(STRUCTURES["a shift register that gathers attributes"], FEW_TURNS);
  const state = {};
  const seen = [];
  for (let run = 0; run < 5; run++) seen.push(await runOnce(ovi, { state }));
  for (const later of seen.slice(1)) assert.deepEqual(later, seen[0]);
});

test("on a pool of threads, loops that share a variant leave as many blocks after many turns as after few", async () => {
  const LOOPS = 4;
  const build = (turns) => {
    const ovi = buildOVI(CAT, (b) => {
      b.node("shared", "variant-control");
      for (let index = 0; index < LOOPS; index++) {
        const loop = `loop${index}`;
        b.loop(loop, "for-loop");
        b.node(`turns${index}`, "num-const", { type: "i32", value: turns });
        b.wire(`turns${index}.result`, `${loop}:N.count`);
        remainder(b, `part${index}`, loop, 4);
        b.node(`name${index}`, "number-to-decimal-string", null, loop);
        b.wire(`part${index}.remainder`, `name${index}.number`);
        b.node(`set${index}`, "set-variant-attribute", null, loop);
        b.wire("shared.result", `set${index}.variant`);
        b.wire(`name${index}.decimal-integer-string`, `set${index}.name`);
        b.wire(`part${index}.remainder`, `set${index}.value`);
        show(b, `set${index}.variant-out`, `shown${index}`, loop);
      }
    });
    const module = compilar(ovi.g, CAT);
    assert.equal(module.errores, undefined, JSON.stringify(module.errores));
    return { module, name: (id) => Object.keys(ovi.id).find((name) => ovi.id[name] === id) };
  };
  const [few, many] = [await runOnce(build(400), { poolPorts: pool.connect() }), await runOnce(build(40_000), { poolPorts: pool.connect() })];
  assert.deepEqual(many.shown, few.shown);
  // Each thread keeps a stack for the library, taken the first time it calls it, and a short Run may not reach every thread.
  assert.ok(Math.abs(many.inUse - few.inUse) <= LOOPS, `${few.inUse} blocks after few turns, ${many.inUse} after many`);
});
