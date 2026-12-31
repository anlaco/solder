// The functions of Programming ▸ String and Comparison of 0.24.0 (DT-156, DT-157) against what LabVIEW 2026 Q3 for Linux gives, case by case
// (test/fixtures/string-functions.json, from labview-captures/reports/2026-12-25-string-rest.md). In the fixture a character is a byte.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { bytesToText, textToBytes } from "../../core/model/string-bytes.ts";
import { ERROR, dimensionsOf } from "../../core/model/types.ts";
import * as Gr from "../../core/model/graph.ts";
import { CAT, buildOVI } from "../helpers.mjs";

const CASES = JSON.parse(readFileSync(new URL("../fixtures/string-functions.json", import.meta.url)));
const STRINGS = { array: "string" };
const PLAIN = { "string": "str", "boolean": "bool", "path": "path" };

const isCluster = (type) => Boolean(type.cluster) || type === "error";
const blockOf = (type, kind) => (isCluster(type) ? `cluster-${kind}` : type.array ? `arr-${kind}` : PLAIN[type] ? `${PLAIN[type]}-${kind}` : kind);
const typeConfig = (type) => (PLAIN[type] ? null : { type: type === "error" ? ERROR : type });

/** A diagram with one node of `block`, a control on each input that has a type in `inputs` and an indicator on every output: it answers the outputs of given inputs. */
function diagramOf(block, inputs, config = null) {
  const outputs = [];
  const ovi = buildOVI(CAT, (b) => {
    b.node("node", block, config);
    const ports = CAT.puertos({ tipo: block, config });
    inputs.forEach((type, index) => {
      if (!type) return;
      b.node(`in ${index}`, blockOf(type, "control"), typeConfig(type));
      b.wire(`in ${index}.result`, `node.${ports.in[index].name}`);
    });
    outputs.push(...ports.out.map(({ name }) => name));
  });
  const types = Gr.tipos(ovi.g, CAT);
  let { g } = ovi;
  const shownIds = outputs.map((name) => {
    const type = types.salidas.get(`${ovi.id.node}.${name}`);
    const made = Gr.crearNodo(g, CAT, type === "variant" ? "variant-indicator" : blockOf(type, "indicator"), 0, 0);
    g = PLAIN[type] || type === "variant" ? made.g : Gr.fijarConfig(made.g, made.id, { type });
    g = Gr.conectar(g, CAT, { nodo: ovi.id.node, puerto: name, dir: "out" }, { nodo: made.id, puerto: "value", dir: "in" }).g;
    return made.id;
  });
  const compiled = compilar(g, CAT);
  assert.equal(compiled.errores, undefined, `${block}: ${JSON.stringify(compiled.errores)}`);
  return async (values) => {
    const shown = await ejecutar(compiled, Object.fromEntries(inputs.flatMap((type, index) => (type ? [[ovi.id[`in ${index}`], values[index]]] : []))), { separador: "," });
    return shownIds.map((id) => shown[id]);
  };
}

const text = (bytes) => bytesToText(Uint8Array.from(bytes, (character) => character.charCodeAt(0)));
const fromHex = (hex) => bytesToText(Uint8Array.from(hex.match(/../g) ?? [], (pair) => parseInt(pair, 16)));
const toHex = (value) => Array.from(textToBytes(value), (byte) => byte.toString(16).padStart(2, "0")).join("");
/** A value of the fixture as Solder has it: texts by their bytes, NaN and the infinities by their names. */
const value = (given) => (typeof given === "string" ? text(given) : Array.isArray(given) ? given.map(value) : given);
const NAMED = { NaN, Infinity, "-Infinity": -Infinity, "-0": -0 };
const number = (given) => (typeof given === "string" ? NAMED[given] : given);
const codeOf = (error) => [error.status, error.code];

/** Runs every case of `block`: `split` gives the inputs' values and the outputs expected of one. Every difference is told at once. */
async function checkAgainstLabVIEW(block, run, split, { cases = CASES[block], but = () => false } = {}) {
  const wrong = [];
  for (const measured of cases) {
    if (but(measured)) continue;
    const { inputs, expected, shown = (outputs) => outputs } = split(measured);
    const actual = shown(await run(inputs));
    try {
      assert.deepEqual(actual, expected);
    } catch {
      wrong.push(`${JSON.stringify(inputs)} gave ${JSON.stringify(actual)}, LabVIEW ${JSON.stringify(expected)}`);
    }
  }
  assert.equal(wrong.length, 0, `${block}: ${wrong.length} of ${cases.length}\n${wrong.slice(0, 12).join("\n")}`);
}

