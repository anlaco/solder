// The Tab Control on the Front Panel (DT-188): its tabs and its page, what is drawn of the panel when some of it is on a
// page that is not shown, and how an object gets on a page and off it. What a page holds are objects of the panel with
// `panel.page`; here is where that is given, by where the mouse lets them go, as with a cluster (cluster-elements.mjs).
//
// Pure functions over the graph.

import { currentValue, setCurrentValue } from "../../../core/model/control-values.ts";
import type { DiagramNode, Graph, NodeId, PagePlace, Value } from "../../../core/model/graph-shapes.ts";
import { holderOf, isOnShownPage, isTab, pagePlaceOf, pageShownBy, pagesOf, withPage, withPageContents } from "../../../core/model/tab-control.ts";
import { medirAproximado } from "../common/labels.mjs";

export { isTab };

interface Box { x: number; y: number; ancho: number; alto: number }
interface PanelPoint { x: number; y: number }
type Values = Readonly<Record<string, Value>> | undefined;
type Measure = (text: string) => number;

/**
 * Measured at 1:1 in LabVIEW 2026 Q3 (reports/2026-12-31-tab-control.md): a new one, the row of its tabs, what goes round a
 * tab's text, the edge round the page, where the first hidden tab starts and how much the tab shown grows on each side and up.
 */
export const TAB_MEASURES = { width: 225, height: 176, tabHeight: 26, textRoom: 16, edge: 4, indent: 2, growth: 2 };
/** Its label goes under it (measured). */
export const TAB_LABEL_GAP = 1;

export const tabSize = () => ({ ancho: TAB_MEASURES.width, alto: TAB_MEASURES.height });

export const boxOf = (tab: DiagramNode): Box => ({ x: tab.panel!.x, y: tab.panel!.y, ancho: tab.panel!.w ?? TAB_MEASURES.width, alto: tab.panel!.h ?? TAB_MEASURES.height });

/** The page's inside on the panel: what holds the objects and clips them. */
export function pageBox(tab: DiagramNode): Box {
  const { x, y, ancho, alto } = boxOf(tab);
  const { tabHeight, edge } = TAB_MEASURES;
  return { x: x + edge, y: y + tabHeight + edge, ancho: Math.max(ancho - 2 * edge, 0), alto: Math.max(alto - tabHeight - 2 * edge, 0) };
}

/** The page it shows, by what the last Run left in it or what it holds. */
export const shownPage = (tab: DiagramNode, values?: Values): number => pageShownBy(tab, values?.[tab.id] ?? currentValue(tab));

/** The tabs, in the object's own coordinates. They are as wide as their names; when they do not fit, all are as narrow as it takes. */
export function drawnTabs(tab: DiagramNode, values: Values, measure: Measure = medirAproximado) {
  const names = pagesOf(tab);
  const wanted = names.map((name) => Math.round(measure(name)) + TAB_MEASURES.textRoom);
  const { indent, growth, tabHeight } = TAB_MEASURES;
  const room = boxOf(tab).ancho - 2 * indent;
  const needed = wanted.reduce((sum, width) => sum + width, 0);
  const scale = Math.min(1, room / needed);
  const shown = shownPage(tab, values);
  let x = indent;
  return names.map((name, index) => {
    const [left, right] = [Math.round(x), Math.round(x + wanted[index] * scale)];
    x += wanted[index] * scale;
    const isShown = index === shown;
    const box = isShown ? { x: left - growth, y: 0, width: right - left + 2 * growth, height: tabHeight } : { x: left, y: growth, width: right - left, height: tabHeight - growth };
    return { index, name, box, isShown };
  });
}

const nodesById = (g: Graph) => {
  const byId = new Map(g.nodos.map((node) => [node.id, node]));
  return (id: NodeId) => byId.get(id);
};

/**
 * The objects of the panel that are shown, each Tab Control before what is on its page, so that the page is drawn under it.
 * With no Tab Control it is the panel as it is.
 */
