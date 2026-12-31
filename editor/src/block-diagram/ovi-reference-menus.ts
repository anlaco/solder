// The right-click menus of the references to OVIs (DT-181), their rows in LabVIEW's order (measured on 2026-12-31,
// labview-captures/reports/2026-12-31-ovi-references.md, part 1). The rows are the inventory's; this module says which are greyed, hidden,
// renamed or ticked and what those done do. Pure functions over the diagram state of diagram-editing.mjs.

import { fijarConfig } from "../../../core/model/graph.ts";
import { CALL_BY_REFERENCE, OPEN_OVI_REFERENCE, STATIC_OVI_REFERENCE } from "../../../core/model/ovi-references.ts";
import { isLinkedStaticReference, isStaticReference } from "./ovi-reference-nodes.ts";
import type { DiagramNode, Graph } from "../../../core/model/graph-shapes.ts";

/** What these functions read of the diagram's state. */
interface DiagramState { g: Graph; menu: { nodo: string; raiz: string } | null }

export const MENU_ROOTS: Readonly<Record<string, string>> = {
  [STATIC_OVI_REFERENCE]: "context.static-ovi-reference",
  [OPEN_OVI_REFERENCE]: "context.open-ovi-reference",
  // Close Reference's was not read: it is taken for a function with the rows of Open OVI Reference.
  "close-reference": "context.open-ovi-reference",
  [CALL_BY_REFERENCE]: "context.call-by-reference",
};
const STATIC_ROOT = MENU_ROOTS[STATIC_OVI_REFERENCE]!;
const CALL_ROOT = MENU_ROOTS[CALL_BY_REFERENCE]!;
const row = (name: string): string => `${STATIC_ROOT}.${name}`;
const BROWSE_ROW = row("browse-for-path");
const STRICT_ROW = row("strictly-typed-ovi-reference");

const nodeOf = (d: DiagramState): DiagramNode | undefined => (d.menu ? d.g.nodos.find((node) => node.id === d.menu!.nodo) : undefined);

/** How a strict reference's class is called in Create ▸ (measured: "VI Interface Type 0 Class"). */
const STRICT_CLASS_LABELS = new Map([[row("create.property-for-class"), "Property for OVI Interface Type 0 Class"], [row("create.method-for-class"), "Method for OVI Interface Type 0 Class"]]);

/** What the state changes in the rows. A reference linked to nothing has no OVI to be strict about nor to open, and no row for its hierarchy (measured). */
export function menuVariants(d: DiagramState) {
  // The call adapts by itself to each strict reference that is wired to it: there is never anything left to adapt to (greyed in both cases measured).
  if (d.menu?.raiz === CALL_ROOT) return { desactivados: new Set([`${CALL_ROOT}.adapt-to-reference-input`]) };
  const node = nodeOf(d);
  if (!isStaticReference(node)) return {};
  if (!isLinkedStaticReference(node)) return { desactivados: new Set([STRICT_ROW, row("open-front-panel")]), ocultos: new Set([row("show-vi-hierarchy")]) };
  return node!.config?.strict ? { rotulos: STRICT_CLASS_LABELS } : {};
}

export const menuMarks = (d: DiagramState): string[] => (isStaticReference(nodeOf(d)) && nodeOf(d)!.config?.strict ? [STRICT_ROW] : []);

/** Strictly Typed OVI Reference: the reference carries the connector of its OVI, or does no more. The new state, or null when `id` is another row. */
export function menuCommand<State extends DiagramState>(d: State, id: string): State | null {
  const node = nodeOf(d);
  if (id !== STRICT_ROW || !isLinkedStaticReference(node)) return null;
  return { ...d, menu: null, g: fijarConfig(d.g, node!.id, { strict: !node!.config!.strict }) };
}

/** The row that needs the file dialog, which the window opens: the static reference to link. */
export const nodeToLink = (d: DiagramState, id: string): string | null => (id === BROWSE_ROW && isStaticReference(nodeOf(d)) ? d.menu!.nodo : null);