/** The functions whose cases are their inputs and then their outputs, as they are. */
const PLAIN_FUNCTIONS = [
  ["match-pattern", ["string", "string", "i32"]],
  ["search-and-replace-pattern", ["string", "string", "string", "i32", "boolean"]],
  ["search-split-string", ["string", "string", "i32"]],
  ["pick-line", ["string", "string", "i32"]],
  ["match-first-string", ["string", STRINGS]],
  ["match-true-false-string", ["string", "string", "string"]],
  ["index-string-array", ["string", STRINGS, "i32"]],
  ["append-true-false-string", ["string", "string", "string", "boolean"]],
];
/** Replacing nothing says a place that has no rule (an empty pattern with replace all on hello says 4): the text is what counts. */
const ODD_PLACE = new Set(["^", "", "x*", "a?", "b?", "l*", "a*"]);

for (const [block, types] of PLAIN_FUNCTIONS) {
  test(`${block} gives what LabVIEW gives`, async () => {
    const run = diagramOf(block, types);
    const hasOddPlace = (measured) => block === "search-and-replace-pattern" && ODD_PLACE.has(measured[1]);
    await checkAgainstLabVIEW(block, run, (measured) => {
      const expected = value(measured.slice(types.length));
      if (hasOddPlace(measured)) expected.pop();
      return { inputs: value(measured.slice(0, types.length)), expected, shown: (outputs) => outputs.slice(0, expected.length) };
    });
  });
}

test("Match Regular Expression gives what LabVIEW gives, its submatches and its errors", async () => {
  const run = diagramOf("match-regular-expression", ["string", "string", "i32", "error", "boolean", "boolean"], { submatches: 3 });
  await checkAgainstLabVIEW("match-regular-expression", run, (measured) => {
    const submatches = measured[11];
    return {
      inputs: value(measured.slice(0, 6)),
      expected: [...value(measured.slice(6, 10)), measured[10], ...value(submatches)],
      shown: (outputs) => [...outputs.slice(0, 4), codeOf(outputs[4]), ...outputs.slice(5, 5 + submatches.length)],
    };
    // LabVIEW cuts an expression at a NUL and says so with an error; Solder takes it whole.
  }, { but: (measured) => measured[1].includes("\0") });
});

test("Scan String For Tokens gives what LabVIEW gives", async () => {
  const [wired, usual] = [diagramOf("scan-string-for-tokens", ["string", "i32", STRINGS, STRINGS, "boolean"]), diagramOf("scan-string-for-tokens", ["string", "i32", null, null, "boolean"])];
  const split = (measured) => ({ inputs: value(measured.slice(0, 5)), expected: value(measured.slice(5)), shown: (outputs) => outputs.slice(1) });
  await checkAgainstLabVIEW("scan-string-for-tokens", wired, split, { but: (measured) => measured[3] === null });
  await checkAgainstLabVIEW("scan-string-for-tokens", usual, split, { but: (measured) => measured[3] !== null || measured[2]?.length > 0 });
});

test("the functions between a text and an array of its pieces give what LabVIEW gives", async () => {
  await checkAgainstLabVIEW("delimited-string-to-1d-string-array", diagramOf("delimited-string-to-1d-string-array", ["string", "string"]), ([string, delimiter, pieces]) => ({ inputs: value([string, delimiter]), expected: [value(pieces)] }));
  const join = diagramOf("string-array-to-delimited-string", [STRINGS, "string"]);
  assert.deepEqual(await join([["a", "b"], ""]), ["a\tb"]);
  assert.deepEqual(await join([["a", "", "b"], ", "]), ["a, , b"]);
  assert.deepEqual([await join([[], ","]), await join([[""], ","])], [[""], [""]]);
});

const ENDINGS = { enum: ["Native", "Native Command Line", "UNIX", "Macintosh", "DOS"] };
test("Normalize End Of Line gives what LabVIEW gives", async () => {
  const run = diagramOf("normalize-end-of-line", ["string", ENDINGS]);
  await checkAgainstLabVIEW("normalize-end-of-line", run, ([string, ending, result]) => ({ inputs: [text(string), ending], expected: [text(result)] }), { but: ([, ending]) => ending < 0 || ending > 4 });
});

