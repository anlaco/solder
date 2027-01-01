// Where the terminals of the functions of Dialog & User Interface ▸ Events (DT-185) are, and their size: [x, y, width, height] of each, in the
// order of the catalog, from the node's corner. Read by scripting in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2027-01-01-dynamic-events.md §1).

import type { PlacedNode, TerminalBox } from "./placed-node.ts";

const ROW_HEIGHT = 8;
const RIGHT_COLUMN = 24;
/** A terminal 8 px wide on either side, by its row from the top. */
const left = (row: number): TerminalBox => [0, row * ROW_HEIGHT, ROW_HEIGHT, ROW_HEIGHT];
const right = (row: number): TerminalBox => [RIGHT_COLUMN, row * ROW_HEIGHT, ROW_HEIGHT, ROW_HEIGHT];
/** A terminal of the second column, half of the node high: on the top edge or on the bottom one. */
const top: TerminalBox = [8, 0, 8, 16];
const bottom: TerminalBox = [8, 16, 8, 16];

/** A refnum and an error in, an error out: each half of the node wide. */
const CLOSING: PlacedNode = { size: [32, 32], in: [[0, 0, 16, 8], [0, 24, 16, 8]], out: [[16, 24, 16, 8]] };

export const EVENT_NODES: Readonly<Record<string, PlacedNode>> = {
  "create-user-event": { size: [32, 32], in: [left(0), left(3)], out: [right(0), right(3)] },
  "generate-user-event": { size: [32, 32], in: [left(0), left(1), top, left(3)], out: [right(0), right(3)] },
  "destroy-user-event": CLOSING,
  "unregister-for-events": CLOSING,
  "flush-event-queue": { size: [32, 32], in: [left(0), left(1), left(2), left(3), top, bottom], out: [right(0), right(1), right(3)] },
};

/** Register For Events: 94 px wide, two rows of 9 px for the refnum and the error, and one of 16 for each event source. */
export const REGISTER_NODE = { width: 94, headRow: 9, headWidth: 13, sourceTop: 18, sourceRow: 16 };

/** The terminals of a Register For Events with `sources` rows. */
export function registerPlaces(sources: number): { in: TerminalBox[]; out: TerminalBox[] } {
  const { width, headRow, headWidth, sourceTop, sourceRow } = REGISTER_NODE;
  const head = (x: number): TerminalBox[] => [0, 1].map((row) => [x, row * headRow, headWidth, headRow]);
  const rows = Array.from({ length: sources }, (_, row): TerminalBox => [0, sourceTop + row * sourceRow, width, sourceRow]);
  return { in: [...head(0), ...rows], out: head(width - headWidth) };
}
