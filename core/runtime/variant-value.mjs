// A variant as a panel holds it (DT-147 §4): `{ type, value, attributes }`, its data's type, the data as a panel shows it and
// its attributes, `[{ name, variant }]` in the order of their names; one that holds nothing has no `type`, and one whose data had
// a label, its control's, has a `label`. In memory it is a
// block of bytes (native/solder-library/src/variant_block.rs), which these functions read and write, so a value is taken
// apart by its type in the diagram: a path or a variant inside an array or a cluster too.

import { isNamedCluster, elementValueIn } from "../model/cluster-values.ts";
import { EMPTY_VARIANT } from "../model/control-values.ts";
import { EMPTY_PATH, decodePath, encodePath } from "../model/paths.ts";
import { bytesToText } from "../model/string-bytes.ts";
import { isDaqTask } from "../model/daq-name.ts";
import { PATH, VARIANT, VISA_RESOURCE, dimensionsOf, esArray, esCluster, inMemory, isCollection, itemOfCollection } from "../model/types.ts";
import { variantLabelOf, variantTypeBytes, variantTypeOf } from "../model/variant-type.ts";
import { FlatReader, encodeFlatValue } from "./flat-value-codec.mjs";

const COUNT_BYTES = 4;
const LITTLE_ENDIAN = true;

/** The value a panel shows for `held`, a value of the diagram's type `type` read with its strings as bytes. */
export function shownValue(type, held) {
  if (type === "string") return bytesToText(held);
  if (type === PATH) return decodePath(held);
  if (type === VARIANT) return decodeVariant(held);
  if (isCollection(type)) return held.map((item) => shownValue(itemOfCollection(type), item));
  if (esArray(type)) return eachElement(held, dimensionsOf(type), (element) => shownValue(type.array, element));
  if (!esCluster(type) || isNamedCluster(type)) return shownNamed(type, held);
  return type.cluster.map((field, index) => shownValue(field.type, elementValueIn(held, index, field.name)));
}

/** An error cluster goes by name; any other type's value (a number, a refnum) is shown as it is held. */
function shownNamed(type, held) {
  if (!esCluster(type)) return held;
  return Object.fromEntries(type.cluster.map((field, index) => [field.name, shownValue(field.type, elementValueIn(held, index, field.name))]));
}

/**
 * A VISA resource name as it lives in memory, from the text a panel shows (DT-066): with no session yet; the
 * first VISA function that uses it opens one from the name, as LabVIEW does.
 */
export const resourceNameValue = (text) => ({ "resource name": text ?? "", session: 0 });

/** A DAQ task from the name a control shows, with no record yet (DT-087 §7): the empty task when the name is empty. */
export const emptyTaskNamed = (text) => ({ name: text ?? "", number: 0, record: 0 });

/** What memory holds for `shown`, a panel's value of the diagram's type `type`: the inverse of shownValue. */
export function heldValue(type, shown) {
  if (type === PATH) return encodePath(shown ?? EMPTY_PATH);
  if (type === VARIANT) return encodeVariant(shown);
  // One that comes out of a variant is its record already.
  if (type === VISA_RESOURCE && typeof shown === "string") return resourceNameValue(shown);
  if (isDaqTask(type) && typeof shown === "string") return emptyTaskNamed(shown);
  if (isCollection(type)) return (shown ?? []).map((item) => heldValue(itemOfCollection(type), item));
  if (esArray(type)) return eachElement(shown ?? [], dimensionsOf(type), (element) => heldValue(type.array, element));
  if (esCluster(type)) return type.cluster.map((field, index) => heldValue(field.type, elementValueIn(shown, index, field.name)));
  return shown;
}

/** An array's value, nested lists `dimensions` deep, with `change` applied to each element: a cluster's value is a list too. */
const eachElement = (value, dimensions, change) => value.map((item) => (dimensions > 1 ? eachElement(item, dimensions - 1, change) : change(item)));

/** The variant of the block `bytes`; bytes that are not one's read as a variant that holds nothing. */
export function decodeVariant(bytes) {
  if (!bytes?.length) return EMPTY_VARIANT;
  const reader = new FlatReader(bytes);
  const [typeBytes, data] = [reader.value("string", true), reader.value("string", true)];
  const attributes = Array.from({ length: reader.value("i32") }, () => ({ name: reader.value("string"), variant: decodeVariant(reader.value("string", true)) }));
  if (!typeBytes.length) return { attributes };
  const type = variantTypeOf(typeBytes);
  const label = variantLabelOf(typeBytes);
  return { type, ...(label && { label }), value: shownValue(type, new FlatReader(data).value(inMemory(type), true)), attributes };
}

/** The block of `variant`. */
export function encodeVariant(variant) {
  const { type, label, value, attributes = [] } = variant ?? EMPTY_VARIANT;
  if (type === undefined && !attributes.length) return new Uint8Array();
  const typeBytes = type === undefined ? new Uint8Array() : variantTypeBytes(type, label);
  const data = type === undefined ? new Uint8Array() : encodeFlatValue(inMemory(type), heldValue(type, value));
  const count = new Uint8Array(COUNT_BYTES);
  new DataView(count.buffer).setInt32(0, attributes.length, LITTLE_ENDIAN);
  const parts = [encodeFlatValue("string", typeBytes), encodeFlatValue("string", data), count];
  for (const { name, variant: attribute } of attributes) parts.push(encodeFlatValue("string", name), encodeFlatValue("string", encodeVariant(attribute)));
  return joined(parts);
}

function joined(parts) {
  const bytes = new Uint8Array(parts.reduce((length, part) => length + part.length, 0));
  parts.reduce((at, part) => (bytes.set(part, at), at + part.length), 0);
  return bytes;
}