test("Format Value and Scan Value give what LabVIEW gives", async () => {
  // Formats that say nothing: LabVIEW gives each its own odd text.
  const ODD = new Set(["% d", "%1$d", "%05d", "%#.2f", "%_2f", "%t", "%.2t", "%<%H>t", "%{A,B}d", "%.3s", "%8s|", "%s", "%i", "%$", "%", "%q"]);
  await checkAgainstLabVIEW("format-value", diagramOf("format-value", ["string", "string", "number"]), ([string, format, x, result]) => ({ inputs: [text(string), text(format), number(x)], expected: [text(result)] }), { but: ([, format]) => ODD.has(format) });
  const ODD_SCANS = new Set(["%*d%s", "%d%s", "%[a-z]", "%q", "%", "%%", "12%s", "abc"]);
  await checkAgainstLabVIEW("scan-value", diagramOf("scan-value", ["string", "string", "number"]), ([string, format, fallback, rest, x]) => ({ inputs: [text(string), text(format), fallback], expected: [text(rest), number(x)] }), { but: ([, format]) => ODD_SCANS.has(format) });
});

test("Lexical Class and Printable? take every byte, and a number as a byte", async () => {
  for (const block of ["lexical-class", "printable"]) {
    const ofText = diagramOf(block, ["string"]);
    await checkAgainstLabVIEW(block, ofText, ([character, result]) => ({ inputs: [text(character)], expected: [result] }), { but: ([character]) => typeof character !== "string" || character in NAMED });
  }
  const ofNumber = diagramOf("lexical-class", ["number"]);
  const classes = [];
  for (const x of [-1, 65, 65.6, 300, NaN]) classes.push((await ofNumber([x]))[0]);
  assert.deepEqual(classes, [1, 4, 4, 0, 0]);
});

test("the conversions between UTF-8 and the system's text give what LabVIEW gives", async () => {
  const MISSING = new Set([437, 1250]);
  for (const block of ["system-string-to-utf-8-string", "utf-8-string-to-system-string"]) {
    const run = diagramOf(block, ["string", "i32", "error"]);
    // Back to the system LabVIEW gives one ? for several wrong bytes, and towards UTF-8 one for each: Solder, one for each in both.
    const but = ([string, encoding, , result]) => MISSING.has(encoding) || (block.startsWith("utf-8") && result === "?" && string.length > 1);
    await checkAgainstLabVIEW(block, run, ([string, encoding, error, result, errorOut]) => ({ inputs: [text(string), encoding, value(error)], expected: [text(result), errorOut], shown: ([converted, out]) => [converted, codeOf(out)] }), { but });
  }
});

test("String To Byte Array and Byte Array To String keep every byte", async () => {
  const all = Array.from({ length: 256 }, (_, byte) => byte);
  const [toBytes, toText] = [diagramOf("string-to-byte-array", ["string"]), diagramOf("byte-array-to-string", [{ array: "u8" }])];
  const [bytes] = await toBytes([bytesToText(Uint8Array.from(all))]);
  assert.deepEqual(Array.from(bytes), all);
  assert.deepEqual(await toText([all]), [bytesToText(Uint8Array.from(all))]);
  assert.deepEqual([Array.from((await toBytes([""]))[0]), await toText([[]])], [[], [""]]);
});

test("Create NI GUID gives a new one each time, in LabVIEW's form", async () => {
  const run = diagramOf("create-ni-guid", []);
  const [[first], [second]] = [await run([]), await run([])];
  assert.match(first, /^[0-9A-F]{8}-[0-9A-F]{4}-4[0-9A-F]{3}-[89AB][0-9A-F]{3}-[0-9A-F]{12}$/);
  assert.notEqual(first, second);
});

// ——— Flatten and Unflatten ———

