// Time stamps and dates (DT-097, DT-158), as measured in LabVIEW 2026 Q3 (labview-captures/reports/2026-11-16-time-stamp.md, 2026-12-25-time-and-compare.md §2). The texts of a date are checked in the library
// (native/solder-library/src/time/texts.rs), with the words of the language they were measured in.

import assert from "node:assert/strict";
import { test } from "node:test";
import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { dateWords, zoneAt } from "../../core/runtime/wall-clock.mjs";
import * as Gr from "../../core/model/graph.ts";
import { TIME_STAMP } from "../../core/model/types.ts";
import { aTexto, leer } from "../../core/model/ovi-format.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const PLAIN = { string: "str", boolean: "bool", [TIME_STAMP]: "time-stamp" };
const panelBlock = (type, kind) => (type.cluster ? `cluster-${kind}` : type.array ? `arr-${kind}` : PLAIN[type] ? `${PLAIN[type]}-${kind}` : kind);
const typeConfig = (type) => (PLAIN[type] ? null : { type });
const UNITS = 2n ** 64n;

/** A time stamp from a DBL, exactly. */
const at = (seconds) => {
  const whole = Math.floor(seconds);
  return { seconds: BigInt(whole), fraction: BigInt((seconds - whole) * 2 ** 53) * 2n ** 11n };
};
const secondsOf = ({ seconds, fraction }) => Number(seconds) + Number(fraction) / Number(UNITS);

/** The types of the terminals of a node of `block` with controls of `types`, and what runs it. */
function nodeOf(block, types, config = null) {
  const ovi = buildOVI(CAT, (b) => {
    b.node("node", block, config);
    types.forEach((type, input) => {
      if (!type) return;
      b.node(`in ${input}`, panelBlock(type, "control"), typeConfig(type));
      b.wire(`in ${input}.result`, `node.${CAT.puertos({ tipo: block, config }).in[input].name}`);
    });
  });
  const resolved = Gr.tipos(ovi.g, CAT);
  const outs = CAT.puertos({ tipo: block, config }).out.map(({ name }) => ({ name, type: resolved.salidas.get(`${ovi.id.node}.${name}`) }));
  const isBroken = [...resolved.cables.values()].some(({ roto }) => roto);
  return {
    isBroken, outs: outs.map(({ type }) => type),
    async run(values, options = {}) {
      let { g } = ovi;
      const shown = outs.map(({ name, type }) => {
        const made = Gr.crearNodo(g, CAT, panelBlock(type, "indicator"), 0, 0);
        g = PLAIN[type] ? made.g : Gr.fijarConfig(made.g, made.id, { type });
        g = Gr.conectar(g, CAT, { nodo: ovi.id.node, puerto: name, dir: "out" }, { nodo: made.id, puerto: "value", dir: "in" }).g;
        return made.id;
      });
      const compiled = compilar(g, CAT);
      assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
      const written = await ejecutar(compiled, Object.fromEntries(values.flatMap((value, input) => (types[input] ? [[ovi.id[`in ${input}`], value]] : []))), options);
      return shown.map((id) => written[id]);
    },
  };
}
const TS = TIME_STAMP;
const resultOf = async (block, types, values, options) => (await nodeOf(block, types).run(values, options))[0];

test("a time stamp goes from a control to an indicator with every bit, on both engines, and To Time Stamp splits by floor", async () => {
  const value = { seconds: -(2n ** 40n) - 1n, fraction: UNITS - 1n };
  for (const engine of ["v8", "wasmtime"]) {
    const ovi = buildOVI(CAT, (b) => { b.node("in", "time-stamp-control"); b.node("out", "time-stamp-indicator"); b.wire("in.result", "out.value"); });
    assert.deepEqual((await ejecutar(compilar(ovi.g, CAT), { [ovi.id.in]: value }, { engine }))[ovi.id.out], value);
  }
  const MEASURED = [[0, 0n, 0n], [1, 1n, 0n], [1.5, 1n, 2n ** 63n], [-1, -1n, 0n], [3786825600, 3786825600n, 0n], [0.1, 0n, 0x1999999999999a00n], [NaN, 2n ** 63n - 1n, UNITS - 1n], [Infinity, 2n ** 63n - 1n, UNITS - 1n], [-Infinity, -(2n ** 63n), 0n]];
  for (const [number, seconds, fraction] of MEASURED) assert.deepEqual(await resultOf("to-time-stamp", ["number"], [number]), { seconds, fraction }, String(number));
  assert.deepEqual(await resultOf("to-time-stamp", ["i32"], [2]), { seconds: 2n, fraction: 0n });
});

