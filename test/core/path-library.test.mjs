// The path functions computed inside the module by the runtime library (native/solder-library, DT-120, DT-121) against
// core/model/paths.mjs, which the panel and the editor still use: random texts with separators, drives, shares, "."
// and "..", non-ASCII letters and bytes outside UTF-8, read with Windows' and with POSIX's rules, on both engines.
// SOLDER_PROPERTY_DIAGRAMS sets how many texts (default 60).

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { arrayOfStringsToPath, buildPath, isEmptyPath, NOT_A_PATH_TEXT, pathFromText, pathsEqual, pathToArrayOfStrings, pathToText, stripPath } from "../../core/model/paths.mjs";
import { textToBytes, bytesToText } from "../../core/model/string-bytes.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const CASES = Number(process.env.SOLDER_PROPERTY_DIAGRAMS ?? 60);
const ENGINES = ["v8", "wasmtime"];
const PIECES = ["\\", "\\", "/", ".", "..", ":", "C", "c", "a", "B", "ñ", "Ω", "σ", "Σ", "x y", "\\\\", "\\\\?\\", "\udcff", "\udc80"];

function generator(seed) {
  let state = seed >>> 0;
  const next = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296;
  return { int: (low, high) => low + Math.floor(next() * (high - low + 1)), chance: (p) => next() < p };
}

function randomText(rng) {
  if (rng.chance(0.05)) return NOT_A_PATH_TEXT;
  return Array.from({ length: rng.int(0, 6) }, () => PIECES[rng.int(0, PIECES.length - 1)]).join("");
}

/** Two texts made paths, and a third as a name: every path function on them. */
function pathsOVI() {
  return buildOVI(CAT, (b) => {
    const show = (name, block, port, config) => {
      b.node(name, block, config);
      b.wire(port, `${name}.value`);
    };
    for (const name of ["one", "two", "name"]) b.node(name, "str-control");
    for (const [path, text] of [["p1", "one"], ["p2", "two"]]) {
      b.node(path, "string-to-path");
      b.wire(`${text}.result`, `${path}.string`);
    }
    const toText = (name, port) => {
      b.node(`${name}Node`, "path-to-string");
      b.wire(port, `${name}Node.path`);
      show(name, "str-indicator", `${name}Node.string`);
    };
    toText("text", "p1.path");
    b.node("kind", "path-type");
    b.wire("p1.path", "kind.path");
    show("type", "indicator", "kind.type", { type: "u16" });
    b.node("empty", "empty-string-path");
    b.wire("p1.path", "empty.string-path");
    show("isEmpty", "bool-indicator", "empty.result");
    b.node("same", "equal");
    b.wire("p1.path", "same.x");
    b.wire("p2.path", "same.y");
    show("areEqual", "bool-indicator", "same.result");
    for (const [build, name] of [["withText", "name.result"], ["withPath", "p2.path"]]) {
      b.node(build, "build-path");
      b.wire("p1.path", `${build}.base-path`);
      b.wire(name, `${build}.name`);
      toText(`${build}Text`, `${build}.appended-path`);
    }
    b.node("strip", "strip-path");
    b.wire("p1.path", "strip.path");
    toText("strippedText", "strip.stripped-path");
    show("strippedName", "str-indicator", "strip.name");
    b.node("toArray", "path-to-array-of-strings");
    b.wire("p1.path", "toArray.path");
    show("components", "arr-indicator", "toArray.components", { type: { array: "string" } });
    show("relative", "bool-indicator", "toArray.relative");
    b.node("back", "array-of-strings-to-path");
    b.wire("toArray.components", "back.components");
    b.wire("toArray.relative", "back.relative");
    toText("backText", "back.path");
  });
}

/** What paths.mjs says, as the runtime gave it: texts read as Solder strings, paths written as UTF-8. */
function expected({ one, two, name }, rules) {
  // A path's block is written with TextEncoder: an escaped byte of a string becomes U+FFFD there.
  const asStored = (text) => bytesToText(new TextEncoder().encode(text));
  const read = (text) => pathFromText(text, rules);
  const shown = (path) => asStored(pathToText(path, rules));
  const [p1, p2] = [read(one), read(two)];
  const { stripped, name: strippedName } = stripPath(p1);
  const { components, relative } = pathToArrayOfStrings(p1);
  return {
    text: shown(p1), type: p1.kind, isEmpty: isEmptyPath(p1), areEqual: pathsEqual(p1, p2, rules),
    withTextText: shown(buildPath(p1, name, rules)), withPathText: shown(buildPath(p1, p2, rules)),
    strippedText: shown(stripped), strippedName: asStored(strippedName),
    components: components.map(asStored), relative, backText: shown(arrayOfStringsToPath(components, relative)),
  };
}

test("the path functions inside the module give what paths.mjs gives, with both systems' rules, on both engines", async () => {
  const ovi = pathsOVI();
  const compiled = compilar(ovi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  const names = Object.keys(expected({ one: "", two: "", name: "" }, "posix"));
  const rng = generator(20261203);
  for (let k = 0; k < CASES; k++) {
    const texts = { one: randomText(rng), two: rng.chance(0.3) ? undefined : randomText(rng), name: randomText(rng) };
    texts.two ??= texts.one.toUpperCase();
    for (const rules of ["windows", "posix"]) {
      for (const engine of ENGINES) {
        const values = Object.fromEntries(Object.entries(texts).map(([control, text]) => [ovi.id[control], text]));
        const written = await ejecutar(compiled, values, { engine, pathRules: rules });
        const shown = Object.fromEntries(names.map((name) => [name, written[ovi.id[name]]]));
        assert.deepEqual(shown, expected(texts, rules), `${JSON.stringify(texts)} with ${rules} rules on ${engine}`);
      }
    }
  }
});

test("a byte outside UTF-8 in a string becomes one U+FFFD of its own in a path", () => {
  // The rule the library's text.rs follows, checked here against the runtime's own codec.
  assert.deepEqual([...textToBytes(bytesToText(new TextEncoder().encode(bytesToText(Uint8Array.of(0x61, 0xe2, 0x82, 0x41)))))], [0x61, 0xef, 0xbf, 0xbd, 0xef, 0xbf, 0xbd, 0x41]);
});
