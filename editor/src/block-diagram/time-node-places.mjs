// Where the terminals of the functions of Programming ▸ Timing that came with DT-158 are, and their size, as string-node-places.mjs has those of String. Read by scripting in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2026-12-25-time-and-compare.md §2).

export const TIME_NODES = {
  "get-date-time-in-seconds": { size: [32, 32], in: [], out: [[0, 0, 32, 32]] },
  "get-date-time-string": { size: [32, 32], in: [[0, 0, 16, 11], [0, 11, 16, 10], [0, 21, 16, 11]], out: [[16, 0, 16, 16], [16, 16, 16, 16]] },
  "format-date-time-string": { size: [32, 32], in: [[0, 0, 16, 11], [0, 11, 16, 10], [0, 21, 16, 11]], out: [[16, 0, 16, 32]] },
  "date-time-to-seconds": { size: [32, 32], in: [[0, 0, 16, 16], [0, 16, 16, 16]], out: [[16, 0, 16, 32]] },
  "seconds-to-date-time": { size: [32, 32], in: [[0, 0, 16, 16], [0, 16, 16, 16]], out: [[16, 0, 16, 32]] },
  "to-time-stamp": { size: [26, 11], in: [[0, 0, 13, 11]], out: [[13, 0, 13, 11]] },
  "high-resolution-relative-seconds": { size: [32, 32], in: [], out: [[0, 0, 32, 32]] },
  "high-resolution-polling-wait": { size: [32, 32], in: [[0, 0, 8, 8], [0, 24, 8, 8]], out: [[24, 24, 8, 8]] },
};