test("only LabVIEW's functions take a time stamp, and they give its types", () => {
  const TAKEN = [["sub", [TS, TS], ["number"]], ["add", [TS, "number"], [TS]], ["add", ["i32", TS], [TS]], ["sub", [TS, "number"], [TS]], ["increment", [TS], [TS]], ["round-to-nearest", [TS], [TS]], ["equal", [TS, TS], ["boolean"]],
    ["greater-or-equal", [TS, TS], ["boolean"]], ["equal-to-0", [TS], ["boolean"]], ["max-and-min", [TS, TS], [TS, TS]], ["in-range-and-coerce", [TS, TS, TS], [TS, "boolean"]], ["select", [TS, "boolean", TS], [TS]],
    ["to-double-precision-float", [TS], ["number"]], ["to-quad-integer", [TS], ["i64"]]];
  for (const [block, types, outs] of TAKEN) {
    const node = nodeOf(block, types);
    assert.deepEqual([node.isBroken, node.outs], [false, outs], `${block} ${types}`);
  }
  const BROKEN = [["sub", ["number", TS]], ["add", [TS, TS]], ["mul", [TS, "number"]], ["mul", ["number", TS]], ["div", [TS, "number"]], ["div", ["number", TS]], ["negate", [TS]], ["absolute-value", [TS]], ["equal", [TS, "number"]], ["equal", ["number", TS]],
    ["to-long-integer", [TS]], ["wait-ms", [TS]], ["to-time-stamp", [TS]], ["format-date-time-string", [null, "string"]], ["format-date-time-string", [null, { array: TS }]]];
  for (const [block, types] of BROKEN) assert.ok(nodeOf(block, types).isBroken, `${block} ${types}`);
});

test("the arithmetic of time stamps is exact, and rounds a half up", async () => {
  const cases = [["sub", [TS, TS], [at(10), at(4)], 6], ["sub", [TS, TS], [at(-1.5), at(4)], -5.5], ["add", [TS, "number"], [at(10), 2.5], at(12.5)], ["add", ["number", TS], [2.5, at(10)], at(12.5)], ["add", [TS, "i32"], [at(10), 2], at(12)],
    ["sub", [TS, "number"], [at(10), 1], at(9)], ["increment", [TS], [at(-0.5)], at(0.5)], ["equal-to-0", [TS], [at(0)], true], ["equal-to-0", [TS], [at(1)], false], ["to-double-precision-float", [TS], [at(1.5)], 1.5], ["to-quad-integer", [TS], [at(1.5)], 1n]];
  for (const [block, types, values, expected] of cases) assert.deepEqual(await resultOf(block, types, values), expected, `${block} ${types}`);
  for (const [seconds, rounded] of [[0.5, 1], [1.5, 2], [2.5, 3], [-0.5, 0], [-1.5, -1], [2.4, 2], [2.6, 3]]) assert.deepEqual(await resultOf("round-to-nearest", [TS], [at(seconds)]), at(rounded), String(seconds));
  const today = { seconds: 3877710389n, fraction: 5n };
  assert.deepEqual(await resultOf("add", [TS, "number"], [today, 2 ** -30]), { seconds: today.seconds, fraction: 5n + 2n ** 34n }, "a DBL of a date would lose it");
});

test("time stamps are compared by both parts, and go through arrays and clusters", async () => {
  const [early, late] = [{ seconds: -1n, fraction: 9n }, { seconds: 0n, fraction: 0n }];
  const said = (block) => Promise.all([[early, late], [late, early], [early, early]].map((pair) => resultOf(block, [TS, TS], pair)));
  assert.deepEqual([await said("less"), await said("greater-or-equal"), await said("equal")], [[true, false, false], [false, true, true], [false, false, true]]);
  assert.deepEqual(await nodeOf("max-and-min", [TS, TS]).run([early, late]), [late, early]);
  assert.deepEqual(await nodeOf("in-range-and-coerce", [TS, TS, TS]).run([at(3), at(5), at(1)]), [at(3), false]);
  const list = nodeOf("add", [{ array: TS }, "number"]);
  assert.deepEqual([list.outs, await list.run([[at(1), at(2.5)], 1])], [[{ array: TS }], [[at(2), at(3.5)]]]);
  assert.deepEqual(await resultOf("sort-1d-array", [{ array: TS }], [[late, at(7), early]]), [early, late, at(7)]);
  const pair = { cluster: [{ name: "when", type: TS }, { name: "n", type: "i32" }] };
  const both = nodeOf("equal", [pair, pair]);
  assert.deepEqual([both.outs[0].cluster.map(({ type }) => type), await both.run([[early, 1], [late, 1]])], [["boolean", "boolean"], [[false, true]]]);
});

