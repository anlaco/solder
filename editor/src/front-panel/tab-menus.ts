// The right-click menu of a Tab Control (DT-188), on the object and on its terminal. The rows come from the inventory; here are
// what each one does and which are greyed.

import type { DiagramNode, Graph, NodeId } from "../../../core/model/graph-shapes.ts";
import { contentsOfPage, isTab, pagesOf, withPage, withPageAdded, withPageRemoved } from "../../../core/model/tab-control.ts";
import { copyFragment, pasteFragment } from "../../../core/model/clipboard.ts";
import { borrarDejandoCables } from "../../../core/model/graph.ts";
import type { PanelState } from "./list-editing.ts";
import { shownPage, typedPageName } from "./tab-panel.ts";

export const TAB_MENU = "context.tab-control";
export const TAB_TERMINAL_MENU = "context.tab-control-terminal";
export const isTabMenu = (root: string | undefined): boolean => root === TAB_MENU;

interface MenuState extends PanelState { menu: { raiz: string; nodo: NodeId } | null }

const ROW = `${TAB_MENU}.`;
/** How far the terminals of a duplicated page go from the originals', as with any copy. */
const COPY_STEP = 8;

export function menuVariants(tab: DiagramNode, terminal = false) {
  const root = terminal ? `${TAB_TERMINAL_MENU}.` : ROW;
  const isIndicator = tab.tipo === "tab-indicator";
  return {
    desactivados: new Set(pagesOf(tab).length < 2 ? [`${root}remove-page`] : []),
    rotulos: new Map(isIndicator ? [[`${root}change-to-indicator`, "Change to Control"], [`${root}find-control`, "Find Indicator"], [`${root}hide-control`, "Hide Indicator"], [`${root}advanced.hide-control`, "Hide Indicator"]] : []),
  };
}

/** What the row `id` does to the Tab Control the menu is of, or null when it is not one of these. A new page's name is being typed. */
export function menuCommand<State extends MenuState>(d: State, id: string): State | null {
  const tab = isTabMenu(d.menu?.raiz) ? d.g.nodos.find((node) => node.id === d.menu!.nodo) : undefined;
  if (!tab || !isTab(tab) || !id.startsWith(ROW)) return null;
  const row = id.slice(ROW.length);
  // The rows are for the page shown, whichever tab was clicked (measured).
  const changed = changedPages(d.g, tab, row, shownPage(tab, d.valores));
  if (!changed) return null;
  const { [tab.id]: _shown, ...valores } = d.valores ?? {};
  const after = changed.nodos.find((node) => node.id === tab.id)!;
  const edicion = row.startsWith("add-page-") ? typedPageName(after, shownPage(after)) : null;
  return { ...d, g: changed, valores, edicion, menu: null } as unknown as State;
}

function changedPages(g: Graph, tab: DiagramNode, row: string, page: number): Graph | null {
  if (row === "add-page-after") return withPageAdded(g, tab.id, page + 1);
  if (row === "add-page-before") return withPageAdded(g, tab.id, page);
  if (row === "duplicate-page") return withPageDuplicated(g, tab.id, page);
  if (row === "remove-page" && pagesOf(tab).length > 1) return withoutPage(g, tab.id, page);
  return null;
}

/** A page after `page` with a copy of all that is on it, where it was; the original is still shown (measured). */
function withPageDuplicated(g: Graph, tabId: NodeId, page: number): Graph {
  const added = withPageAdded(g, tabId, page + 1, page);
  const pasted = pasteFragment(added, { ...copyFragment(added, contentsOfPage(added, tabId, page)), wires: [] }, { dx: COPY_STEP, dy: COPY_STEP, panelDx: 0, panelDy: 0 });
  const copies = new Set(pasted.ids);
  return { ...pasted.g, nodos: pasted.g.nodos.map((node) => (copies.has(node.id) && node.panel?.page?.tab === tabId ? withPage(node, { tab: tabId, index: page + 1 }) : node)) };
}

/** The page goes with all that is on it, whose wires stay broken as when an object is deleted. */
const withoutPage = (g: Graph, tabId: NodeId, page: number): Graph => withPageRemoved(borrarDejandoCables(g, contentsOfPage(g, tabId, page)), tabId, page);
