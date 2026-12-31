// The right-click menu of a Tab Control (DT-188), on the object and on its terminal. The rows come from the inventory; here are
// what each one does and which are greyed.

import type { DiagramNode, Graph, NodeId } from "../../../core/model/graph-shapes.ts";
import { contentsOfPage, isTab, pagesOf, withPageAdded, withPageRemoved, withPagesSwapped } from "../../../core/model/tab-control.ts";
import { borrarDejandoCables } from "../../../core/model/graph.ts";
import type { PanelState } from "./list-editing.ts";
import { shownPage } from "./tab-panel.ts";

export const TAB_MENU = "context.tab-control";
export const TAB_TERMINAL_MENU = "context.tab-control-terminal";
export const isTabMenu = (root: string | undefined): boolean => root === TAB_MENU;

/** `place`: the tab the menu was opened on, if it was on one. */
interface MenuState extends PanelState { menu: { raiz: string; nodo: NodeId; place?: { page?: number } } | null }

const ROW = `${TAB_MENU}.`;

/** The page the rows are for: the one whose tab was clicked, or the one it shows. */
const pageOfMenu = (d: MenuState, tab: DiagramNode): number => d.menu?.place?.page ?? shownPage(tab, d.valores);

export function menuVariants(d: MenuState, tab: DiagramNode, terminal = false) {
  const root = terminal ? `${TAB_TERMINAL_MENU}.` : ROW;
  const isIndicator = tab.tipo === "tab-indicator";
  return {
    desactivados: new Set(pagesOf(tab).length < 2 ? [`${root}remove-page`, `${root}swap-pages`] : []),
    rotulos: new Map(isIndicator ? [[`${root}change-to-indicator`, "Change to Control"], [`${root}find-control`, "Find Indicator"], [`${root}hide-control`, "Hide Indicator"], [`${root}advanced.hide-control`, "Hide Indicator"]] : []),
  };
}

/** What the row `id` does to the Tab Control the menu is of, or null when it is not one of these. */
export function menuCommand<State extends MenuState>(d: State, id: string): State | null {
  const tab = isTabMenu(d.menu?.raiz) ? d.g.nodos.find((node) => node.id === d.menu!.nodo) : undefined;
  if (!tab || !isTab(tab) || !id.startsWith(ROW)) return null;
  const changed = changedPages(d.g, tab, id.slice(ROW.length), pageOfMenu(d, tab));
  if (!changed) return null;
  const { [tab.id]: _shown, ...valores } = d.valores ?? {};
  return { ...d, g: changed, valores, seleccion: [tab.id], menu: null } as State;
}

function changedPages(g: Graph, tab: DiagramNode, row: string, page: number): Graph | null {
  if (row === "add-page-after") return withPageAdded(g, tab.id, page + 1);
  if (row === "add-page-before") return withPageAdded(g, tab.id, page);
  if (row === "swap-pages" && pagesOf(tab).length > 1) return withPagesSwapped(g, tab.id, page, page + 1 < pagesOf(tab).length ? page + 1 : page - 1);
  if (row === "remove-page" && pagesOf(tab).length > 1) return withoutPage(g, tab.id, page);
  return null;
}

/** The page goes with all that is on it, whose wires stay broken as when an object is deleted. */
const withoutPage = (g: Graph, tabId: NodeId, page: number): Graph => withPageRemoved(borrarDejandoCables(g, contentsOfPage(g, tabId, page)), tabId, page);
