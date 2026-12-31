// Where the terminals of One and Two Button Dialog are, and their size: [x, y, width, height] of each, in the order of the catalog, from
// the node's corner. Read by scripting in LabVIEW 2026 Q3 for Linux (labview-captures/reports/2026-12-30-button-dialogs.md §1).

import type { PlacedNode } from "./placed-node.ts";

export const DIALOG_NODES: Readonly<Record<string, PlacedNode>> = {
  "one-button-dialog": { size: [32, 32], in: [[0, 0, 16, 16], [0, 16, 16, 16]], out: [[16, 0, 16, 32]] },
  "two-button-dialog": { size: [32, 32], in: [[0, 0, 16, 11], [0, 11, 16, 10], [0, 21, 16, 11]], out: [[16, 0, 16, 32]] },
};
