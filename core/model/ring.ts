// Rings (DT-091): the Text Ring and Menu Ring controls and indicators and the Ring Constant. A ring is a plain numeric
// of its representation, U16 by default; its items are pairs of a text and a value that belong to the object, not to
// the type, so a ring wire is an ordinary numeric wire (measured in LabVIEW 2026 Q3,
// labview-captures/reports/2026-11-15-rings.md, "Representation" and "Wiring").

import { convertirValor, esEntero, limites } from "./types.ts";
import type { NumericType } from "./types.ts";
import type { NodeConfig, Value } from "./graph-shapes.ts";

/** A new ring's representation (measured: Text Ring, Menu Ring and Ring Constant are all U16). */
export const RING_REPRESENTATION: NumericType = "u16";

/**
 * The representations a ring takes, as LabVIEW's lowercase abbreviations (`POR_ABREVIATURA` names their types; EXT has
 * none yet) (measured: Representation ▸ greys FXP and the complex types).
 */
export const RING_REPRESENTATIONS: string[] = ["ext", "dbl", "sgl", "i64", "i32", "i16", "i8", "u64", "u32", "u16", "u8"];

/** One item of a ring: its text and its value, a number as the file keeps it. */
export interface RingItem {
  text: string;
  value: number;
}

/** A new ring has one empty item whose value is 0 (measured). */
export const newRingItems = (): RingItem[] => [{ text: "", value: 0 }];

/** The two looks of a panel ring (Controls ▸ Modern ▸ Ring & Enum, items 1 and 2). */
export const RING_STYLES = { TEXT: "text-ring", MENU: "menu-ring" };

/** Items with the values 0, 1, 2… by position, which is what "Sequential values" keeps (ticked by default, measured). */
export const sequentialItems = (texts: string[]): RingItem[] => texts.map((text, index) => ({ text, value: index }));

/** Are the values 0, 1, 2… by position? The dialog opens with "Sequential values" ticked only then (measured). */
export const isSequential = (items: RingItem[]): boolean => items.every((item, index) => item.value === index);

/** Is some value given to two items? LabVIEW greys OK while it is (measured). */
export function hasDuplicateValues(items: RingItem[]): boolean {
  const values = items.map((item) => item.value);
  return new Set(values).size !== values.length;
}

/**
 * Does the ring item `item` hold `value`? An item's value is a number, as the file keeps it; a ring of I64 or U64 holds
 * its value as a BigInt (DT-122), which is the same value when its number is.
 */
export const holdsValue = (item: RingItem, value: number | bigint): boolean => item.value === (typeof value === "bigint" ? Number(value) : value);

/**
 * What a ring shows for `value`: the text of the item that has it, or `<value>` when none has (measured: `<9>`, both with
 * Allow Undefined Values off and on; nothing coerces the value).
 */
export function ringText(items: RingItem[], value: number | bigint): string {
  const item = items.find((candidate) => holdsValue(candidate, value));
  return item ? item.text : `<${value}>`;
}

/**
 * A value typed into the Values column, brought into the representation's range (measured: on U16, -1 gives 0 and 70000
 * gives 65535). An item's value is a number, as the file keeps it, also on a ring of I64 or U64.
 */
export const typedRingValue = (typed: Value, representation: NumericType): number => Number(convertirValor(typed, representation));

/**
 * Item values after the ring's representation changes: an integer wraps modulo 2^n into the new range (measured: I32
 * [10106, 10083, 10078, -1] to I8 gave [122, 99, 94, -1], and -1 to U8 gave 255); a float to an integer rounds to the
 * nearest (measured on a value, 3.5 read back 4: LabVIEW rounds half to even, as `convertirValor`).
 */
export function itemsInRepresentation(items: RingItem[], representation: NumericType): RingItem[] {
  return items.map((item) => ({ ...item, value: valueInRepresentation(item.value, representation) }));
}

function valueInRepresentation(value: number, representation: NumericType): number {
  // A float keeps a number; only a 64-bit integer gives a BigInt, and it is an integer.
  if (!esEntero(representation)) return convertirValor(value, representation) as number;
  // An integer's limits are BigInts (`limites`).
  const { min, max } = limites(representation) as { min: bigint; max: bigint };
  const span = max - min + 1n;
  const whole = BigInt(convertirValor(value, "i64"));
  return Number((((whole - min) % span) + span) % span + min);
}

/**
 * The ring's items as stored: `[{ text, value }]`. A file of format version 4 or older saved a ring constant's items as
 * texts whose values were their positions (DT-091 §3); those still read here, so a node built before the migration ran
 * (a test, the clipboard) shows the same.
 */
export function ringItems(config: NodeConfig | undefined): RingItem[] {
  const items = config?.items;
  if (!Array.isArray(items) || items.length === 0) return newRingItems();
  return items.map((item, index) => (typeof item === "string" ? { text: item, value: index } : (item as RingItem)));
}
