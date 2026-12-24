// Whether two frames of a Case Structure hold one value, ranges included (spec/04 Rules 17b and 17d, issue #6): the frame that
// ran would depend on their order, so it breaks the OVI. A value repeated in two frames breaks LabVIEW's Case with "Selector
// values are not unique" (measured on strings, reports/2026-10-10-string-case.md Q6), and so do a value inside another frame's
// range and two ranges that share an end; within one frame they do not (reports/2026-12-24-case-wide-selectors.md Q4).

import { isNoError } from "../model/error-case.ts";
import { textToBytes } from "../model/string-bytes.ts";
import type { Frame, FrameRange, FrameValue } from "../model/graph-shapes.ts";
import type { EnumType } from "../model/types.ts";

/** What says how the values of a Case are compared. */
interface Selector {
  /** The selector's enum, whose items are in their order. */
  enumType: EnumType | null;
  caseInsensitive: boolean;
}

/** A place in the selector's order: an integer, an item's index or a string's bytes. */
type Place = number | bigint | string;

/** The values from `low` to `high`, with no end where one is undefined. A string range leaves its high end out (Rule 17d). */
interface Interval {
  low?: Place;
  high?: Place;
  withHigh: boolean;
}

const lowerCaseAscii = (text: string): string => text.replace(/[A-Z]/g, (letter) => letter.toLowerCase());

/** A string whose characters are the bytes of `text`, so that JavaScript orders it as the module does: by bytes. */
const bytesInOrder = (text: string): string => Array.from(textToBytes(text), (byte) => String.fromCharCode(byte)).join("");

/** Where `value` lies for `selector`; null when it is not one of its values, which is another fault, reported apart. */
function placeOf(value: string | number | bigint | boolean, { enumType, caseInsensitive }: Selector): Place | null {
  // Integers as BigInts, so that those a double does not hold are told apart; a fraction, which breaks the Case anyway, as it is.
  if (typeof value !== "string") return typeof value === "number" && !Number.isInteger(value) ? value : BigInt(value);
  if (!enumType) return bytesInOrder(caseInsensitive ? lowerCaseAscii(value) : value);
  const item = enumType.enum.indexOf(value);
  return item < 0 ? null : item;
}

/** The interval of a frame value; null for No Error, which is no code, for a stale item and for a range that holds nothing. */
function intervalOf(value: FrameValue, selector: Selector): Interval | null {
  if (isNoError(value)) return null;
  if (typeof value !== "object") {
    const place = placeOf(value, selector);
    return place === null ? null : { low: place, high: place, withHigh: true };
  }
  const { min, max } = value as FrameRange;
  const low = min === undefined ? undefined : placeOf(min, selector);
  const high = max === undefined ? undefined : placeOf(max, selector);
  if (low === null || high === null) return null;
  const interval = { low, high, withHigh: typeof high !== "string" };
  return startsBeforeEndOf(interval, interval) ? interval : null;
}

/** Whether `one` begins at or before the last value of `other`. */
function startsBeforeEndOf(one: Interval, other: Interval): boolean {
  if (one.low === undefined || other.high === undefined) return true;
  return one.low < other.high || (one.low === other.high && other.withHigh);
}

const meet = (one: Interval, other: Interval): boolean => startsBeforeEndOf(one, other) && startsBeforeEndOf(other, one);

/** A frame value as the selector's label writes it: 5, "a", 0..10, ..3. */
function frameValueText(value: FrameValue): string {
  if (isNoError(value)) return "No Error";
  if (typeof value !== "object") return typeof value === "bigint" ? String(value) : JSON.stringify(value);
  const { min, max } = value as FrameRange;
  return [min, max].map((bound) => (bound === undefined ? "" : frameValueText(bound))).join("..");
}

/** The first two values of different frames that hold one selector value, or null when every value has at most one frame. */
function valuesInTwoFrames(frames: Frame[], selector: Selector): [FrameValue, FrameValue] | null {
  const earlier: { value: FrameValue; interval: Interval }[] = [];
  for (const frame of frames) {
    const own = (frame.valores ?? []).flatMap((value) => {
      const interval = intervalOf(value, selector);
      return interval ? [{ value, interval }] : [];
    });
    for (const { value, interval } of own) {
      const other = earlier.find((candidate) => meet(candidate.interval, interval));
      if (other) return [other.value, value];
    }
    earlier.push(...own);
  }
  return null;
}

/** What to say of each value of the Case that is written twice and, when none is, of the first that two frames hold; nothing when none. */
export function repeatedValues(frames: Frame[], selector: Selector): string[] {
  const written = frames.flatMap((frame) => frame.valores ?? []).map(frameValueText);
  const twice = written.filter((value, index) => written.indexOf(value) !== index);
  if (twice.length) return twice.map((value) => `the value ${value} is in two frames.`);
  const shared = valuesInTwoFrames(frames, selector);
  return shared ? [`a value is in two frames: ${shared.map(frameValueText).join(" and ")}.`] : [];
}
