// The first row of the right-click menu of an error cluster on the panel, and of any of its elements (DT-163): Explain Error, or Explain Warning when its status is FALSE, greyed with nothing to explain. As measured in
// LabVIEW 2026 Q3 (labview-captures/reports/2026-12-25-explain-error-window.md §2); a constant, a terminal and a wire have none.

import { currentValue } from "../../../core/model/control-values.ts";
import { ERROR, iguales } from "../../../core/model/types.ts";
import { errorFromValue, explainTitle, hasNothingToExplain } from "../explain-error/explained-error.ts";

/** The menu of the error clusters of the palette, and of what is in an error cluster and has no menu of its own. */
export const ERROR_CLUSTER_MENU = "context.error-cluster";
export const EXPLAIN_ROW = `${ERROR_CLUSTER_MENU}.explain-error`;

/** The error cluster that the panel object `id` is, or is in, or undefined. */
function errorClusterOf(graph, id) {
  const object = graph.nodos.find((node) => node.id === id);
  const cluster = object?.inside === undefined ? object : graph.nodos.find((node) => node.id === object.inside);
  return cluster?.tipo.startsWith("cluster-") && iguales(cluster.config?.type, ERROR) ? cluster : undefined;
}

/** The error the panel shows in the cluster that `id` is or is in, or null when it is no error cluster. */
export function errorOnPanel(graph, id) {
  const cluster = errorClusterOf(graph, id);
  if (!cluster) return null;
  // While the panel is edited, the values are those of the elements, objects of their own (DT-106).
  const elements = graph.nodos.filter((node) => node.inside === cluster.id);
  return errorFromValue(elements.length ? elements.map(currentValue) : currentValue(cluster));
}

/** The menu of the panel object `id`, whose own is `root`, if it has one: an error cluster always has a menu. */
export const menuRootWithError = (graph, id, root) => root ?? (errorClusterOf(graph, id) ? ERROR_CLUSTER_MENU : undefined);

/** What the open menu of `panel` has more for an error cluster. */
export function explainVariants(panel, inventory) {
  const error = panel.menu && errorOnPanel(panel.g, panel.menu.nodo);
  const row = error && inventory.resolver(EXPLAIN_ROW);
  if (!row) return {};
  const rows = inventory.hijos(panel.menu.raiz).filter(({ id }) => id !== EXPLAIN_ROW);
  return {
    submenus: new Map([[panel.menu.raiz, [row, ...rows]]]),
    separadores: new Map(rows.slice(0, 1).map(({ id }) => [id, true])),
    rotulos: new Map([[EXPLAIN_ROW, explainTitle(error)]]),
    desactivados: new Set(hasNothingToExplain(error) ? [EXPLAIN_ROW] : []),
  };
}
