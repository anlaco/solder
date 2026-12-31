// The Tab Control (DT-188): a panel object whose value is the page it shows, an enum with the names of its pages, and that
// holds other objects. What a page holds are controls, indicators and free labels like any other, with their terminals on the
// diagram and their place on the panel; each says the page it is on (`panel.page`), and nothing is kept in the Tab Control.
//
// So the compiler, the events and the wires know nothing of pages, and a page that is not shown takes nothing from what is
// on it: its controls are read and written as ever. A pure module, shared by the file, the editor and the built applications.

import type { DiagramNode, Graph, NodeId, PagePlace, Value } from "./graph-shapes.ts";
import type { DataType } from "./types.ts";

const TAB_BLOCKS: ReadonlySet<string> = new Set(["tab-control", "tab-indicator"]);

export const isTabBlock = (blockType: string | undefined): boolean => blockType !== undefined && TAB_BLOCKS.has(blockType);
export const isTab = (node: DiagramNode | undefined): boolean => isTabBlock(node?.tipo);

/** What LabVIEW puts in a new one. */
export const NEW_TAB_PAGES: readonly string[] = Object.freeze(["Page 1", "Page 2"]);

/** The names of its pages, which are the items of its enum. */
export const pagesOf = (tab: DiagramNode): readonly string[] => (tab.config?.type as { enum?: string[] } | undefined)?.enum ?? NEW_TAB_PAGES;

/** The page a Tab Control shows when its value is `value`: a value past the last page shows the last one. */
export const pageShownBy = (tab: DiagramNode, value: Value | undefined): number => Math.min(Math.max(Number(value ?? 0), 0), pagesOf(tab).length - 1);

/** The page the object is on, or undefined. */
export const pagePlaceOf = (node: DiagramNode | undefined): PagePlace | undefined => node?.panel?.page;

/** What holds the object on the panel: the Tab Control of its page or, while the panel is edited, its cluster. */
export const holderOf = (node: DiagramNode): NodeId | undefined => node.inside ?? node.panel?.page?.tab;

/**
 * Whether the object is on a page that is shown, and that page's Tab Control too, up to the panel. `nodeOf` finds a node by
 * its id, and `valueOf` says what a Tab Control holds now.
 */
export function isOnShownPage(node: DiagramNode, nodeOf: (id: NodeId) => DiagramNode | undefined, valueOf: (tab: DiagramNode) => Value | undefined): boolean {
  let held: DiagramNode | undefined = node;
  while (held) {
    const page = pagePlaceOf(held);
    const holder = holderOf(held);
    const parent: DiagramNode | undefined = holder === undefined ? undefined : nodeOf(holder);
    if (page && parent && page.index !== pageShownBy(parent, valueOf(parent))) return false;
    held = parent;
  }
  return true;
}

/** The ids asked for and, of each Tab Control among them, all that its pages hold, at any depth. */
export function withPageContents(g: Graph, ids: Iterable<NodeId>): Set<NodeId> {
  const taken = new Set(ids);
  for (let before = -1; before !== taken.size; ) {
    before = taken.size;
    for (const node of g.nodos) {
      const page = pagePlaceOf(node);
      if (page && taken.has(page.tab)) taken.add(node.id);
    }
  }
  return taken;
}

/** The node on `page`, or on none. */
export function withPage(node: DiagramNode, page: PagePlace | undefined): DiagramNode {
  if (!node.panel) return node;
  const { page: _before, ...place } = node.panel;
  return { ...node, panel: page ? { ...place, page } : place };
}

/** `g` with the objects of `tabId`'s pages on the page `renumbered` gives for theirs. */
const withPagesRenumbered = (g: Graph, tabId: NodeId, renumbered: (index: number) => number): Graph => ({
  ...g,
  nodos: g.nodos.map((node) => {
    const page = pagePlaceOf(node);
    return page?.tab === tabId ? withPage(node, { tab: tabId, index: renumbered(page.index) }) : node;
  }),
});

/** `g` with other pages in the enum of `tabId`, showing `shown`. Its default stays on its page while there is one. */
function withPageNames(g: Graph, tabId: NodeId, names: string[], shown: number, renumbered: (index: number) => number): Graph {
  const changed = (node: DiagramNode): DiagramNode => {
    const type: DataType = { ...(node.config?.type as object), enum: names } as DataType;
    const value = Math.min(Math.max(renumbered(Number(node.config?.value ?? 0)), 0), names.length - 1);
    return { ...node, config: { ...node.config, type, value }, currentValue: shown };
  };
  return { ...g, nodos: g.nodos.map((node) => (node.id === tabId ? changed(node) : node)) };
}

const tabOf = (g: Graph, tabId: NodeId): DiagramNode => g.nodos.find((node) => node.id === tabId)!;

/** The first "Page n" that the Tab Control does not have. */
export function freePageName(names: readonly string[]): string {
  let number = names.length + 1;
  while (names.includes(`Page ${number}`)) number++;
  return `Page ${number}`;
}

/** `g` with a new page at `index` of the Tab Control, which it shows. */
export function withPageAdded(g: Graph, tabId: NodeId, index: number): Graph {
  const names = [...pagesOf(tabOf(g, tabId))];
  names.splice(index, 0, freePageName(names));
  const renumbered = (page: number): number => (page >= index ? page + 1 : page);
  return withPageNames(withPagesRenumbered(g, tabId, renumbered), tabId, names, index, renumbered);
}

/** `g` with the pages `one` and `other` of the Tab Control in each other's place, each with what it holds; it shows the first where it went. */
export function withPagesSwapped(g: Graph, tabId: NodeId, one: number, other: number): Graph {
  const names = [...pagesOf(tabOf(g, tabId))];
  [names[one], names[other]] = [names[other]!, names[one]!];
  const renumbered = (page: number): number => (page === one ? other : page === other ? one : page);
  return withPageNames(withPagesRenumbered(g, tabId, renumbered), tabId, names, other, renumbered);
}

/** The ids of what the page `index` of the Tab Control holds, with what its own Tab Controls hold. */
export const contentsOfPage = (g: Graph, tabId: NodeId, index: number): NodeId[] =>
  [...withPageContents(g, g.nodos.filter((node) => node.panel?.page?.tab === tabId && node.panel.page.index === index).map((node) => node.id))];

/** The ids of what is on any page of the Tab Control, but not what is on theirs. */
export const contentsOfPages = (g: Graph, tabId: NodeId): NodeId[] => g.nodos.filter((node) => node.panel?.page?.tab === tabId).map((node) => node.id);

/** `g` without the page `index`, once nothing is on it: the last one that is left cannot go. */
export function withPageRemoved(g: Graph, tabId: NodeId, index: number): Graph {
  const names = pagesOf(tabOf(g, tabId)).filter((_, page) => page !== index);
  if (!names.length) return g;
  const renumbered = (page: number): number => (page > index ? page - 1 : page);
  return withPageNames(withPagesRenumbered(g, tabId, renumbered), tabId, names, Math.min(index, names.length - 1), renumbered);
}

/** `g` with the page `index` called `name`, or the same graph when another page has that name or it is empty. */
export function withPageNamed(g: Graph, tabId: NodeId, index: number, name: string): Graph {
  const names = [...pagesOf(tabOf(g, tabId))];
  if (!name || names.includes(name)) return g;
  names[index] = name;
  const { currentValue, config } = tabOf(g, tabId);
  return withPageNames(g, tabId, names, Number(currentValue ?? config?.value ?? 0), (page) => page);
}
