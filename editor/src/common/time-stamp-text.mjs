// The text of a time stamp on the panel and in a constant: its time with milliseconds and its date under it, by the clock and the order of the system (LabVIEW's %<%.3X\n%x>T, measured in
// labview-captures/reports/2026-12-25-time-and-compare.md §2), and what a text typed there says.

import { dateWords, zoneAt } from "../../../core/runtime/wall-clock.mjs";

/** From 1904-01-01 to 1970-01-01. */
const SECONDS_TO_1970 = 2_082_844_800n;
const UNITS_IN_A_SECOND = 2n ** 64n;
const MILLISECONDS = 1000n;
/** The dates LabVIEW writes: of any other it shows the letters. */
const [FIRST, LAST] = [-9_593_251_200n, 255_485_030_399n];
const DAY_FIRST = "DMY";

let isDayFirst = null;
/** Whether the system's short date has the day first. */
const dayGoesFirst = () => (isDayFirst ??= dateWords().at(-1) === DAY_FIRST);

const two = (number) => String(number).padStart(2, "0");
const partOf = (value, name) => BigInt(value?.[name] ?? 0);

/** The clock's date at `seconds` since 1904: a Date whose UTC fields are those of the zone. */
function clockAt(seconds) {
  const since1970 = Number(seconds - SECONDS_TO_1970);
  return new Date((since1970 + zoneAt(since1970).offsetSeconds) * 1000);
}

/** The two lines of `value`, a time stamp `{ seconds, fraction }`. 0 and what has no date show the letters of one (measured). */
export function timeStampText(value, separator = ".", dayFirst = dayGoesFirst()) {
  const [seconds, fraction] = [partOf(value, "seconds"), partOf(value, "fraction")];
  const order = (day, month, year) => (dayFirst ? [day, month, year] : [month, day, year]).join("/");
  if ((seconds === 0n && fraction === 0n) || seconds < FIRST || seconds > LAST) return `00:00:00${separator}000\n${order("DD", "MM", "YY")}`;
  const clock = clockAt(seconds);
  const milliseconds = String((fraction * MILLISECONDS) / UNITS_IN_A_SECOND).padStart(3, "0");
  const time = [clock.getUTCHours(), clock.getUTCMinutes(), clock.getUTCSeconds()].map(two).join(":");
  return `${time}${separator}${milliseconds}\n${order(two(clock.getUTCDate()), two(clock.getUTCMonth() + 1), two(clock.getUTCFullYear() % 100))}`;
}

/** The time stamp at that moment of the zone's clock; the day may be past its month's end, and goes on into the next. */
export function timeStampAt({ year, month, day, hour, minute, second, fraction }) {
  const clock = new Date(0);
  clock.setUTCFullYear(year, month - 1, day);
  clock.setUTCHours(hour, minute, second);
  const shown = clock.getTime() / 1000;
  if (!Number.isFinite(shown)) return null;
  // The offset depends on the moment, which depends on the offset: the second guess is right but for the hour that a change of the clock skips.
  const seconds = shown - zoneAt(shown - zoneAt(shown).offsetSeconds).offsetSeconds;
  return { seconds: BigInt(seconds) + SECONDS_TO_1970, fraction };
}

const TIME = /(\d{1,2}):(\d{1,2})(?::(\d{1,2})(?:[.,](\d{1,9}))?)?/;
const DATE = /(\d{1,4})[/.-](\d{1,2})[/.-](\d{1,4})/;
/** A year of two digits is one of 1970 to 2069 (unverified in LabVIEW; one of four is itself, where LabVIEW took 2026 for 2020). */
const wholeYear = (text) => (text.length > 2 ? Number(text) : Number(text) + (Number(text) < 70 ? 2000 : 1900));

/** The parts of a date typed in the system's order, or with the year first. */
function dateFrom(text, dayFirst) {
  const [, first, second, third] = DATE.exec(text) ?? [];
  if (first === undefined) return null;
  if (first.length > 2) return { year: Number(first), month: Number(second), day: Number(third) };
  const [day, month] = dayFirst ? [first, second] : [second, first];
  return { year: wholeYear(third), month: Number(month), day: Number(day) };
}

/** The parts of the clock at `value`; of 0, which shows no date, those of today at midnight. */
export function partsOf(value) {
  const [seconds, fraction] = [partOf(value, "seconds"), partOf(value, "fraction")];
  const isNothing = seconds === 0n && fraction === 0n;
  const clock = clockAt(isNothing ? BigInt(Math.floor(Date.now() / 1000)) + SECONDS_TO_1970 : seconds);
  const time = isNothing ? { hour: 0, minute: 0, second: 0, fraction: 0n } : { hour: clock.getUTCHours(), minute: clock.getUTCMinutes(), second: clock.getUTCSeconds(), fraction };
  return { year: clock.getUTCFullYear(), month: clock.getUTCMonth() + 1, day: clock.getUTCDate(), ...time };
}

/** The time stamp that `text` says: a time, a date or both, in any order; what it does not say stays as in `value`. Null when it says neither, or what no clock shows. */
export function timeStampFromText(text, value, dayFirst = dayGoesFirst()) {
  const [time, date] = [TIME.exec(text), dateFrom(text, dayFirst)];
  if (!time && !date) return null;
  const [, hour, minute, second = "0", decimals = ""] = time ?? [];
  const typedTime = time && { hour: Number(hour), minute: Number(minute), second: Number(second), fraction: decimals && (BigInt(decimals) * UNITS_IN_A_SECOND + 10n ** BigInt(decimals.length) - 1n) / 10n ** BigInt(decimals.length) };
  const parts = { ...partsOf(value), ...(typedTime && { ...typedTime, fraction: typedTime.fraction || 0n }), ...date };
  const fits = parts.hour < 24 && parts.minute < 60 && parts.second < 60 && parts.month >= 1 && parts.month <= 12 && parts.day >= 1 && parts.day <= 31;
  return fits ? timeStampAt(parts) : null;
}

/** Now, by the computer's clock. */
export function timeStampNow() {
  const milliseconds = BigInt(Date.now());
  return { seconds: milliseconds / MILLISECONDS + SECONDS_TO_1970, fraction: ((milliseconds % MILLISECONDS) * UNITS_IN_A_SECOND) / MILLISECONDS };
}
