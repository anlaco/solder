// The wire of a queue or a notifier (DT-170) and of a user event (DT-185): the wire of what it carries between two lines of the refnum's.
// Measured in LabVIEW 2026 Q3 on a DBL and a string (labview-captures/reports/2026-12-27-synchronization-look.md §5), and on an I32 and a
// cluster (2027-01-01-dynamic-events-look.md §3); any other type is drawn as a DBL's, in its colour.

import { aspecto, esCluster } from "../../../core/model/types.ts";
import type { DataType } from "../../../core/model/types.ts";

const EDGE_COLOR = "#00a0a0";
const INSIDE_COLOR = "#c8c8c8";
/** A string's wire takes two rows, dashed, and leaves no room beside them; a number's, one row with a grey one on each side. */
const WIDTH_WITH_STRING = 4;
const WIDTH_WITH_OTHERS = 5;

export const width = (carried: DataType): number => (carried === "string" ? WIDTH_WITH_STRING : WIDTH_WITH_OTHERS);

/** The wire along `route`, whose points are `points` as SVG has them. `dashedRows` draws the two dashed rows of a string's. */
export function strokes(route: [number, number][], points: string, carried: DataType, dashedRows: (route: [number, number][], color: string) => string): string {
  const line = (color: string, lineWidth: number) => `<polyline points="${points}" stroke="${color}" stroke-width="${lineWidth}" shape-rendering="crispEdges"/>`;
  const { color } = aspecto(carried);
  const edges = line(EDGE_COLOR, width(carried));
  if (carried === "string") return edges + line("#ffffff", WIDTH_WITH_STRING - 2) + dashedRows(route, color);
  if (esCluster(carried)) return edges + line(color, WIDTH_WITH_OTHERS - 2) + `<polyline points="${points}" stroke="#ffffff" stroke-width="1" stroke-dasharray="2 2" shape-rendering="crispEdges"/>`;
  return edges + line(INSIDE_COLOR, WIDTH_WITH_OTHERS - 2) + line(color, 1);
}

/** The colour of the dot where a wire of `type` branches: that of what it carries (measured on a DBL). */
export function dotColor(type: DataType): string {
  const { color, carried } = aspecto(type);
  return carried === undefined ? color : aspecto(carried).color;
}