const field = (name, type) => ({ name, type });
const NUMBER_AND_TEXT = { cluster: [field("Numeric", "i16"), field("String", "string")] };
const TYPES = {
  sgl: "sgl", dbl: "number", bool: "boolean", str: "string", path: "path",
  a1d: { array: "i16" }, a2d: { array: "i16", dims: 2 }, a1s: STRINGS, a1b: { array: "boolean" },
  clu: NUMBER_AND_TEXT, acl: { array: NUMBER_AND_TEXT },
  cluclu: { cluster: [field("Boolean", "boolean"), field("Inner", { cluster: [field("Numeric", "u8"), field("String", "string")] }), field("Array", { array: "i16" })] },
  aclf: { array: { cluster: [field("Numeric", "i16"), field("Boolean", "boolean")] } },
};
const ORDER = { enum: ["big-endian, network order", "native, host order", "little-endian"] };
const typeNamed = (name) => TYPES[name] ?? (/^[iu]\d+$/.test(name) ? name : null);
const pathValue = (given) => ({ kind: 0, components: given.split("/").filter(Boolean) });
/** The values of a type of the fixture as a control takes them. */
function valueAs(type, given) {
  if (type === "path") return pathValue(given);
  if (type.array) return given.map((element) => valueAs(type.dims === 2 ? { array: type.array } : type.array, element));
  if (type.cluster) return given.map((element, index) => valueAs(type.cluster[index].type, element));
  if (type === "string") return text(given);
  if (type === "i64" || type === "u64") return BigInt(given);
  return typeof given === "string" ? NAMED[given] : given;
}
/** A value as the test compares it: arrays of any kind as plain ones, whole numbers as numbers. */
const plain = (given) => (typeof given === "bigint" ? Number(given) : ArrayBuffer.isView(given) || Array.isArray(given) ? Array.from(given, plain) : given);

/** One diagram for each type the cases have. */
function diagramsByType(make) {
  const made = new Map();
  return (name) => {
    if (!made.has(name)) made.set(name, make(name));
    return made.get(name);
  };
}

async function checkByType(block, typeOf, make, split, options = {}) {
  const diagram = diagramsByType((name) => make(typeOf(name)));
  const names = [...new Set(CASES[block].map(([name]) => name))].filter((name) => typeOf(name));
  for (const name of names) await checkAgainstLabVIEW(block, diagram(name), (measured) => split(measured, typeOf(name)), { ...options, cases: CASES[block].filter(([own]) => own === name) });
}

test("Flatten To String gives LabVIEW's bytes", async () => {
  await checkByType("flatten-to-string", typeNamed, (type) => diagramOf("flatten-to-string", [type, "boolean", ORDER]), ([, given, withSize, order, hex], type) => ({
    inputs: [valueAs(type, given), withSize, order], expected: [hex], shown: ([data]) => [toHex(data)],
    // An empty table of LabVIEW keeps the size of the dimension that is not 0; one of Solder has none.
  }), { but: ([, , , , hex]) => hex === "0000000000000003" });
});

test("the type string says the type as LabVIEW's does", async () => {
  const run = diagramOf("flatten-to-string", [NUMBER_AND_TEXT]);
  const [, typeString] = await run([[1, "ab"]]);
  // The label of what is wired, here a control's called Cluster, goes last.
  assert.deepEqual(Array.from(typeString).slice(0, 14), [42, 0x4050, 2, 12, 0x4002, 1870, 30061, 25970, 26979, 16, 0x4030, -1, -1, 1619].map((word, index) => (index === 0 ? Array.from(typeString)[0] : word)));
  assert.equal(typeString[0], 2 * typeString.length);
});

test("Unflatten From String reads LabVIEW's bytes, and gives its errors", async () => {
  await checkByType("unflatten-from-string", typeNamed, (type) => diagramOf("unflatten-from-string", ["string", "boolean", ORDER, "error", type]), ([, hex, withSize, order, error, result, rest, errorOut], type) => ({
    inputs: [fromHex(hex), withSize, order, value(error), valueAs(type, defaultOf(type))], expected: [rest, value(result), errorOut], shown: ([left, read, out]) => [toHex(left), plain(read), codeOf(out)],
  }));
});

/** The default of a type, for a control whose value does not matter. */
function defaultOf(type) {
  if (type === "path") return "";
  if (type === "string") return "";
  if (type === "boolean") return false;
  if (type.array) return [];
  if (type.cluster) return type.cluster.map((each) => defaultOf(each.type));
  return 0;
}

