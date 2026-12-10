// A value of any type the compiler lays out, flattened into the bytes of a string block and read back (DT-116 §3): how
// a global's value leaves a Run's memory for the engine's store of globals and comes back into another Run's. The
// flattening is compiled into the module, so the host only moves bytes, in any engine and in a browser (DT-115).
//
// The flat form is Solder's own and is never saved: little-endian; a scalar as its WebAssembly type's width (a Boolean
// as an i32); a string as its byte count (I32) and its bytes; an array as the size of each dimension (I32) and its
// elements, a row of fixed-size ones copied as the array holds them; a cluster as its fields in order.

import { dimensionsOf, esArray, esCluster } from "../model/types.mjs";
import { ins } from "./instructions.mjs";
import { arrayElement, dimensionSize, elementCount, isByReference, reserveArrayAt } from "./memory-ops.mjs";
import { callMemory } from "./runtime-functions.mjs";
import { clusterLayout, wasmTypeOf } from "./wasm-types.mjs";

/** A string block's first 4 bytes hold its byte count; its bytes follow. */
const BLOCK_HEADER_BYTES = 4;
const SIZE_BYTES = 4;
const widthOf = (wasmType) => (wasmType === "f64" || wasmType === "i64" ? 8 : 4);
const get = (local) => ins("local.get", local);
const set = (local) => ins("local.set", local);

/** Whether the compiler can flatten a value of type `type` (it lays out every type it compiles but the special ones). */
export const isFlattenable = (type) =>
  isByReference(type) ? !esArray(type) || isFlattenable(type.array) : wasmTypeOf(type) !== null && wasmTypeOf(type) !== undefined;

/**
 * Flattens the value of type `type` that `value` leaves on the stack (a scalar, or the address of a string's or an
 * array's cell or of a cluster) into the string block of the cell at `cell`, which grows as it is written.
 */
export function flattenInto(type, value, cell, temporal) {
  return flattenWith(flatWriter(cell, temporal), type, value, temporal);
}

/**
 * Appends the flat form of the value of type `type` that `value` leaves on the stack to what the string block of the
 * cell at `cell` already holds: how the panel's outbox gathers several values in one block (panel-outbox.mjs).
 */
export function appendFlatInto(type, value, cell, temporal) {
  return flattenWith(flatWriter(cell, temporal, { append: true }), type, value, temporal);
}

function flattenWith(writer, type, value, temporal) {
  const held = temporal(isByReference(type) ? "i32" : wasmTypeOf(type));
  const code = [...value, set(held), ...writer.start];
  if (isByReference(type)) code.push(...flattenAt(type, held, writer, temporal));
  else code.push(...writer.reserve([ins("i32.const", widthOf(wasmTypeOf(type)))]), get(writer.at), get(held), ins(`${wasmTypeOf(type)}.store`), ...writer.advance([ins("i32.const", widthOf(wasmTypeOf(type)))]));
  return [...code, ...writer.finish];
}

/**
 * Writes into the block of `cell`: `start` empties it, or with `append` goes to its end, `reserve(bytes)` makes room for
 * `bytes` more and leaves where they go in the local `at`, `advance(bytes)` moves past them, `finish` writes the byte
 * count.
 */
function flatWriter(cell, temporal, { append = false } = {}) {
  const [written, block, at] = [temporal("i32"), temporal("i32"), temporal("i32")];
  const reserve = (bytes) => [
    ins("i32.const", cell), get(written), ...bytes, ins("i32.add"), ins("i32.const", BLOCK_HEADER_BYTES), ins("i32.add"), callMemory("redimensionar"), set(block),
    get(block), ins("i32.const", BLOCK_HEADER_BYTES), ins("i32.add"), get(written), ins("i32.add"), set(at),
  ];
  const advance = (bytes) => [get(written), ...bytes, ins("i32.add"), set(written)];
  return {
    at, reserve, advance,
    start: append ? [ins("i32.const", cell), callMemory("longitud"), set(written)] : [ins("i32.const", 0), set(written)],
    finish: [...reserve([ins("i32.const", 0)]), get(block), get(written), ins("i32.store")],
  };
}

/** Flattens the string, array or cluster at the address in the local `place`. */
function flattenAt(type, place, writer, temporal) {
  if (type === "string") return flattenString(place, writer, temporal);
  if (esArray(type)) return flattenArray(type, place, writer, temporal);
  return clusterLayout(type).campos.flatMap((field) => flattenField(field, place, writer, temporal));
}

