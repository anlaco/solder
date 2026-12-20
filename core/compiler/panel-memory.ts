// The panel in the shared memory, as LabVIEW's transfer buffer (DT-063 §10): every control and
// indicator of the top-level OVI has a record in the data space. The diagram reads and writes the
// records and never waits for the editor; the module applies to the controls what the viewers wrote (its inbox) and
// gathers what changed for them (its outbox), DT-126 §6, DT-127.
//
// A record: [0] a reader-writer lock (linear-memory.ts; only a string, array or cluster takes it), [16] how many times
// the diagram wrote it, [20] how many times a Latch was released (controls), [24] Disabled (0, 1 or 2, DT-127's
// amendment of 2026-12-09), [32] the value: a scalar in 8 bytes, a string or an array as a handle, a cluster in place.
// A chart keeps a ring of its last writes instead of one value, as long as its history.

import { READ_WRITE_LOCK_BYTES } from "./linear-memory.ts";
import { esArray } from "../model/types.ts";
import type { DataType } from "../model/types.ts";

export const PANEL_RECORD = {
  lock: 0,
  version: READ_WRITE_LOCK_BYTES, // an indicator's writes, or a chart's
  released: READ_WRITE_LOCK_BYTES + 4, // a Latch control's releases
  disabled: READ_WRITE_LOCK_BYTES + 8, // the object's Disabled, which refuses a viewer's write to a control
  value: READ_WRITE_LOCK_BYTES + 16, // 8-aligned, for a scalar of 8 bytes
};

/** The chart history buffer: Chart History Length... shows 1024 by default (labview-captures/graphs/50-chart-history-length-dialog.png). */
export const DEFAULT_CHART_HISTORY = 1024;

const SCALAR_BYTES = 8;
const HANDLE_BYTES = 4;

/** The bytes one value of `type` takes in a record, rounded up to 8: `clusterBytes` is a cluster's size. */
export function slotBytes(type: DataType | undefined, clusterBytes: number | undefined): number {
  const bytes = clusterBytes ?? (type === "string" || esArray(type) ? HANDLE_BYTES : SCALAR_BYTES);
  return (bytes + 7) & ~7;
}

/** The bytes of a record whose values (one, or a chart's `historyLength`) take `slot` bytes each. */
export const recordBytes = (slot: number, historyLength = 1): number => PANEL_RECORD.value + slot * historyLength;
