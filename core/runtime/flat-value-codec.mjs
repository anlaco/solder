// The flat form of a value (core/compiler/flat-values.ts) read and written in JavaScript, for a client that shows a
// global's items: the open front panel of a global reads and writes the engine's store of globals with it (DT-116 §6).
// The compiled flattening stays the reference; a property test (test/core/flat-value-codec.test.mjs) runs random types
// through both and fails when they differ. Values are as a panel holds them: a number or a Boolean, a string's text,
// an array as nested JavaScript arrays, a cluster as a list, or a record by name for Solder's own clusters.
//
// Little-endian; a scalar as its WebAssembly type's width; a string or a variant as its byte count (I32) and its bytes; an array as
// the size of each dimension (I32) and its elements, a scalar element packed as the array holds it; a cluster as its
// fields in order.

import { VARIANT, dimensionsOf, esArray, isCollection, itemOfCollection, flattenArrayValue, inMemory, nestArrayValue } from "../model/types.ts";
import { elementValueIn, isNamedCluster } from "../model/cluster-values.ts";
import { bytesToText, textToBytes } from "../model/string-bytes.ts";
import { arrayElement, clusterLayout, isByReference, wasmTypeOf } from "../compiler/value-layout.ts";
import { fromWasm, toWasm } from "./wasm-values.mjs";

const SIZE_BYTES = 4;
const LITTLE_ENDIAN = true;

/** The DataView getter and setter of a scalar alone or in a cluster, by its WebAssembly type. */
const WASM_SCALAR = {
  i32: { width: 4, get: "getInt32", set: "setInt32" },
  i64: { width: 8, get: "getBigInt64", set: "setBigInt64" },
  f32: { width: 4, get: "getFloat32", set: "setFloat32" },
  f64: { width: 8, get: "getFloat64", set: "setFloat64" },
};

/** The DataView getter of a packed array element by the instruction that loads it (memory-ops.mjs `arrayElement`). */
const ELEMENT_GETTERS = {
  "i32.load8_s": "getInt8", "i32.load8_u": "getUint8", "i32.load16_s": "getInt16", "i32.load16_u": "getUint16",
  "i32.load": "getInt32", "i64.load": "getBigInt64", "f32.load": "getFloat32", "f64.load": "getFloat64",
};
/** The DataView setter of a packed array element by the instruction that stores it. */
const ELEMENT_SETTERS = { "i32.store8": "setInt8", "i32.store16": "setInt16", "i32.store": "setInt32", "i64.store": "setBigInt64", "f32.store": "setFloat32", "f64.store": "setFloat64" };

/** The value of type `type` whose flat form is `bytes` (a Uint8Array). */
export function decodeFlatValue(type, bytes) {
  return new FlatReader(bytes).value(type);
}

/**
 * A reader of the flat values that follow one another in `bytes`, as the panel's outbox holds them
 * (core/compiler/panel-outbox.ts): `value(type)` reads the next one, and with `stringsAsBytes` gives each string as its
 * bytes (a path's block is laid out as a string, DT-067); `done()` tells whether all were read. A class, not closures:
 * the outbox makes one at every pass over the panel.
 */
export class FlatReader {
  constructor(bytes) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    this.bytes = bytes;
    this.at = 0;
    this.stringsAsBytes = false;
  }
  value(type, stringsAsBytes = false) {
    this.stringsAsBytes = stringsAsBytes;
    return readValue(type, this);
  }
  done() {
    return this.at >= this.bytes.length;
  }
}