function flattenString(place, writer, temporal) {
  const count = temporal("i32");
  return [
    get(place), callMemory("longitud"), set(count),
    ...writer.reserve([ins("i32.const", SIZE_BYTES), get(count), ins("i32.add")]),
    get(writer.at), get(count), ins("i32.store"),
    get(writer.at), ins("i32.const", SIZE_BYTES), ins("i32.add"), get(place), callMemory("datos"), get(count), ins("memory.copy"),
    ...writer.advance([ins("i32.const", SIZE_BYTES), get(count), ins("i32.add")]),
  ];
}

function flattenArray(type, place, writer, temporal) {
  const element = arrayElement(type.array);
  const dimensions = dimensionsOf(type);
  const [count, data] = [temporal("i32"), temporal("i32")];
  const code = [...writer.reserve([ins("i32.const", dimensions * SIZE_BYTES)])];
  for (let dimension = 0; dimension < dimensions; dimension++) {
    code.push(get(writer.at), ...dimensionSize(place, dimension, temporal), ins("i32.store", dimension * SIZE_BYTES));
  }
  code.push(...writer.advance([ins("i32.const", dimensions * SIZE_BYTES)]));
  code.push(...elementCount(type, place, temporal), set(count), get(place), callMemory("datos8"), set(data));
  const rowBytes = [get(count), ins("i32.const", element.tam), ins("i32.mul")];
  if (!element.ref) {
    return [...code, ...writer.reserve(rowBytes), get(writer.at), get(data), ...rowBytes, ins("memory.copy"), ...writer.advance(rowBytes)];
  }
  const elementPlace = temporal("i32");
  return [...code, ...eachElement(count, data, element.tam, elementPlace, temporal, flattenAt(type.array, elementPlace, writer, temporal))];
}

function flattenField(field, place, writer, temporal) {
  if (isByReference(field.tipo)) {
    const fieldPlace = temporal("i32");
    return [get(place), ins("i32.const", field.off), ins("i32.add"), set(fieldPlace), ...flattenAt(field.tipo, fieldPlace, writer, temporal)];
  }
  const wasmType = wasmTypeOf(field.tipo);
  const width = [ins("i32.const", widthOf(wasmType))];
  return [...writer.reserve(width), get(writer.at), get(place), ins(`${wasmType}.load`, field.off), ins(`${wasmType}.store`), ...writer.advance(width)];
}

/** Runs `body` once for each of `count` elements `size` bytes apart from `data`, the element's address in `elementPlace`. */
function eachElement(count, data, size, elementPlace, temporal, body) {
  const index = temporal("i32");
  return [
    ins("i32.const", 0), set(index), ins("block"), ins("loop"), get(index), get(count), ins("i32.ge_s"), ins("br_if", 1),
    get(data), get(index), ins("i32.const", size), ins("i32.mul"), ins("i32.add"), set(elementPlace),
    ...body,
    get(index), ins("i32.const", 1), ins("i32.add"), set(index), ins("br", 0), ins("end"), ins("end"),
  ];
}

/**
 * Reads the flat value of type `type` held by the string block of the cell at `cell`: a scalar is left on the stack;
 * a string, array or cluster is written into `target` (a cell, or a cluster's place) and its address is left.
 */
export function unflattenFrom(type, cell, target, temporal) {
  const at = temporal("i32");
  const start = [ins("i32.const", cell), ins("i32.load"), ins("i32.const", BLOCK_HEADER_BYTES), ins("i32.add"), set(at)];
  if (!isByReference(type)) return [...start, get(at), ins(`${wasmTypeOf(type)}.load`)];
  const targetPlace = temporal("i32");
  return [...start, ins("i32.const", target), set(targetPlace), ...unflattenAt(type, targetPlace, at, temporal), ins("i32.const", target)];
}

/** Reads into the place in the local `place` the string, array or cluster that starts at the address in the local `at`, moving `at` past it. */
export function unflattenAt(type, place, at, temporal) {
  if (type === "string") return unflattenString(place, at, temporal);
  if (esArray(type)) return unflattenArray(type, place, at, temporal);
  return clusterLayout(type).campos.flatMap((field) => unflattenField(field, place, at, temporal));
}

const moveOn = (at, bytes) => [get(at), ...bytes, ins("i32.add"), set(at)];

