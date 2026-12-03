// The JavaScript codec of flat values (core/runtime/flat-value-codec.mjs, DT-116 §6) against the compiled flattening
// (core/compiler/flat-values.mjs), over random types and values: a Run writes a control's value into a global and the
// store records the module's bytes, which the codec must encode byte for byte and decode back; and the codec's bytes,
// given to a Run that reads the global, must show the same value. The seeds are fixed, so a failure names its seed;
// SOLDER_PROPERTY_DIAGRAMS asks for a longer hunt.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { decodeFlatValue, encodeFlatValue } from "../../core/runtime/flat-value-codec.mjs";
import { GLOBAL_KIND } from "../../core/model/global-variable.mjs";
import { NUMERICOS, esArray, esCluster, dimensionsOf } from "../../core/model/types.mjs";
import { CAT, buildOVI, callerCatalog } from "../helpers.mjs";
import { randomSource } from "./random-diagrams.mjs";

const TYPES_TO_TRY = Number(process.env.SOLDER_PROPERTY_DIAGRAMS ?? 40);
const FIRST_SEED = 7100;
const REPRESENTATIONS = Object.keys(NUMERICOS);
/** How deep a random type nests clusters and arrays: deep enough to put an array of clusters inside a cluster. */
const MAX_DEPTH = 3;

/** A random type a global's item can have: every scalar, strings, 1D and 2D arrays and nested clusters. */
function randomType(random, depth = 0) {
  const kinds = depth >= MAX_DEPTH ? ["number", "boolean", "string"] : ["number", "number", "boolean", "string", "array", "cluster"];
  const kind = random.pick(kinds);
  if (kind === "number") return { numeric: random.pick(REPRESENTATIONS) };
  if (kind === "boolean" || kind === "string") return kind;
  if (kind === "array") {
    const element = randomType(random, depth + 1);
    const elementType = esArray(element) ? element.array : element;
    return random.chance(0.3) ? { array: elementType, dims: 2 } : { array: elementType };
  }
  const fieldCount = 1 + random.below(4);
  return { cluster: Array.from({ length: fieldCount }, (_, index) => ({ name: `f${index}`, type: randomType(random, depth + 1) })) };
}

/** Solder's type for the generator's numeric marker. */
const solderType = (type) => (type?.numeric ? numericType(type.numeric) : esArray(type) ? { ...type, array: solderType(type.array) } : esCluster(type) ? { cluster: type.cluster.map((field) => ({ ...field, type: solderType(field.type) })) } : type);
const numericType = (representation) => (representation === "number" ? "number" : representation);

/** A random value of `type` that the type holds exactly: integers in range, SGLs that a float32 keeps. */
function randomValue(random, type) {
  if (type === "boolean") return random.chance(0.5);
  if (type === "string") return Array.from({ length: random.below(6) }, () => random.pick(["a", "ñ", "€", " ", "\n", "z"])).join("");
  if (esArray(type)) return randomArray(random, type);
  if (esCluster(type)) return type.cluster.map((field) => randomValue(random, field.type));
  return randomNumber(random, type);
}

function randomArray(random, type) {
  const sizes = Array.from({ length: dimensionsOf(type) }, () => random.below(4));
  const build = (depth) => Array.from({ length: sizes[depth] }, () => (depth + 1 < sizes.length ? build(depth + 1) : randomValue(random, type.array)));
  // An array with an empty dimension has no elements, and the runtime reads it back as no rows.
  return sizes.includes(0) ? [] : build(0);
}

function randomNumber(random, representation) {
  const { bits, entero, signo } = NUMERICOS[representation];
  if (!entero) {
    const value = (random.below(2_000_001) - 1_000_000) / 64;
    return bits === 32 ? Math.fround(value) : value;
  }
  if (bits === 64) return randomWideInteger(random, signo);
  const span = 2 ** bits;
  const offset = signo ? span / 2 : 0;
  return random.below(span) - offset;
}

/** A 64-bit integer over its whole range, as a BigInt (DT-122): four random 16-bit pieces. */
function randomWideInteger(random, signed) {
  const PIECE_BITS = 16n;
  const unsigned = Array.from({ length: 4 }, () => BigInt(random.below(2 ** 16))).reduce((value, piece) => (value << PIECE_BITS) | piece, 0n);
  return signed ? BigInt.asIntN(64, unsigned) : unsigned;
}

