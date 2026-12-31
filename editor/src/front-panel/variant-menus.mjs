// The right-click menu of a Variant control and indicator on the panel (DT-147), one menu as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-24-variant-look-panel.md Q4; local evidence, never committed). Its rows come from the
// inventory; this file knows what is ticked, how an indicator words them and what Show Type and Show Data do.

import * as Gr from "../../../core/model/graph.ts";

export const PANEL_MENU = "context.variant-control";

const isVariantObject = (node) => node?.tipo === "variant-control" || node?.tipo === "variant-indicator";

/** The menu of a Time Stamp control and indicator, which words an indicator's rows as a variant's does. */
export const TIME_STAMP_MENU = "context.time-stamp-control";
const INDICATORS = { "variant-indicator": "context.variant-control", "time-stamp-indicator": TIME_STAMP_MENU };

/** The menu of a variant on the panel, or null for any other object. */
export const panelMenuRoot = (node) => (isVariantObject(node) ? PANEL_MENU : null);

/** What a variant shows of itself: its data, unless Show Data is off, and its type only with Show Type on (measured defaults). */
export const shownParts = (config) => ({ showType: config?.["show-type"] === true, showData: config?.["show-data"] !== false });

/** The ticked rows, with the root's prefix: Label and Scrollbar, which cannot be hidden yet, and what is shown. */
export function menuMarks(root, node) {
  if (root !== PANEL_MENU) return [];
  const { showType, showData } = shownParts(node?.config);
  return ["visible-items.label", "visible-items.scrollbar", ...(showType ? ["show-type"] : []), ...(showData ? ["show-data"] : [])].map((row) => `${root}.${row}`);
}

/** The rows an indicator words another way: Change to Control and Hide Indicator. */
export function menuVariants(node) {
  const root = INDICATORS[node.tipo];
  if (!root) return {};
  return { rotulos: new Map([[`${root}.change-to-indicator`, "Change to Control"], [`${root}.advanced.hide-control`, "Hide Indicator"]]) };
}

/** Show Type or Show Data picked: the variant shows that part or stops showing it. Only what is not the default is kept. */
export function menuCommand(d, id) {
  if (d.menu?.raiz !== PANEL_MENU) return null;
  const node = d.g.nodos.find((candidate) => candidate.id === d.menu.nodo);
  const { showType, showData } = shownParts(node?.config);
  if (id === `${PANEL_MENU}.show-type`) return { ...d, g: Gr.fijarConfig(d.g, node.id, { "show-type": showType ? undefined : true }), menu: null };
  if (id === `${PANEL_MENU}.show-data`) return { ...d, g: Gr.fijarConfig(d.g, node.id, { "show-data": showData ? false : undefined }), menu: null };
  return null;
}
