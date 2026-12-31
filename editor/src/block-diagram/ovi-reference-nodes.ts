// The nodes of the references to OVIs on the Block Diagram: Static OVI Reference, Open OVI Reference, Close Reference and Call By
// Reference (DT-181), and Start and Wait On Asynchronous Call (DT-182). Sizes and places measured in LabVIEW 2026 Q3 for Linux
// (labview-captures/reports/2026-12-31-ovi-references.md and 2026-12-31-asynchronous-calls.md, part 1 of each); the drawings are ours (common/ovi-reference-glyphs.ts).

import { cellAnchor, cellRect } from "../../../core/model/connector.ts";
import { STATIC_OVI_REFERENCE, callsByConnector, isConnectorPort, isStrictOviReference } from "../../../core/model/ovi-references.ts";
import type { Catalog, Port } from "../../../core/model/catalog-shapes.ts";
import type { Direction, DiagramNode } from "../../../core/model/graph-shapes.ts";
import type { PlacedNode, TerminalBox } from "./placed-node.ts";

interface Box { x: number; y: number; ancho: number; alto: number }

export const isStaticReference = (node: DiagramNode | undefined): boolean => node?.tipo === STATIC_OVI_REFERENCE;
/** Those of them that are not a square of 32 px with fixed terminals. */
export const isOviReferenceNode = (node: DiagramNode | undefined): boolean => isStaticReference(node) || callsByConnector(node);
/** A static reference that names an OVI, whose file the OVI it is in needs as a subOVI's. */
export const isLinkedStaticReference = (node: DiagramNode | undefined): boolean => isStaticReference(node) && typeof node!.config?.vi === "string";

// ——— Open OVI Reference and Close Reference, whose terminals are drawn and pressed as those of any measured node ———

const CELL = 8;
const cell = (column: number, row: number): TerminalBox => [column * CELL, row * CELL, CELL, CELL];

/** In the order of the catalog. */
export const REFERENCE_FUNCTION_NODES: Readonly<Record<string, PlacedNode>> = {
  "open-ovi-reference": { size: [32, 32], in: [cell(0, 0), cell(1, 0), cell(0, 1), cell(0, 2), cell(1, 2), cell(0, 3)], out: [cell(3, 0), cell(3, 3)] },
  "close-reference": { size: [32, 32], in: [cell(0, 0), cell(0, 3)], out: [cell(3, 3)] },
};

// ——— The Static OVI Reference, Call By Reference and the asynchronous calls, which have its shape ———

export const STATIC_REFERENCE_SIZE = { ancho: 36, alto: 48 };
export const CALL_SIZE = { ancho: 43, alto: 61 };
/** Where the icon is in a static reference, and the connector pane in a call. */
export const STATIC_ICON_PLACE = { x: 2, y: 13 };
export const CALL_PANE_PLACE = { x: 5, y: 23 };
/** The terminals of the call's header: two at each side. */
const HEADER_TERMINAL = { width: 13, height: 9 };
const HEADER_ROWS: Readonly<Record<string, number>> = { reference: 0, "error-in": 1, "reference-out": 0, "error-out": 1 };
/** How much of a static reference starts a wire; the rest is what it is grabbed by (as the other constants', diagram-view.mjs). */
const STATIC_ZONE_WIDTH = 8;

export const oviReferenceSize = (node: DiagramNode) => (isStaticReference(node) ? STATIC_REFERENCE_SIZE : CALL_SIZE);

/** It hangs from the cursor by its middle while it is placed (unverified). */
export const oviReferenceGrabPoint = (block: string) => {
  const { ancho, alto } = oviReferenceSize({ tipo: block } as DiagramNode);
  return { x: Math.round(ancho / 2), y: Math.round(alto / 2) };
};

const middleOf = (zone: Box) => ({ x: zone.x + zone.ancho / 2, y: zone.y + zone.alto / 2 });

function headerTerminal(port: Port, dir: Direction, box: Box) {
  const { width, height } = HEADER_TERMINAL;
  const y = box.y + HEADER_ROWS[port.name]! * height;
  const zona = { x: dir === "in" ? box.x : box.x + box.ancho - width, y, ancho: width, alto: height };
  return { puerto: port.name, etiqueta: port.label ?? "", dir, x: dir === "in" ? box.x : box.x + box.ancho, y: y + height / 2, zona, centro: middleOf(zona) };
}

/** A terminal of the connector: its cell of the pane is what is pressed, and its wire ends at the edge of the node that the cell faces. */
function connectorTerminal(port: Port, dir: Direction, box: Box, pattern: number | undefined) {
  const pane = { x: box.x + CALL_PANE_PLACE.x, y: box.y + CALL_PANE_PLACE.y };
  const rect = cellRect(port.cell!, pattern);
  const anchor = cellAnchor(port.cell!, pattern);
  const edge = {
    left: { x: box.x, y: pane.y + anchor.y }, right: { x: box.x + box.ancho, y: pane.y + anchor.y },
    top: { x: pane.x + anchor.x, y: box.y }, bottom: { x: pane.x + anchor.x, y: box.y + box.alto },
  }[anchor.side];
  const zona = { x: pane.x + rect.x, y: pane.y + rect.y, ancho: rect.width, alto: rect.height };
  return { puerto: port.name, etiqueta: port.label ?? "", dir, ...((anchor.side === "top" || anchor.side === "bottom") && { lado: anchor.side }), ...edge, zona, centro: middleOf(zona) };
}

/** The terminals as the editor wants them (see `terminales` in diagram-view.mjs). */
export function oviReferenceTerminals(node: DiagramNode, box: Box, cat: Catalog) {
  const ports = cat.puertos(node);
  if (isStaticReference(node)) {
    const zona = { x: box.x + box.ancho - STATIC_ZONE_WIDTH, y: box.y, ancho: STATIC_ZONE_WIDTH, alto: box.alto };
    return [{ puerto: "reference", etiqueta: ports.out[0]!.label ?? "", dir: "out" as Direction, x: box.x + box.ancho, y: box.y + box.alto / 2, zona, centro: middleOf(zona) }];
  }
  const type = node.config?.type;
  const pattern = isStrictOviReference(type) ? type.connector.pattern : undefined;
  return (["in", "out"] as const).flatMap((dir) => ports[dir].map((port) => (isConnectorPort(port.name) ? connectorTerminal(port, dir, box, pattern) : headerTerminal(port, dir, box))));
}