export function shownObjects(g: Graph, values?: Values): DiagramNode[] {
  const objects = g.nodos.filter((node) => node.panel);
  if (!objects.some(isTab)) return objects;
  const nodeOf = nodesById(g);
  const shown = objects.filter((node) => isOnShownPage(node, nodeOf, (tab) => values?.[tab.id] ?? currentValue(tab)));
  const heldBy = new Map<NodeId | undefined, DiagramNode[]>();
  for (const node of shown) heldBy.set(holderOf(node), [...(heldBy.get(holderOf(node)) ?? []), node]);
  const inOrder = (holder: NodeId | undefined): DiagramNode[] => (heldBy.get(holder) ?? []).flatMap((node) => [node, ...inOrder(node.id)]);
  return inOrder(undefined);
}

/** Whether the object is on the page that is shown, or on none. */
export const isShown = (g: Graph, node: DiagramNode, values?: Values): boolean => isOnShownPage(node, nodesById(g), (tab) => values?.[tab.id] ?? currentValue(tab));

/** Whether a new value of the objects `ids` changes what the panel draws of others: a Tab Control shows another page. */
export const changesWhatIsShown = (g: Graph, ids: Iterable<NodeId>): boolean => {
  const changed = new Set(ids);
  return g.nodos.some((node) => isTab(node) && changed.has(node.id));
};

/** The boxes that clip an object: the page it is on. An element's cluster is on one, but clips it by itself. */
export function clipOfPage(g: Graph, node: DiagramNode): Box | undefined {
  const page = pagePlaceOf(node);
  const tab = page && g.nodos.find((candidate) => candidate.id === page.tab);
  if (!tab) return undefined;
  const own = pageBox(tab);
  const outer = clipOfPage(g, tab);
  if (!outer) return own;
  const [x, y] = [Math.max(own.x, outer.x), Math.max(own.y, outer.y)];
  return { x, y, ancho: Math.max(Math.min(own.x + own.ancho, outer.x + outer.ancho) - x, 0), alto: Math.max(Math.min(own.y + own.alto, outer.y + outer.alto) - y, 0) };
}

const holds = (box: Box, { x, y }: PanelPoint) => x >= box.x && x < box.x + box.ancho && y >= box.y && y < box.y + box.alto;

/** The page under the point: of the Tab Control on top that is shown there, never one of `moving`. */
export function pageAt(g: Graph, point: PanelPoint, moving: ReadonlySet<NodeId> = new Set(), values?: Values): PagePlace | undefined {
  const tabs = shownObjects(g, values).filter((node) => isTab(node) && !moving.has(node.id) && holds(pageBox(node), point) && holds(clipOfPage(g, node) ?? pageBox(node), point));
  const top = tabs.at(-1);
  return top && { tab: top.id, index: shownPage(top, values) };
}

/** `g` with the objects `ids`, let go at `point`, on the page that is there, or on the panel. What another one carries stays in it. */
export function settledOnPages(g: Graph, ids: readonly NodeId[], point: PanelPoint, values?: Values): Graph {
  const moving = withPageContents(g, ids);
  const page = pageAt(g, point, moving, values);
  const nodeOf = nodesById(g);
  const goes = (node: DiagramNode) => ids.includes(node.id) && node.inside === undefined && !(node.panel?.page && moving.has(node.panel.page.tab));
  if (!g.nodos.some((node) => goes(node) && !samePage(pagePlaceOf(nodeOf(node.id)), page))) return g;
  return { ...g, nodos: g.nodos.map((node) => (goes(node) ? withPage(node, page) : node)) };
}

const samePage = (one: PagePlace | undefined, other: PagePlace | undefined) => one?.tab === other?.tab && one?.index === other?.index;

/** The nodes that go on their own when `ids` are pasted or copied: those not on a page of another of them. */
export const notOnTheirPages = (g: Graph, ids: readonly NodeId[]): NodeId[] => ids.filter((id) => {
  const page = pagePlaceOf(g.nodos.find((node) => node.id === id));
  return !page || !ids.includes(page.tab);
});

/** `g` with the Tab Control showing the page `index`. */
export const showingPage = (g: Graph, id: NodeId, index: number): Graph => setCurrentValue(g, id, index);

/** The state of typing the name of the page `index`, with all of it selected. */
export function typedPageName(tab: DiagramNode, index: number) {
  const name = pagesOf(tab)[index]!;
  return { nodo: tab.id, valor: true, tab: index, texto: name, shown: name, todo: true };
}