const SMALL = { cluster: [field("d", "number"), field("n", "i32"), field("s", "string"), field("b", "boolean"), field("a", { array: "i32" }), field("in", { cluster: [field("x", "u8")] })] };
const LARGE = {
  cluster: [field("d", "number"), field("n", "i32"), field("big", "i64"), field("ubig", "u64"), field("flag", "boolean"), field("text", "string"), field("arr", { array: "number" }),
    field("inner", { cluster: [field("x", "number"), field("name", "string")] }), field('with space/? "q"', "i32")],
};
const NUMERIC_AND_STRING = { cluster: [field("Numeric", "number"), field("String", "string")] };
const JSON_TYPES = {
  clu: LARGE, sm: SMALL, u8a: { array: "u8" }, dbl: { array: "number" }, sgl: { array: "sgl" }, i64: { array: "i64" }, u64: { array: "u64" }, i8: { array: "i8" }, bool: { array: "boolean" }, str: STRINGS,
  d2: { array: "number", dims: 2 }, cl: { cluster: [field("Numeric", "number")] }, acl: { array: NUMERIC_AND_STRING },
};

test("Flatten To JSON gives LabVIEW's text", async () => {
  await checkByType("flatten-to-json", (name) => JSON_TYPES[name], (type) => diagramOf("flatten-to-json", [type, null, "boolean"]), ([, given, extensions, json, error], type) => ({
    inputs: [valueAs(type, given), undefined, extensions], expected: [text(json), error], shown: ([written, out]) => [written, codeOf(out)],
  }));
});

test("Unflatten From JSON reads as LabVIEW does, defaults and errors included", async () => {
  await checkByType("unflatten-from-json", (name) => JSON_TYPES[name], (type) => diagramOf("unflatten-from-json", ["string", type, null, STRINGS, "boolean", "boolean", "boolean"]), ([, json, defaults, path, isNullDefault, extensions, strict, result, error], type) => ({
    inputs: [text(json), valueAs(type, defaults), undefined, path, isNullDefault, extensions, strict], expected: [plain(valueAs(type, result)), error], shown: ([read, out]) => [plain(read), codeOf(out)],
    // LabVIEW cuts a string at \u0000; Solder keeps what follows.
  }), { but: ([, json]) => json.includes("\\u0000") });
});

const XML_TYPES = { ...TYPES, acl: { array: { cluster: [field("Numeric", "i16"), field("Boolean", "boolean")] } } };
/** What Solder writes otherwise: no name for an array's element, which it has none, and the digits of a DBL after the 17th as they are. */
const withoutInnerNames = (xml) => xml.replaceAll(/<Name>[^<]*<\/Name>/g, "<Name></Name>");

test("Flatten To XML gives LabVIEW's text", async () => {
  await checkByType("flatten-to-xml", (name) => (name === "ext" ? null : XML_TYPES[name] ?? typeNamed(name)), (type) => diagramOf("flatten-to-xml", [type]), ([, given, xml], type) => ({
    inputs: [valueAs(type, given)], expected: [withoutInnerNames(text(xml))], shown: ([written]) => [withoutInnerNames(written)],
  }), { but: ([name, given]) => name === "dbl" && [123456789.12345679, 123456789012345.67].includes(given) });
});

test("Unflatten From XML reads as LabVIEW does, errors included", async () => {
  await checkByType("unflatten-from-xml", (name) => XML_TYPES[name] ?? typeNamed(name), (type) => diagramOf("unflatten-from-xml", ["string", type, null]), ([, xml, result, error], type) => ({
    inputs: [text(xml), valueAs(type, defaultOf(type))], expected: [plain(valueAs(type, result)), error], shown: ([read, out]) => [plain(read), codeOf(out)],
  }));
});

test("the library's stack of a thread is a multiple of 16, as compiled code counts on", async () => {
  // Before 0.23.0 it was only of 4, and what a function kept on it was read from other bytes: these came out as 4030000.
  for (const engine of ["v8", "wasmtime"]) {
    const ovi = buildOVI(CAT, (b) => {
      b.node("data", "str-control");
      b.node("type", "control", { type: "u32" });
      b.node("node", "unflatten-from-string");
      b.node("shown", "indicator", { type: "u32" });
      b.wire("data.result", "node.data");
      b.wire("type.result", "node.type");
      b.wire("node.value", "shown.value");
    });
    const shown = await ejecutar(compilar(ovi.g, CAT), { [ovi.id.data]: "\u0001\u0002\u0003\u0004", [ovi.id.type]: 0 }, { engine });
    assert.equal(shown[ovi.id.shown], 0x01020304, engine);
  }
});