test("Seconds To Date/Time and Date/Time To Seconds are each other's inverse, and take what is out of its range", async () => {
  const MEASURED = [[0, [0, 0, 0, 0, 1, 1, 1904, 6, 1, 0]], [-0.25, [0.75, 59, 59, 23, 31, 12, 1903, 5, 365, 0]], [3818534399.5, [0.5, 59, 59, 23, 31, 12, 2024, 3, 366, 0]], [-12748924800, [0, 0, 0, 0, 1, 1, 1500, 2, 1, 0]], [NaN, [0, 40, 46, 1, 26, 9, 33592, 7, 270, 0]]];
  const record = nodeOf("seconds-to-date-time", ["number", "boolean"]);
  for (const [seconds, expected] of MEASURED) assert.deepEqual((await record.run([seconds, true]))[0], expected, String(seconds));
  const type = record.outs[0];
  const back = nodeOf("date-time-to-seconds", [type, "boolean"]);
  const from = async (fields, isUtc = true) => secondsOf((await back.run([fields, isUtc]))[0]);
  for (const [seconds, fields] of MEASURED.slice(0, 4)) assert.equal(await from(fields), seconds);
  const JULY = [0, 9, 5, 14, 3, 7, 2026, 0, 0, 0];
  const withField = (place, value) => JULY.map((field, index) => (index === place ? value : field));
  const ROLLED = [[1, 75, 3865932375], [1, -1, 3865932299], [2, 60, 3865935609], [2, -61, 3865928349], [3, 24, 3865968309], [3, 100, 3866241909], [4, 32, 3868437909], [4, 366, 3897295509], [6, 99, -56944288491], [0, 1.5, 3865932309.5], [0, -0.5, 3865932309.5]];
  for (const [place, value, expected] of ROLLED) assert.equal(await from(withField(place, value)), expected, `${place}: ${value}`);
  assert.equal(await from(withField(5, 13)), 0, "no such month");
});

test("local time goes and comes back through the zone of the computer, summer time included", async () => {
  const toRecord = nodeOf("seconds-to-date-time", ["number", "boolean"]);
  for (const seconds of [3865932309, 3850257909, 3857596200]) {
    const [fields] = await toRecord.run([seconds, false]);
    const { offsetSeconds, isSummer } = zoneAt(seconds - 2082844800);
    assert.deepEqual([fields[3] * 60 + fields[2], fields[9]], [(Math.floor((seconds + offsetSeconds) / 60) % 1440 + 1440) % 1440, isSummer ? 1 : 0]);
    assert.equal(secondsOf((await nodeOf("date-time-to-seconds", [toRecord.outs[0], "boolean"]).run([fields, false]))[0]), seconds);
  }
});

test("now is the computer's clock, on both engines and on a pool", async () => {
  const pool = createNodePool(2);
  try {
    const onPool = (engine) => ({ engine, poolPorts: pool.connect() });
    for (const optionsOf of [() => ({ engine: "v8" }), () => ({ engine: "wasmtime" }), () => onPool("v8"), () => onPool("wasmtime")]) {
      const before = Date.now() / 1000 + 2082844800;
      const now = secondsOf(await resultOf("get-date-time-in-seconds", [], [], optionsOf()));
      assert.ok(now > before - 1 && now < before + 30, `${now} and ${before}`);
      const [text] = await nodeOf("format-date-time-string", ["string", null, "boolean"]).run(["%Y", undefined, true], optionsOf());
      assert.equal(text, String(new Date().getUTCFullYear()));
    }
  } finally {
    await pool.close();
  }
});

test("the texts of a date use the words of the system's language, the same on both engines but for how they shorten a word", async () => {
  const words = dateWords();
  assert.deepEqual([words.length, words.every((word) => word.length > 0)], [41, true]);
  for (const engine of ["v8", "wasmtime"]) {
    const format = nodeOf("format-date-time-string", ["string", "number", "boolean"]);
    const [text] = await format.run(["%Y-%m-%d %H:%M:%S%3u|%j|%w|%U", 3865932309.6789, true], { engine });
    assert.equal(text, "2026-07-03 14:05:09.678|184|5|26", engine);
    assert.equal((await format.run(["", 3865932309, true], { engine }))[0], "14:05:09 07/03/2026");
    const [weekday] = await format.run(["%A", 3865932309, true], { engine });
    assert.ok(weekday.length > 2, weekday);
  }
  const [date, time] = await nodeOf("get-date-time-string", [null, "number", "boolean"]).run([undefined, 3865932309, true]);
  assert.match(date, /^\d\d\/\d\d\/26$/);
  assert.match(time, /^\d\d:05:09 /);
});

