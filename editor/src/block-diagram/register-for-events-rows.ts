// What the rows of Register For Events say (DT-185): "Event" with nothing wired, "User Event", or the event asked of a control
// (measured in LabVIEW 2026 Q3, labview-captures/reports/2027-01-01-dynamic-events-look.md §2).

import { registeredEventOf, sourcePort, sourcesOfRow } from "../../../core/model/dynamic-events.ts";
import { eventNamed } from "../../../core/model/event-structure.ts";
import { rowCount } from "../../../core/model/growing-rows.ts";
import type { Catalog, ResolvedTypes } from "../../../core/model/catalog-shapes.ts";
import type { DiagramNode } from "../../../core/model/graph-shapes.ts";
import type { RegisterRow } from "../common/event-glyphs.ts";

const UNWIRED_TEXT = "Event";

export function rowsOf(node: DiagramNode, cat: Catalog, types: ResolvedTypes | undefined): RegisterRow[] {
  return Array.from({ length: rowCount(cat, node) }, (_, row) => {
    const wired = types?.entradas.get(`${node.id}.${sourcePort(row)}`);
    const source = wired === undefined ? undefined : sourcesOfRow(row, wired, "", registeredEventOf(node, row))?.[0];
    return { text: source ? eventNamed(source.event)?.label ?? source.event : UNWIRED_TEXT, wired: source !== undefined };
  });
}
