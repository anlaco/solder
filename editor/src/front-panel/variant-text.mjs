// The text a Variant control or indicator shows (DT-147): its data, then its attributes, and its type above them with Show
// Type on. The layout of the data is LabVIEW 2026 Q3's, measured (labview-captures/reports/2026-12-24-variant-look-panel.md
// Q3-Q4, and 2026-12-24-variant-text-and-settings-bench.md); how a type is described is worded anew.
//
// An array and a cluster are laid out one element to a line only when they are the variant's own data; inside anything else
// they are written close: (1, 2) and {3, "two"}.
//
// Not measured, and shown as the nearest thing that was: a refnum (its number), an index of three digits or more, and an array
// or a cluster in a variant that is inside another.
//
// A pure module: a value in, lines out. `variant` is as a panel holds it (core/runtime/variant-value.mjs).

import { elementValueIn } from "../../../core/model/cluster-values.ts";
import { pathToText } from "../../../core/model/paths.ts";
import { NUMERICOS, PATH, VARIANT, dimensionsOf, esArray, esCluster, esEntero, esEnum, esNumerico, isCollection, nombre } from "../../../core/model/types.ts";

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

/** The lines of `variant`: `[{ text, indent }]`. `rules` are the host's path rules. */
export function variantLines(variant, { showType = false, showData = true, rules } = {}) {
  const writer = { rules, itemsLeft: MAX_ITEMS };
  const type = showType ? typeLines(variant?.type, variant?.label) : [];
  const data = showData ? dataLines(variant, writer) : [];
  return type.length && data.length ? [...type, line(""), ...data] : [...type, ...data];
}

const line = (text, indent = 0) => ({ text, indent });

/** The data and the attributes of a variant, a blank line between them when it has both. */
function dataLines(variant, writer) {
  if (!variant || isEmpty(variant)) return [];
  const data = variant.type === undefined ? [] : ownDataText(variant.type, variant.value, writer).split("\n").map((text) => line(text));
  const attributes = attributeLines(variant.attributes ?? [], writer);
  return data.length && attributes.length ? [...data, line(""), ...attributes] : [...data, ...attributes];
}

function attributeLines(attributes, writer) {
  if (!attributes.length) return [];
  const items = writtenItems(attributes, writer, ({ name, variant }) => `${quoted(name)} -> ${dataText(variant.type, variant.value, writer)}`);
  const linesOf = (item) => item.split("\n").map((text, index) => line(text, index === 0 ? ATTRIBUTE_INDENT : 0));
  return [line(`${attributes.length} Attribute(s):`), ...items.flatMap(linesOf)];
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

/** `value`, a variant's own data of type `type`, as text; its lines are separated by line feeds. */
function ownDataText(type, value, writer) {
  if (esArray(type) && dimensionsOf(type) === 1) {
    const elements = writtenItems(value ?? [], writer, (element, index) => `[${String(index).padStart(INDEX_WIDTH)}] -> ${dataText(type.array, element, writer)}`);
    return [sizeText(type, value), ...elements].join("\n");
  }
  if (!esCluster(type)) return dataText(type, value, writer);
  return clusterFields(type, value, writer).map(({ name, text }) => `${quoted(name)} -> ${text}`).join("\n");
}

/** `value`, data of type `type` inside something else, as text. */
function dataText(type, value, writer) {
  if (type === undefined) return "";
  if (type === "boolean") return value ? "TRUE" : "FALSE";
  if (type === VARIANT) return `<Variant\n: ${heldText(value, writer)}>`;
  if (type === PATH) return `"${pathToText(value, writer.rules)}"`;
  if (esArray(type)) return innerArrayText(type, value, writer);
  // What LabVIEW writes of a map or a set inside a variant is not measured: how many it has.
  if (isCollection(type)) return `{${value?.length ?? 0}}`;
  if (esCluster(type)) return `{${clusterFields(type, value, writer).map(({ text }) => text).join(", ")}}`;
  if (esEnum(type)) return type.enum[Number(value)] ?? String(value);
  if (esNumerico(type)) return esEntero(type) ? String(value) : floatText(value);
  return typeof value === "string" ? `"${value}"` : String(value);
}

/** What a variant inside another holds; its attributes are not told, not even that it has them. */
function heldText(variant, writer) {
  if (isEmpty(variant)) return "Empty";
  return variant.type === undefined ? "<void\n>" : dataText(variant.type, variant.value, writer);
}

/** The elements of a cluster, as many as `writer` has left: `[{ name, text }]`. */
function clusterFields(type, value, writer) {
  const fields = writtenItems(type.cluster, writer, ({ name, type: fieldType }, index) => ({ name, text: dataText(fieldType, elementValueIn(value, index, name), writer) }));
  return fields.map((field) => (field === LEFT_OUT ? { name: "", text: LEFT_OUT } : field));
}

/** An array inside something else: its size and, below, its elements. One of several dimensions says only its size. */
function innerArrayText(type, value, writer) {
  if (dimensionsOf(type) > 1) return sizeText(type, value);
  return `${sizeText(type, value)}\n(${writtenItems(value ?? [], writer, (element) => dataText(type.array, element, writer)).join(", ")})`;
}

/** An array's size: [3], or [2x3]. */
function sizeText(type, value) {
  const sizes = [];
  for (let list = value; sizes.length < dimensionsOf(type); list = list?.[0]) sizes.push(list?.length ?? 0);
  return `[${sizes.join("x")}]`;
}

/**
 * A float with three decimals and an exponent that goes three by three and is never padded: 2.500E+0, 60.500E+0, 425.600E+3.
 * The digits are rounded where they are cut, so 999.9996 is 1.000E+3. The decimal separator is a point also where the system's is a
 * comma and every other number of the panel has one (measured).
 */
function floatText(value) {
  if (Number.isNaN(value)) return "NaN";
  if (!Number.isFinite(value)) return value > 0 ? "Inf" : "-Inf";
  const magnitude = Math.abs(value);
  const group = groupOf(exponentOf(magnitude.toExponential()));
  const rounded = magnitude.toExponential(FRACTION_DIGITS + exponentOf(magnitude.toExponential()) - group);
  const shownGroup = groupOf(exponentOf(rounded));
  const wholeDigits = exponentOf(rounded) - shownGroup + 1;
  const digits = rounded.slice(0, rounded.indexOf("e")).replace(".", "").padEnd(wholeDigits + FRACTION_DIGITS, "0");
  const mantissa = `${digits.slice(0, wholeDigits)}.${digits.slice(wholeDigits, wholeDigits + FRACTION_DIGITS)}`;
  return `${value < 0 ? "-" : ""}${mantissa}E${shownGroup < 0 ? "-" : "+"}${Math.abs(shownGroup)}`;
}

const EXPONENT_STEP = 3;
const exponentOf = (exponential) => Number(exponential.slice(exponential.indexOf("e") + 1));
const groupOf = (exponent) => Math.floor(exponent / EXPONENT_STEP) * EXPONENT_STEP;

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
