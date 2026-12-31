// How a variant says the type of what it holds (DT-147 §2): the type as bytes, written by the compiler for a type it knows
// and read at run time by the runtime library (native/solder-library/src/variant_type.rs), which converts the data, and
// by whoever shows a variant. The bytes keep the type as the diagram has it: a path is a path and an enum keeps its items.
//
// A type is a tag byte and what the tag needs: an enum its items, an array its dimensions and its element, a cluster the
// name and the type of each element, a set the type of its elements, a map those of its keys and its values, any other type (a refnum, a VISA resource name) its JSON and how it is laid out in
// memory. Before it all goes the label of the data, when it has one: a tag, the label and the type. Counts and lengths are
// little-endian U32s; a text is its length and its UTF-8.

import { NUMERICOS, PATH, VARIANT, dimensionsOf, esArray, esCluster, esEnum, inMemory, isMap, isSet } from "./types.ts";
import type { ClusterField, DataType, ElementType, NumericType } from "./types.ts";

/** The numeric types' tags are their places in NUMERICOS, from 1. */
const NUMERIC_TYPES = Object.keys(NUMERICOS) as NumericType[];
const FIRST_NUMERIC_TAG = 1;
const TAG = { boolean: 0x10, string: 0x11, path: 0x12, variant: 0x13, enum: 0x20, array: 0x21, cluster: 0x22, set: 0x23, map: 0x24, other: 0x2f, labelled: 0x30 };
const SIMPLE_TAGS = new Map<DataType, number>([["boolean", TAG.boolean], ["string", TAG.string], [PATH, TAG.path], [VARIANT, TAG.variant], ...NUMERIC_TYPES.map((type, index): [DataType, number] => [type, FIRST_NUMERIC_TAG + index])]);
const SIMPLE_TYPES = new Map([...SIMPLE_TAGS].map(([type, tag]) => [tag, type]));

const COUNT_BYTES = 4;

/** The bytes that say `type`, of data with the label `label` (a control's, measured), none for "". */
export function variantTypeBytes(type: DataType, label = ""): Uint8Array {
  const bytes: number[] = [];
  if (label !== "") {
    bytes.push(TAG.labelled);
    writeText(label, bytes);
  }
  writeType(type, bytes);
  return Uint8Array.from(bytes);
}

function writeType(type: DataType, bytes: number[]): void {
  const simple = SIMPLE_TAGS.get(type);
  if (simple !== undefined) return void bytes.push(simple);
  if (esEnum(type)) {
    bytes.push(TAG.enum);
    writeCount(type.enum.length, bytes);
    for (const item of type.enum) writeText(item, bytes);
  } else if (esArray(type)) {
    bytes.push(TAG.array);
    writeCount(dimensionsOf(type), bytes);
    writeType(type.array, bytes);
  } else if (esCluster(type)) {
    bytes.push(TAG.cluster);
    writeCount(type.cluster.length, bytes);
    for (const field of type.cluster) {
      writeText(field.name ?? "", bytes);
      writeType(field.type, bytes);
    }
  } else if (isSet(type)) {
    bytes.push(TAG.set);
    writeType(type.set, bytes);
  } else if (isMap(type)) {
    bytes.push(TAG.map);
    writeType(type.map.key, bytes);
    writeType(type.map.value, bytes);
  } else {
    bytes.push(TAG.other);
    writeText(JSON.stringify(type), bytes);
    writeType(inMemory(type), bytes);
  }
}

function writeCount(count: number, bytes: number[]): void {
  for (let byte = 0; byte < COUNT_BYTES; byte++) bytes.push((count >>> (8 * byte)) & 0xff);
}

function writeText(text: string, bytes: number[]): void {
  const encoded = new TextEncoder().encode(text);
  writeCount(encoded.length, bytes);
  for (const byte of encoded) bytes.push(byte);
}

/** The type that `bytes`, written by variantTypeBytes, say; throws for bytes that say none. */
export function variantTypeOf(bytes: Uint8Array): DataType {
  const reader = { bytes, at: 0 };
  readLabel(reader);
  return readType(reader);
}

/** The label of the data whose type `bytes` say; "" for none. */
export const variantLabelOf = (bytes: Uint8Array): string => readLabel({ bytes, at: 0 });

function readLabel(reader: TypeReader): string {
  if (reader.bytes[reader.at] !== TAG.labelled) return "";
  reader.at++;
  return readText(reader);
}

interface TypeReader {
  bytes: Uint8Array;
  at: number;
}

function readType(reader: TypeReader): DataType {
  const tag = reader.bytes[reader.at++];
  const simple = SIMPLE_TYPES.get(tag);
  if (simple !== undefined) return simple;
  if (tag === TAG.enum) return { enum: readMany(reader, readText) };
  if (tag === TAG.array) return readArrayType(reader);
  if (tag === TAG.cluster) return { cluster: readMany(reader, (from): ClusterField => ({ name: readText(from), type: readType(from) })) };
  if (tag === TAG.set) return { set: readType(reader) };
  if (tag === TAG.map) return { map: { key: readType(reader), value: readType(reader) } };
  if (tag !== TAG.other) throw new Error(`No type of a variant has the tag ${tag}.`);
  const type = JSON.parse(readText(reader)) as DataType;
  readType(reader);
  return type;
}

function readArrayType(reader: TypeReader): DataType {
  const dims = readCount(reader);
  const array = readType(reader) as ElementType;
  return dims === 1 ? { array } : { array, dims };
}

/** A count and that many things, each read by `readOne`. */
function readMany<Thing>(reader: TypeReader, readOne: (reader: TypeReader) => Thing): Thing[] {
  return Array.from({ length: readCount(reader) }, () => readOne(reader));
}

function readCount(reader: TypeReader): number {
  const { bytes, at } = reader;
  if (at + COUNT_BYTES > bytes.length) throw new Error("The type of a variant is cut short.");
  reader.at += COUNT_BYTES;
  return new DataView(bytes.buffer, bytes.byteOffset + at, COUNT_BYTES).getUint32(0, true);
}

function readText(reader: TypeReader): string {
  const length = readCount(reader);
  const text = new TextDecoder().decode(reader.bytes.subarray(reader.at, reader.at + length));
  reader.at += length;
  return text;
}
