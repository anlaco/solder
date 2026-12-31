// The right-click menus of the references to OVIs (DT-181) and of the asynchronous calls (DT-182), their rows in LabVIEW's order (measured on
// 2026-12-31, labview-captures/reports/2026-12-31-ovi-references.md and 2026-12-31-asynchronous-calls.md, part 1 of each). The
// rows are the inventory's; this module says which are greyed, hidden, renamed or ticked and what those done do. Pure functions over the diagram state of diagram-editing.mjs.

import { fijarConfig } from "../../../core/model/graph.ts";
import { CALL_BY_REFERENCE, OPEN_OVI_REFERENCE, START_ASYNCHRONOUS_CALL, STATIC_OVI_REFERENCE, WAIT_ON_ASYNCHRONOUS_CALL, callsByConnector } from "../../../core/model/ovi-references.ts";
import * as TimeoutDialog from "./asynchronous-call-timeout-dialog.ts";
import { isLinkedStaticReference, isStaticReference } from "./ovi-reference-nodes.ts";
import type { DiagramNode, Graph } from "../../../core/model/graph-shapes.ts";

/** What these functions read of the diagram's state. */
interface DiagramState { g: Graph; menu: { nodo: string; raiz: string } | null; asynchronousCallTimeoutDialog?: TimeoutDialog.TimeoutDialog }

export const MENU_ROOTS: Readonly<Record<string, string>> = {
  [STATIC_OVI_REFERENCE]: "context.static-ovi-reference",
  [OPEN_OVI_REFERENCE]: "context.open-ovi-reference",
  // Close Reference's was not read: it is taken for a function with the rows of Open OVI Reference.
  "close-reference": "context.open-ovi-reference",
  [CALL_BY_REFERENCE]: "context.call-by-reference",
  [START_ASYNCHRONOUS_CALL]: "context.start-asynchronous-call",
  [WAIT_ON_ASYNCHRONOUS_CALL]: "context.wait-on-asynchronous-call",
};
const STATIC_ROOT = MENU_ROOTS[STATIC_OVI_REFERENCE]!;
const TIMEOUT_ROW = `${MENU_ROOTS[WAIT_ON_ASYNCHRONOUS_CALL]}.timeout`;
const row = (name: string): string => `${STATIC_ROOT}.${name}`;
const BROWSE_ROW = row("browse-for-path");
const STRICT_ROW = row("strictly-typed-ovi-reference");

const nodeOf = (d: DiagramState): DiagramNode | undefined => (d.menu ? d.g.nodos.find((node) => node.id === d.menu!.nodo) : undefined);

/** How a strict reference's class is called in Create ▸ (measured: "VI Interface Type 0 Class"). */
const STRICT_CLASS_LABELS = new Map([[row("create.property-for-class"), "Property for OVI Interface Type 0 Class"], [row("create.method-for-class"), "Method for OVI Interface Type 0 Class"]]);

/** What the state changes in the rows. A reference linked to nothing has no OVI to be strict about nor to open, and no row for its hierarchy (measured). */
export function menuVariants(d: DiagramState) {
  const node = nodeOf(d);
  // A call adapts by itself to each strict reference that is wired to it: there is never anything left to adapt to (greyed in both cases measured).
  if (callsByConnector(node)) return { desactivados: new Set([`${d.menu!.raiz}.adapt-to-reference-input`]) };
  if (!isStaticReference(node)) return {};
  if (!isLinkedStaticReference(node)) return { desactivados: new Set([STRICT_ROW, row("open-front-panel")]), ocultos: new Set([row("show-vi-hierarchy")]) };
  return node!.config?.strict ? { rotulos: STRICT_CLASS_LABELS } : {};
}

export const menuMarks = (d: DiagramState): string[] => (isStaticReference(nodeOf(d)) && nodeOf(d)!.config?.strict ? [STRICT_ROW] : []);

/** Strictly Typed OVI Reference: the reference carries the connector of its OVI, or does no more. Timeout...: opens its dialog. The new state, or null when `id` is another row. */
export function menuCommand<State extends DiagramState>(d: State, id: string): State | null {
  const node = nodeOf(d);
  if (id === TIMEOUT_ROW) return { ...d, menu: null, asynchronousCallTimeoutDialog: TimeoutDialog.open(node!) };
  if (id !== STRICT_ROW || !isLinkedStaticReference(node)) return null;
  return { ...d, menu: null, g: fijarConfig(d.g, node!.id, { strict: !node!.config!.strict }) };
}

/** The row that needs the file dialog, which the window opens: the static reference to link. */
export const nodeToLink = (d: DiagramState, id: string): string | null => (id === BROWSE_ROW && isStaticReference(nodeOf(d)) ? d.menu!.nodo : null);
