// The functions that take a time stamp besides those made for it (DT-097 §3), as LabVIEW 2026 Q3 has them (labview-captures/reports/2026-11-16-time-stamp.md §2-4). It never becomes a number by itself: what
// is not here breaks its wire.

import { DBL, TIME_STAMP, esNumerico } from "./types.ts";
import type { DataType } from "./types.ts";
import type { TerminalTypes } from "./lifted-types.ts";

type Types = (DataType | undefined)[];

const isStampOrNothing = (type: DataType | undefined): boolean => type === undefined || type === TIME_STAMP;
const isNumberOrNothing = (type: DataType | undefined): boolean => type === undefined || esNumerico(type);

/** A function whose inputs are all time stamps and whose outputs are `outs`. */
const allStamps = (...outs: DataType[]) => (types: Types): TerminalTypes | null => (types.every(isStampOrNothing) ? { ins: types.map(() => TIME_STAMP), outs } : null);

/** Time stamp + number and number + time stamp; the other input, unwired, waits for a number. */
function add([first, second]: Types): TerminalTypes | null {
  if (first === TIME_STAMP && isNumberOrNothing(second)) return { ins: [TIME_STAMP, second ?? DBL], outs: [TIME_STAMP] };
  return second === TIME_STAMP && isNumberOrNothing(first) ? { ins: [first ?? DBL, TIME_STAMP], outs: [TIME_STAMP] } : null;
}

/** Time stamp − time stamp is a number of seconds; time stamp − number, a time stamp; a number less a time stamp, nothing. */
function subtract([first, second]: Types): TerminalTypes | null {
  if (first !== undefined && first !== TIME_STAMP) return null;
  if (second === TIME_STAMP) return { ins: [TIME_STAMP, TIME_STAMP], outs: [DBL] };
  return isNumberOrNothing(second) ? { ins: [TIME_STAMP, second ?? DBL], outs: [TIME_STAMP] } : null;
}

const comparison = allStamps("boolean");

const FUNCTIONS: Record<string, (types: Types) => TerminalTypes | null> = {
  "add": add,
  "sub": subtract,
  "increment": allStamps(TIME_STAMP),
  "round-to-nearest": allStamps(TIME_STAMP),
  "equal": comparison,
  "not-equal": comparison,
  "greater": comparison,
  "less": comparison,
  "greater-or-equal": comparison,
  "less-or-equal": comparison,
  "equal-to-0": comparison,
  "max-and-min": allStamps(TIME_STAMP, TIME_STAMP),
  "in-range-and-coerce": allStamps(TIME_STAMP, "boolean"),
  "to-double-precision-float": allStamps(DBL),
  "to-quad-integer": allStamps("i64"),
};

/** The types of the function `block` with a time stamp among `types`: null when it does not take them so, undefined when there is none or `block` is not one of these functions. */
export const timeStampTypes = (block: string, types: Types): TerminalTypes | null | undefined => (types.includes(TIME_STAMP) && block in FUNCTIONS ? FUNCTIONS[block](types) : undefined);
