// The string functions on bytes computed inside the module by the runtime library (native/solder-library/src/
// string_exports.rs, DT-120) against string-reference.mjs, how JavaScript computed them before: random strings with
// ASCII letters of both cases, whitespace, non-ASCII letters and bytes outside UTF-8, random offsets, lengths and flags,
// on both engines. SOLDER_PROPERTY_DIAGRAMS sets how many cases (default 60).

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { bytesToText, textToBytes } from "../../core/model/string-bytes.mjs";
import { STRINGS } from "./string-reference.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const CASES = Number(process.env.SOLDER_PROPERTY_DIAGRAMS ?? 60);
const ENGINES = ["v8", "wasmtime"];
const PIECES = ["a", "b", "A", "B", "ab", "AB", "aB", " ", "\t", "\r\n", "ñ", "Ñ", "€", "x", "\udcff", ""];

function generator(seed) {
  let state = seed >>> 0;
  const next = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  return { int: (low, high) => low + Math.floor(next() * (high - low + 1)), chance: (p) => next() < p };
}

const randomText = (rng, pieces) => Array.from({ length: rng.int(0, pieces) }, () => PIECES[rng.int(0, PIECES.length - 1)]).join("");

/** Every function on the controls: two strings, an offset, a length, a location and the two flags. */
function stringsOVI() {
  return buildOVI(CAT, (b) => {
    for (const name of ["s", "t", "u"]) b.node(name, "str-control");
    for (const name of ["offset", "length", "location"]) b.node(name, "control", { type: "i32" });
    for (const name of ["ignoreCase", "replaceAll"]) b.node(name, "bool-control");
    const node = (name, block, inputs, outputs) => {
      b.node(name, block);
      for (const [port, from] of Object.entries(inputs)) b.wire(`${from}.result`, `${name}.${port}`);
      for (const [port, [shown, indicator, config]] of Object.entries(outputs)) {
        b.node(shown, indicator, config);
        b.wire(`${name}.${port}`, `${shown}.value`);
      }
    };
    const string = (shown) => [shown, "str-indicator"];
    node("subset", "string-subset", { string: "s", offset: "offset", length: "length" }, { substring: string("subset_") });
    node("upper", "to-upper-case", { string: "s" }, { "all-upper-case-string": string("upper_") });
    node("lower", "to-lower-case", { string: "s" }, { "all-lower-case-string": string("lower_") });
    node("reverse", "reverse-string", { string: "s" }, { reversed: string("reverse_") });
    node("rotate", "rotate-string", { string: "s" }, { "first-char-last": string("rotate_") });
    node("trim", "trim-whitespace", { string: "s", location: "location" }, { "trimmed-string": string("trim_") });
    node("replace", "replace-substring", { string: "s", substring: "t", offset: "offset", length: "length" }, { "result-string": string("replaced_"), "replaced-substring": string("removed_") });
    const searchInputs = { "input-string": "s", "search-string": "t", "replace-string": "u", offset: "offset", "ignore-case": "ignoreCase", "replace-all": "replaceAll" };
    node("search", "search-and-replace-string", searchInputs, { "result-string": string("searched_"), "number-of-replacements": ["count_", "indicator", { type: "i32" }], "offset-past-replacement": ["past_", "indicator", { type: "i32" }] });
    node("less", "less", { x: "s", y: "t" }, { result: ["less_", "bool-indicator"] });
    node("equal", "equal", { x: "s", y: "t" }, { result: ["equal_", "bool-indicator"] });
  });
}

/** What the reference gives, its binary strings read back as the runtime shows a string. */
function expected({ s, t, u, offset, length, location, ignoreCase, replaceAll }) {
  const binary = (text) => String.fromCharCode(...textToBytes(text));
  const shown = (binaryString) => bytesToText(Uint8Array.from(binaryString, (character) => character.charCodeAt(0)));
  const [bs, bt, bu] = [binary(s), binary(t), binary(u)];
  const [replaced, removed] = STRINGS.reemplazar(bs, bt, offset, length);
  const search = STRINGS.buscar(bs, bt, bu, offset, ignoreCase, replaceAll);
  return {
    subset_: shown(STRINGS.sub(bs, offset, length)), upper_: shown(STRINGS.mayus(bs)), lower_: shown(STRINGS.minus(bs)),
    reverse_: shown(STRINGS.invertir(bs)), rotate_: shown(STRINGS.rotar(bs)), trim_: shown(STRINGS.recortar(bs, location)),
    replaced_: shown(replaced), removed_: shown(removed), searched_: shown(search.resultado), count_: search.n, past_: search.pasado,
    less_: STRINGS.cmp(bs, bt) < 0, equal_: STRINGS.cmp(bs, bt) === 0,
  };
}

test("the string functions on bytes inside the module give what JavaScript gave, on both engines", async () => {
  const ovi = stringsOVI();
  const compiled = compilar(ovi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const names = Object.keys(expected({ s: "", t: "", u: "", offset: 0, length: 0, location: 0 }));
  const rng = generator(20261204);
  for (let k = 0; k < CASES; k++) {
    const s = randomText(rng, 8);
    // The search string is often a piece of s, so that it is found.
    const t = rng.chance(0.5) && s.length ? s.slice(rng.int(0, s.length - 1)).slice(0, rng.int(0, 3)) : randomText(rng, 2);
    const values = { s, t, u: randomText(rng, 2), offset: rng.int(-2, 12), length: rng.int(-2, 12), location: rng.int(0, 2), ignoreCase: rng.chance(0.5), replaceAll: rng.chance(0.5) };
    const wanted = expected(values);
    for (const engine of ENGINES) {
      const written = await ejecutar(compiled, Object.fromEntries(Object.entries(values).map(([control, value]) => [ovi.id[control], value])), { engine });
      const shown = Object.fromEntries(names.map((name) => [name, written[ovi.id[name]]]));
      assert.deepEqual(shown, wanted, `${JSON.stringify(values)} on ${engine}`);
    }
  }
});
