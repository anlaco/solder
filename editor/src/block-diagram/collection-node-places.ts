// Where the terminals of the functions of Collection (DT-179) are, and their size: [x, y, width, height] of each, in the order of the catalog,
// from the node's corner. Read by scripting in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-31-collections.md). Build Map and
// Build Set, which grow by rows, are in measured-nodes.mjs.

import type { PlacedNode, TerminalBox } from "./placed-node.ts";

const NODE_WIDTH = 32;
const ROW_HEIGHT = 8;
/** A terminal 8 px wide on either side, by its row from the top. */
const left = (row: number): TerminalBox => [0, row * ROW_HEIGHT, ROW_HEIGHT, ROW_HEIGHT];
const right = (row: number): TerminalBox => [NODE_WIDTH - ROW_HEIGHT, row * ROW_HEIGHT, ROW_HEIGHT, ROW_HEIGHT];

const MAX_AND_MIN: PlacedNode = { size: [32, 32], in: [left(0)], out: [right(0), right(2)] };
const SET_CHANGE: PlacedNode = { size: [32, 32], in: [left(0), left(1)], out: [right(0), right(1)] };
/** One input and one output, half of the node each. */
const ONE_TO_ONE: PlacedNode = { size: [32, 17], in: [[0, 0, 16, 17]], out: [[16, 0, 16, 17]] };

export const COLLECTION_NODES: Readonly<Record<string, PlacedNode>> = {
  "insert-into-map": { size: [32, 32], in: [left(0), left(1), left(2)], out: [right(0), right(1), right(2)] },
  "remove-from-map": { size: [32, 32], in: [left(0), left(1)], out: [right(0), right(1), right(2)] },
  "look-in-map": { size: [32, 32], in: [left(0), left(1), left(2)], out: [right(1), right(2)] },
  "read-map-max-and-min-keys": MAX_AND_MIN,
  "insert-into-set": SET_CHANGE,
  "remove-from-set": SET_CHANGE,
  "element-of-set": { size: [32, 19], in: [left(0), left(1)], out: [right(0)] },
  "read-set-max-and-min": MAX_AND_MIN,
  "collection-size": ONE_TO_ONE,
  "empty-collection": ONE_TO_ONE,
};