function unflattenString(place, at, temporal) {
  const [count, block] = [temporal("i32"), temporal("i32")];
  return [
    get(at), ins("i32.load"), set(count), ...moveOn(at, [ins("i32.const", SIZE_BYTES)]),
    get(place), get(count), ins("i32.const", BLOCK_HEADER_BYTES), ins("i32.add"), callMemory("redimensionar"), set(block),
    get(block), get(count), ins("i32.store"),
    get(block), ins("i32.const", BLOCK_HEADER_BYTES), ins("i32.add"), get(at), get(count), ins("memory.copy"),
    ...moveOn(at, [get(count)]),
  ];
}

function unflattenArray(type, place, at, temporal) {
  const element = arrayElement(type.array);
  const sizes = Array.from({ length: dimensionsOf(type) }, () => temporal("i32"));
  const [count, data] = [temporal("i32"), temporal("i32")];
  const code = sizes.flatMap((size, dimension) => [get(at), ins("i32.load", dimension * SIZE_BYTES), set(size)]);
  code.push(...moveOn(at, [ins("i32.const", sizes.length * SIZE_BYTES)]));
  code.push(...reserveArrayAt(type, [get(place)], sizes, temporal), set(data));
  code.push(get(sizes[0]), ...sizes.slice(1).flatMap((size) => [get(size), ins("i32.mul")]), set(count));
  const rowBytes = [get(count), ins("i32.const", element.tam), ins("i32.mul")];
  if (!element.ref) return [...code, get(data), get(at), ...rowBytes, ins("memory.copy"), ...moveOn(at, rowBytes)];
  const elementPlace = temporal("i32");
  return [...code, ...eachElement(count, data, element.tam, elementPlace, temporal, unflattenAt(type.array, elementPlace, at, temporal))];
}

function unflattenField(field, place, at, temporal) {
  if (isByReference(field.tipo)) {
    const fieldPlace = temporal("i32");
    return [get(place), ins("i32.const", field.off), ins("i32.add"), set(fieldPlace), ...unflattenAt(field.tipo, fieldPlace, at, temporal)];
  }
  const wasmType = wasmTypeOf(field.tipo);
  return [get(place), get(at), ins(`${wasmType}.load`), ins(`${wasmType}.store`, field.off), ...moveOn(at, [ins("i32.const", widthOf(wasmType))])];
}

/**
 * Reads a list of flat values held by the string block of the cell at `cell` into the 1D array of type `arrayType` at
 * the cell `target`, and leaves `target`: the list is the count (I32) and each element's flat form as a value of its own
 * (a queue's elements, DT-130). It differs from an array's flat form only for elements narrower than their WebAssembly
 * type (a Boolean, an I8 or I16), which an array holds narrow.
 */
export function unflattenListFrom(arrayType, cell, target, temporal) {
  const element = arrayElement(arrayType.array);
  const [at, place, count, data, elementPlace] = [temporal("i32"), temporal("i32"), temporal("i32"), temporal("i32"), temporal("i32")];
  const readElement = element.ref
    ? unflattenAt(arrayType.array, elementPlace, at, temporal)
    : [get(elementPlace), get(at), ins(`${wasmTypeOf(arrayType.array)}.load`), ins(element.guarda), ...moveOn(at, [ins("i32.const", widthOf(wasmTypeOf(arrayType.array)))])];
  return [
    ins("i32.const", cell), ins("i32.load"), ins("i32.const", BLOCK_HEADER_BYTES), ins("i32.add"), set(at),
    get(at), ins("i32.load"), set(count), ...moveOn(at, [ins("i32.const", SIZE_BYTES)]),
    ins("i32.const", target), set(place),
    ...reserveArrayAt(arrayType, [get(place)], [count], temporal), set(data),
    ...eachElement(count, data, element.tam, elementPlace, temporal, readElement),
    ins("i32.const", target),
  ];
}

/** The flat form of the default value of `type`: zeros, an empty string, an empty array, a cluster of defaults. */
export function defaultFlatBytes(type) {
  if (type === "string") return new Uint8Array(SIZE_BYTES);
  if (esArray(type)) return new Uint8Array(dimensionsOf(type) * SIZE_BYTES);
  if (esCluster(type)) {
    const fields = clusterLayout(type).campos.map((field) => (isByReference(field.tipo) ? defaultFlatBytes(field.tipo) : new Uint8Array(widthOf(wasmTypeOf(field.tipo)))));
    const bytes = new Uint8Array(fields.reduce((total, field) => total + field.length, 0));
    fields.reduce((offset, field) => (bytes.set(field, offset), offset + field.length), 0);
    return bytes;
  }
  return new Uint8Array(widthOf(wasmTypeOf(type)));
}
