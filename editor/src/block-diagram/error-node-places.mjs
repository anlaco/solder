// Where the terminals of the error functions that came with DT-159 are, and their size, as string-node-places.mjs has those of String. Read
// by scripting in LabVIEW 2026 Q3 for Linux on 2026-12-25 (labview-captures/reports/2026-12-25-errors-and-run.md).

export const ERROR_NODES = {
  "general-error-handler": {
    size: [32, 32],
    in: [[13, 0, 6, 16], [7, 0, 6, 16], [0, 0, 7, 7], [0, 7, 7, 6], [0, 13, 7, 6], [0, 19, 7, 6], [0, 25, 7, 7], [7, 16, 6, 16], [13, 16, 6, 16], [19, 16, 6, 16]],
    out: [[25, 0, 7, 7], [25, 7, 7, 6], [25, 13, 7, 6], [25, 19, 7, 6], [25, 25, 7, 7]],
  },
  "find-first-error": { size: [32, 32], in: [[0, 0, 11, 16], [0, 16, 11, 16], [11, 16, 10, 16]], out: [[21, 0, 11, 16], [21, 16, 11, 16]] },
};