/** The flat form of `value`, of type `type`, as a Uint8Array. */
export function encodeFlatValue(type, value) {
  const writer = { chunks: [], length: 0 };
  writeValue(type, value, writer);
  const bytes = new Uint8Array(writer.length);
  let offset = 0;
  for (const chunk of writer.chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  return bytes;
}

// ——— Reading ———

function readValue(type, reader) {
  if (!isByReference(type)) return readScalar(type, wasmTypeOf(type), reader);
  if (type === "string") return readString(reader);
  // A variant is its bytes, which whoever shows it takes apart (variant-value.mjs).
  if (type === VARIANT) return readBytes(reader);
  // A set is the list of its elements and a map that of its pairs, each a cluster of key and value, in order (DT-179).
  if (isCollection(type)) return Array.from({ length: readValue("i32", reader) }, () => readValue(inMemory(itemOfCollection(type)), reader));
  if (esArray(type)) return readArray(type, reader);
  return readCluster(type, reader);
}

function readScalar(type, wasmType, reader) {
  const { width, get } = WASM_SCALAR[wasmType];
  const value = reader.view[get](reader.at, LITTLE_ENDIAN);
  reader.at += width;
  return fromWasm(value, type);
}

/** A byte count and that many bytes. */
function readBytes(reader) {
  const count = reader.view.getInt32(reader.at, LITTLE_ENDIAN);
  const start = reader.at + SIZE_BYTES;
  reader.at = start + count;
  return reader.bytes.slice(start, start + count);
}

function readString(reader) {
  const stringBytes = readBytes(reader);
  return reader.stringsAsBytes ? stringBytes : bytesToText(stringBytes);
}

function readArray(type, reader) {
  const sizes = Array.from({ length: dimensionsOf(type) }, () => {
    const size = reader.view.getInt32(reader.at, LITTLE_ENDIAN);
    reader.at += SIZE_BYTES;
    return size;
  });
  const count = sizes.reduce((product, size) => product * size, 1);
  const element = arrayElement(type.array);
  const elements = Array.from({ length: count }, () => (element.ref ? readValue(type.array, reader) : readPackedElement(type.array, element, reader)));
  return nestArrayValue(elements, sizes);
}

function readPackedElement(type, element, reader) {
  const value = reader.view[ELEMENT_GETTERS[element.carga]](reader.at, LITTLE_ENDIAN);
  reader.at += element.tam;
  return fromWasm(value, type);
}

function readCluster(type, reader) {
  const fields = clusterLayout(type).campos;
  const values = fields.map((field) => readValue(field.tipo, reader));
  return isNamedCluster(type) ? Object.fromEntries(fields.map((field, index) => [field.nombre, values[index]])) : values;
}

// ——— Writing ———

function writeValue(type, value, writer) {
  if (!isByReference(type)) return writeScalar(type, value, writer);
  if (type === "string" || type === VARIANT) return writeString(value, writer);
  if (isCollection(type)) return writeCollection(type, value ?? [], writer);
  if (esArray(type)) return writeArray(type, value, writer);
  clusterLayout(type).campos.forEach((field, index) => writeValue(field.tipo, elementValueIn(value, index, field.nombre), writer));
}

/** Appends `width` new bytes and calls `fill(view)` to write them. */
function append(writer, width, fill) {
  const chunk = new Uint8Array(width);
  fill(new DataView(chunk.buffer));
  writer.chunks.push(chunk);
  writer.length += width;
}

function writeScalar(type, value, writer) {
  const { width, set } = WASM_SCALAR[wasmTypeOf(type)];
  append(writer, width, (view) => view[set](0, toWasm(value, type), LITTLE_ENDIAN));
}

/** A string's text, or its bytes as they are (a path's block is laid out as a string, DT-067). */
function writeString(text, writer) {
  const bytes = text instanceof Uint8Array ? text : textToBytes(text ?? "");
  append(writer, SIZE_BYTES, (view) => view.setInt32(0, bytes.length, LITTLE_ENDIAN));
  writer.chunks.push(bytes);
  writer.length += bytes.length;
}

/** Its keys as they come, which have to be in order: the module takes no other (collection.rs). */
function writeCollection(type, items, writer) {
  writeValue("i32", items.length, writer);
  for (const item of items) writeValue(inMemory(itemOfCollection(type)), item, writer);
}

function writeArray(type, value, writer) {
  const { sizes, elements } = flattenArrayValue(value, dimensionsOf(type), undefined);
  append(writer, sizes.length * SIZE_BYTES, (view) => sizes.forEach((size, dimension) => view.setInt32(dimension * SIZE_BYTES, size, LITTLE_ENDIAN)));
  const element = arrayElement(type.array);
  for (const item of elements) {
    if (!("guarda" in element)) writeValue(type.array, item, writer);
    else append(writer, element.tam, (view) => view[ELEMENT_SETTERS[element.guarda]](0, toWasm(item, type.array), LITTLE_ENDIAN));
  }
}
