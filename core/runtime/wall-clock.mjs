// The date and the time of the computer for a module on a JavaScript engine (DT-158), as native/solder-engine/src/wall_clock.rs answers them on wasmtime: the clock of the system, which
// somebody may set, the time zone at a moment, and the words of the system's language for a date.

const NANOSECONDS_IN_A_MILLISECOND = 1_000_000n;
const MILLISECONDS_IN_A_SECOND = 1000;
const SECONDS_IN_A_MINUTE = 60;
/** How far a Date goes from 1970, in milliseconds. */
const LAST_DATE = 8.64e15;
/** What a zone's name may take where the module keeps it. */
const MOST_NAME_BYTES = 116;
const HEADER_WORDS = 3;

const encoder = new TextEncoder();

/** What names a zone, made once: it takes longer than all the rest. */
let zoneNames = null;

/** The zone at `seconds` since 1970: a moment that no Date reaches is by UTC. */
export function zoneAt(seconds) {
  const milliseconds = seconds * MILLISECONDS_IN_A_SECOND;
  if (!(Math.abs(milliseconds) <= LAST_DATE)) return { offsetSeconds: 0, isSummer: false, name: "UTC" };
  const date = new Date(milliseconds);
  const offsetOf = (moment) => -moment.getTimezoneOffset() * SECONDS_IN_A_MINUTE;
  const offsetSeconds = offsetOf(date);
  // Summer time is the larger offset of a year that has two.
  const year = date.getFullYear();
  const [january, july] = [offsetOf(new Date(year, 0, 1)), offsetOf(new Date(year, 6, 1))];
  zoneNames ??= new Intl.DateTimeFormat("en", { timeZoneName: "short" });
  const name = zoneNames.formatToParts(date).find(({ type }) => type === "timeZoneName")?.value ?? "UTC";
  return { offsetSeconds, isSummer: january !== july && offsetSeconds === Math.max(january, july), name };
}

/** The words of `language`, the system's unless told: the days from Sunday, short ones, the months, short ones, before and after noon, and DMY or MDY. */
export function dateWords(language) {
  const part = (options, date, type) => new Intl.DateTimeFormat(language, { timeZone: "UTC", ...options }).formatToParts(date).find((found) => found.type === type)?.value;
  // 2023-01-01 was a Sunday.
  const days = Array.from({ length: 7 }, (_, day) => new Date(Date.UTC(2023, 0, 1 + day)));
  const months = Array.from({ length: 12 }, (_, month) => new Date(Date.UTC(2023, month, 15)));
  // With the day beside it, a month has the form that a date uses.
  const monthIn = (month) => (date) => part({ month, day: "numeric" }, date, "month") ?? "";
  const half = (hour, other) => part({ hour: "numeric", hour12: true }, new Date(Date.UTC(2023, 0, 1, hour)), "dayPeriod") ?? other;
  const order = new Intl.DateTimeFormat(language).formatToParts(days[0]).map(({ type }) => type).filter((type) => type === "day" || type === "month");
  return [
    ...days.map((date) => part({ weekday: "long" }, date, "weekday")), ...days.map((date) => part({ weekday: "short" }, date, "weekday")),
    ...months.map(monthIn("long")), ...months.map(monthIn("short")), half(6, "AM"), half(18, "PM"), order[0] === "day" ? "DMY" : "MDY",
  ];
}

let words = null;

/** The imports of `tiempo` that say the date, over the memory of a Run as `access` reaches it (memory-access.mjs). */
export function wallClock(access) {
  const write = (place, bytes) => access.setBytes(place >>> 0, bytes);
  return {
    wall_clock: () => BigInt(Math.round(Date.now())) * NANOSECONDS_IN_A_MILLISECOND,
    time_zone: (seconds, place) => {
      const { offsetSeconds, isSummer, name } = zoneAt(Number(seconds));
      const text = encoder.encode(name).subarray(0, MOST_NAME_BYTES);
      write(place, new Uint8Array(Int32Array.of(offsetSeconds, isSummer ? 1 : 0, text.length).buffer, 0, HEADER_WORDS * Int32Array.BYTES_PER_ELEMENT));
      write(place + HEADER_WORDS * Int32Array.BYTES_PER_ELEMENT, text);
    },
    locale_words: (place, capacity) => {
      words ??= encoder.encode(dateWords().join("\n"));
      if (words.length > capacity) throw new Error("The system's words for a date do not fit.");
      write(place, words);
      return words.length;
    },
  };
}