/** A global whose only item `c` is a cluster control of `type` (a scalar is wrapped so every type has one control). */
function globalWith(type) {
  const global = buildOVI(CAT, (b) => b.node("c", "cluster-control", { type }));
  const labelled = { ...global, g: { ...global.g, nodos: global.g.nodos.map((node) => (node.id === global.id.c ? { ...node, label: { text: "c" } } : node)) } };
  return { ...labelled, g: { ...labelled.g, vi: { kind: GLOBAL_KIND } } };
}

/** A store of globals that keeps the bytes it is given, as the engine's does, and lets the test read and set them. */
function recordingStore() {
  const values = [];
  const slots = new Map();
  return {
    values,
    globalSlot: (_globalKey, signature) => slots.get(signature) ?? (slots.set(signature, slots.size), slots.size - 1),
    globalRead: (slot) => values[slot] ?? null,
    globalWrite: (slot, bytes) => (values[slot] = bytes.slice()),
    globalInit: (slot, bytes) => (values[slot] === undefined ? !!(values[slot] = bytes.slice()) : false),
  };
}

/**
 * Runs on V8, whose Runs reach the store through the options; on wasmtime the reads and writes go to the engine's own
 * store. The bytes are the compiled module's on either engine.
 */
async function runOVI(vi, cat, valuesIn, globals) {
  const compiled = compilar(vi.g, cat);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  return ejecutar(compiled, valuesIn, { globals, engine: "v8" });
}

/** The bytes the module makes of `value` when a Run writes it into the global's item. */
async function compiledBytes(cat, type, value) {
  const globals = recordingStore();
  const vi = buildOVI(cat, (b) => {
    b.node("in", "cluster-control", { type });
    b.node("w", "global-variable", { global: "codec/G.ovi", item: "c", write: true });
    b.wire("in.result", "w.value");
  });
  await runOVI(vi, cat, { [vi.id.in]: value }, globals);
  return globals.values[0];
}

/** What a Run that reads the global's item shows, when the store holds `bytes`. */
async function valueReadFrom(cat, type, bytes) {
  const globals = recordingStore();
  globals.values[0] = bytes;
  const vi = buildOVI(cat, (b) => {
    b.node("r", "global-variable", { global: "codec/G.ovi", item: "c", write: false });
    b.node("out", "cluster-indicator", { type });
    b.wire("r.value", "out.value");
  });
  return (await runOVI(vi, cat, {}, globals))[vi.id.out];
}

test("the codec writes and reads a random value's flat form exactly as the compiled module does", async () => {
  for (let index = 0; index < TYPES_TO_TRY; index++) {
    const seed = FIRST_SEED + index;
    const random = randomSource(seed);
    const fields = Array.from({ length: 1 + random.below(3) }, (_, field) => ({ name: `item${field}`, type: solderType(randomType(random)) }));
    const type = { cluster: fields };
    const value = randomValue(random, type);
    const context = `seed ${seed}: ${JSON.stringify(type)} = ${JSON.stringify(value)}`;
    const cat = callerCatalog({ "codec/G.ovi": globalWith(type) });

    const fromModule = await compiledBytes(cat, type, value);
    assert.deepEqual([...encodeFlatValue(type, value)], [...fromModule], `encoded differently, ${context}`);
    assert.deepEqual(decodeFlatValue(type, fromModule), value, `decoded differently, ${context}`);
    assert.deepEqual(await valueReadFrom(cat, type, encodeFlatValue(type, value)), value, `a Run read the codec's bytes differently, ${context}`);
  }
});

test("a top-level scalar, string and array have the flat form a cluster's field has", () => {
  assert.deepEqual([...encodeFlatValue("u8", 200)], [200, 0, 0, 0], "a U8 alone is as wide as its i32");
  assert.deepEqual([...encodeFlatValue({ array: "u8" }, [1, 255])], [2, 0, 0, 0, 1, 255], "a U8 in an array is packed");
  assert.deepEqual([...encodeFlatValue("string", "ñ")], [2, 0, 0, 0, 0xc3, 0xb1]);
  assert.equal(decodeFlatValue("number", encodeFlatValue("number", 2.5)), 2.5);
  assert.equal(decodeFlatValue("boolean", encodeFlatValue("boolean", true)), true);
});
