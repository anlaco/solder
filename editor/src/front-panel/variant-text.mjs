// The text a Variant control or indicator shows (DT-147): its data, then its attributes, and its type above them with Show
// Type on. The layout of the data is LabVIEW 2026 Q3's, measured (labview-captures/reports/2026-12-24-variant-look-panel.md
// Q3-Q4); how a type is described is worded anew.
//
// Not measured, and shown as the nearest thing that was: an enum (its item), a path (its text), a refnum (its number), an
// array of several dimensions, an index of three digits or more, and the attributes of a variant that is inside another.
//
// A pure module: a value in, lines out. `variant` is as a panel holds it (core/runtime/variant-value.mjs).

import { elementValueIn } from "../../../core/model/cluster-values.ts";
import { pathToText } from "../../../core/model/paths.ts";
import { NUMERICOS, PATH, VARIANT, dimensionsOf, esArray, esCluster, esEntero, esEnum, esNumerico, nombre } from "../../../core/model/types.ts";

/** How far in the lines are, in px (measured). */
const ATTRIBUTE_INDENT = 9;
const INNER_TYPE_INDENT = 12;

const FRACTION_DIGITS = 3;
const INDEX_WIDTH = 2;

/**
 * How many elements and attributes are written before the rest is left out as "…": a variant is drawn again each time its
 * value changes, and an array of a million elements would stop the window. LabVIEW's own limit, if it has one, is not measured.
 */
const MAX_ITEMS = 1000;
const LEFT_OUT = "…";

const quoted = (name) => `'${name ?? ""}'`;
const isEmpty = (variant) => variant?.type === undefined && !variant?.attributes?.length;

/** The lines of `variant`: `[{ text, indent }]`. `rules` are the host's path rules and `separator` the decimal one. */
export function variantLines(variant, { showType = false, showData = true, separator = ".", rules } = {}) {
  const writer = { separator, rules, itemsLeft: MAX_ITEMS };
  const type = showType ? typeLines(variant?.type, variant?.label) : [];
  const data = showData ? dataLines(variant, writer) : [];
  return type.length && data.length ? [...type, line(""), ...data] : [...type, ...data];
}

const line = (text, indent = 0) => ({ text, indent });

/** The data and the attributes of a variant, a blank line between them when it has both. */
function dataLines(variant, writer) {
  if (!variant || isEmpty(variant)) return [];
  const data = variant.type === undefined ? [] : dataText(variant.type, variant.value, writer).split("\n").map((text) => line(text));
  const attributes = attributeLines(variant.attributes ?? [], writer);
  return data.length && attributes.length ? [...data, line(""), ...attributes] : [...data, ...attributes];
}

function attributeLines(attributes, writer) {
  if (!attributes.length) return [];
  const items = writtenItems(attributes, writer, ({ name, variant }) => `${quoted(name)} -> ${dataText(variant.type, variant.value, writer)}`);
  return [line(`${attributes.length} Attribute(s):`), ...items.flatMap((item) => item.split("\n")).map((text) => line(text, ATTRIBUTE_INDENT))];
}

/** Each of `items` written by `write`, up to what `writer` has left. */
function writtenItems(items, writer, write) {
  const written = [];
  for (const [index, item] of items.entries()) {
    if (writer.itemsLeft <= 0) return [...written, LEFT_OUT];
    writer.itemsLeft--;
    written.push(write(item, index));
  }
  return written;
}

/** `value`, data of type `type`, as text; its lines are separated by line feeds. */
function dataText(type, value, writer) {
  if (type === undefined) return "";
  if (type === "boolean") return value ? "TRUE" : "FALSE";
  if (type === VARIANT) return `<Variant\n: ${isEmpty(value) ? "Empty" : dataLines(value, writer).map(({ text }) => text).join("\n")}>`;
  if (type === PATH) return pathToText(value, writer.rules);
  if (esArray(type)) return arrayText(type, value, writer);
  if (esCluster(type)) return writtenItems(type.cluster, writer, (field, index) => `${quoted(field.name)} -> ${dataText(field.type, elementValueIn(value, index, field.name), writer)}`).join("\n");
  if (esEnum(type)) return type.enum[Number(value)] ?? String(value);
  if (esNumerico(type)) return esEntero(type) ? String(value) : floatText(value, writer.separator);
  return typeof value === "string" ? `"${value}"` : String(value);
}

/** A float with three decimals and an exponent that is never padded: 2.500E+0. */
function floatText(value, separator) {
  if (Number.isNaN(value)) return "NaN";
  if (!Number.isFinite(value)) return value > 0 ? "Inf" : "-Inf";
  return value.toExponential(FRACTION_DIGITS).replace("e", "E").replace(".", separator);
}

/** An array: its size, and each element after its index. */
function arrayText(type, value, writer) {
  const dimensions = dimensionsOf(type);
  const sizes = sizesOf(value ?? [], dimensions);
  const elements = [];
  const visit = (list, indices) => {
    for (const [index, item] of list.entries()) {
      if (writer.itemsLeft < 0) return;
      const place = [...indices, index];
      if (place.length < dimensions) visit(item, place);
      else elements.push(...elementText(place, type.array, item, writer));
    }
  };
  visit(value ?? [], []);
  return [`[${sizes.join(", ")}]`, ...elements].join("\n");
}

/** One element's line, or the mark that the rest is left out, once. */
function elementText(place, type, item, writer) {
  if (writer.itemsLeft-- <= 0) return [LEFT_OUT];
  return [`[${place.map((index) => String(index).padStart(INDEX_WIDTH)).join(",")}] -> ${dataText(type, item, writer)}`];
}

function sizesOf(value, dimensions) {
  const sizes = [];
  for (let list = value; sizes.length < dimensions; list = list?.[0]) sizes.push(list?.length ?? 0);
  return sizes;
}

/** The type of data labelled `label`: its name and what it is, and below, further in, what it is made of. */
function typeLines(type, label, indent = 0) {
  const inner = (innerType, innerLabel) => typeLines(innerType, innerLabel, indent + INNER_TYPE_INDENT);
  const parts = esArray(type) ? inner(type.array) : esCluster(type) ? type.cluster.flatMap((field) => inner(field.type, field.name)) : [];
  return [line(`${quoted(label)}: ${typeText(type)}`, indent), ...parts];
}

function typeText(type) {
  if (type === undefined) return "void";
  if (type === VARIANT) return "Variant";
  if (esArray(type)) return `${dimensionsOf(type)}D array of`;
  if (esCluster(type)) return `cluster of ${type.cluster.length} element${type.cluster.length === 1 ? "" : "s"}`;
  if (esEnum(type)) return `enum {${type.enum.map((item) => `"${item}"`).join(", ")}}`;
  return esNumerico(type) ? numericText(NUMERICOS[type]) : nombre(type);
}

/** A representation by its abbreviation and what it is: "I32 (32-bit signed integer)". */
function numericText({ abrev, bits, entero, signo }) {
  return `${abrev} (${bits}-bit ${entero ? `${signo ? "signed" : "unsigned"} integer` : "floating point"})`;
}