test("the words of Spanish and of American English are in the order of each", () => {
  assert.deepEqual(dateWords("es").slice(0, 3), ["domingo", "lunes", "martes"]);
  assert.deepEqual([dateWords("es").at(-1), dateWords("en-US").at(-1), dateWords("en-US").slice(38, 40)], ["DMY", "MDY", ["AM", "PM"]]);
});

/** Elapsed Time in a loop of `turns` that waits `wait` ms a turn: its elapsed seconds and whether the time has elapsed at each. */
async function elapsedOver({ turns, wait, target, reset = null, autoReset }) {
  const ovi = buildOVI(CAT, (b) => {
    b.node("turns", "const", { value: turns, type: "i32" });
    b.loop("f", "for-loop");
    b.wire("turns.result", "f:N.count");
    b.node("time", "elapsed-time", { target, "auto-reset": autoReset }, "f");
    b.node("ms", "const", { value: wait }, "f");
    b.node("wait", "wait-ms", null, "f");
    b.wire("ms.result", "wait.ms");
    b.node("shown", "arr-indicator", { type: { array: "number" } });
    b.node("over", "arr-indicator", { type: { array: "boolean" } });
    b.wire("time.elapsed", "shown.value");
    b.wire("time.has-elapsed", "over.value");
    if (reset !== null) {
      b.node("which", "const", { value: reset, type: "i32" }, "f");
      b.node("is", "equal", null, "f");
      b.wire("f:i.i", "is.x");
      b.wire("which.result", "is.y");
      b.wire("is.result", "time.reset");
    }
  });
  const compiled = compilar(ovi.g, CAT);
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  // The second Run of an OVI in memory, which starts again as the first did.
  const estado = {};
  await ejecutar(compiled, {}, { estado });
  const written = await ejecutar(compiled, {}, { estado });
  return { elapsed: Array.from(written[ovi.id.shown]), over: Array.from(written[ovi.id.over], Boolean) };
}

test("Elapsed Time starts at the first call of a Run, says when the target is reached and starts again", async () => {
  const kept = await elapsedOver({ turns: 4, wait: 20, target: 0.03, autoReset: false });
  assert.equal(kept.elapsed[0], 0);
  assert.ok(kept.elapsed.every((seconds, turn) => turn === 0 || seconds > kept.elapsed[turn - 1]), kept.elapsed.join());
  assert.deepEqual([kept.over[0], kept.over[3]], [false, true]);
  const itself = await elapsedOver({ turns: 4, wait: 20, target: 0.03, autoReset: true });
  const first = itself.over.indexOf(true);
  assert.ok(first > 0 && itself.elapsed[first] >= 0.03 && itself.elapsed[first + 1] === undefined || itself.elapsed[first + 1] < itself.elapsed[first], itself.elapsed.join());
  const reset = await elapsedOver({ turns: 4, wait: 5, target: 100, autoReset: false, reset: 2 });
  assert.equal(reset.elapsed[2], 0);
});

test("High Resolution Polling Wait waits its seconds, and High Resolution Relative Seconds goes on", async () => {
  const started = performance.now();
  await nodeOf("high-resolution-polling-wait", ["number"]).run([0.05]);
  assert.ok(performance.now() - started >= 45);
  assert.equal(typeof (await resultOf("high-resolution-relative-seconds", [], [])), "number");
});

test("a file keeps a time stamp's value to the last bit, and refuses one that is not", () => {
  const value = { seconds: 3877710389n, fraction: UNITS - 1n };
  const ovi = buildOVI(CAT, (b) => { b.node("constant", "time-stamp-constant", { value }); b.node("control", "time-stamp-control", { value: { seconds: -5n, fraction: 3n } }); });
  const text = aTexto(ovi.g, CAT);
  assert.deepEqual(leer(text, CAT).nodos.map(({ config }) => config.value), [value, { seconds: -5n, fraction: 3n }]);
  assert.equal(aTexto(leer(text, CAT), CAT), text);
  assert.throws(() => leer(text.replace("3877710389", '"noon"'), CAT), /time stamp/);
});