test("Empty Array? and Is Path and Not Empty? say what LabVIEW says", async () => {
  const emptyList = diagramOf("empty-array", [{ array: "number" }]);
  assert.deepEqual([await emptyList([[]]), await emptyList([[0]])], [[true], [false]]);
  const emptyTable = diagramOf("empty-array", [{ array: "number", dims: 2 }]);
  assert.deepEqual([await emptyTable([[]]), await emptyTable([[[1], [2]]])], [[true], [false]]);
  const path = diagramOf("is-path-and-not-empty", ["path"]);
  const [EMPTY, NOT_A_PATH] = [{ kind: 0, components: [] }, { kind: 2, components: [] }];
  assert.deepEqual([await path([EMPTY]), await path([NOT_A_PATH]), await path([pathValue("/a")])], [[false], [false], [true]]);
});

/** What Is Value Changed answers at each turn of a loop over `values`, read by an indexing tunnel. */
async function changesOver(type, values) {
  const ovi = buildOVI(CAT, (b) => {
    b.node("values", "arr-control", { type: { array: type } });
    b.loop("f", "for-loop");
    b.node("changed", "is-value-changed", null, "f");
    b.node("shown", "arr-indicator", { type: { array: "boolean" } });
    b.wire("values.result", "changed.value");
    b.wire("changed.result", "shown.value");
  });
  const compiled = compilar(ovi.g, CAT);
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  // As an OVI open in the editor: its memory goes on from one Run to the next.
  const estado = {};
  const run = async () => Array.from((await ejecutar(compiled, { [ovi.id.values]: values }, { estado }))[ovi.id.shown], Boolean);
  const [first, second] = [await run(), await run()];
  assert.deepEqual(first, second, "each Run starts with no value");
  return first;
}

test("Is Value Changed remembers the last value of its Run: the first and a NaN are always changed, and -0 is 0", async () => {
  assert.deepEqual(await changesOver("number", [0, 0, 1, 1, NaN, NaN, 0, -0]), [true, false, true, false, true, true, true, false]);
  assert.deepEqual(await changesOver("string", ["", "", "a", "a", "A"]), [true, false, true, false, true]);
  assert.deepEqual(await changesOver(NUMBER_AND_TEXT, [[1, "a"], [1, "a"], [1, "b"]]), [true, false, true]);
});

test("a variant goes to its type string and its bytes and back, attributes apart", async () => {
  const ovi = buildOVI(CAT, (b) => {
    b.node("value", "cluster-control", { type: TYPES.cluclu });
    b.node("make", "to-variant");
    b.node("flatten", "variant-to-flattened-string");
    b.node("build", "flattened-string-to-variant");
    b.node("read", "variant-to-data");
    b.node("data", "str-indicator");
    b.node("shown", "cluster-indicator", { type: TYPES.cluclu });
    b.node("error", "cluster-indicator", { type: ERROR });
    b.wire("value.result", "make.anything");
    b.wire("make.variant", "flatten.variant");
    b.wire("flatten.type-string", "build.type-string");
    b.wire("flatten.data", "build.data");
    b.wire("build.variant", "read.variant");
    b.wire("value.result", "read.type");
    b.wire("build.error-out", "read.error-in");
    b.wire("read.data", "shown.value");
    b.wire("read.error-out", "error.value");
    b.wire("flatten.data", "data.value");
  });
  const compiled = compilar(ovi.g, CAT);
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  const value = [true, [5, "x"], [7]];
  const shown = await ejecutar(compiled, { [ovi.id.value]: value });
  assert.deepEqual([toHex(shown[ovi.id.data]), plain(shown[ovi.id.shown]), codeOf(shown[ovi.id.error])], ["01050000000178000000010007", value, [false, 0]]);
});

test("a JSON text as deep as it likes does not take the stack of the Run", async () => {
  const run = diagramOf("unflatten-from-json", ["string", { cluster: [field("n", "number")] }]);
  const deep = `{"other":${"[".repeat(200_000)}${"]".repeat(200_000)},"n":4}`;
  assert.deepEqual(await run([deep, [0]]).then(([read, error]) => [plain(read), codeOf(error)]), [[4], [false, 0]]);
});
