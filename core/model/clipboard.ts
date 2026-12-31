// Copy, cut and paste of a piece of a diagram (spec/05, Edit menu). A copied
// fragment is plain data, so it can be pasted into the same OVI or another one.
//
// A pure module: every operation returns new data.

import { borrar, etiquetaLibre, withAllItHolds } from "./graph.ts";
import { isFreeLabel } from "./free-label.ts";
import { EVENT_STRUCTURE, eventControl, eventFrames, handledEvents } from "./event-structure.ts";
import { INVOKE_NODE } from "./invoke-node.ts";
import { PROPERTY_NODE } from "./property-node.ts";
import { pagePlaceOf, withPage } from "./tab-control.ts";
import type { DiagramNode, Graph, NodeId, PagePlace, Wire } from "./graph-shapes.ts";

/**
 * The fragment that copying `ids` takes: those nodes with everything inside
 * the structures among them, what is on the pages of the Tab Controls among them, and the wires whose two ends are in it. Wires to
 * nodes left out are not copied, so a pasted fragment never has dangling wires.
 */
/** A piece of a diagram on the clipboard: nodes and the wires between them. */
export interface Fragment {
  nodes: DiagramNode[];
  wires: Wire[];
}

/** Where `pasteFragment` puts a fragment: its shift on the diagram and on the panel, and the structure it goes into. */
export interface PasteOptions {
  dx?: number;
  dy?: number;
  panelDx?: number;
  panelDy?: number;
  scope?: NodeId;
}

export function copyFragment(g: Graph, ids: Iterable<NodeId>): Fragment {
  const taken = withAllItHolds(g, ids);
  const nodes = g.nodos.filter((n) => taken.has(n.id)).map((n) => structuredClone(n));
  const wires = g.cables.filter((c) => taken.has(c.de.nodo!) && taken.has(c.a.nodo!)).map((c) => structuredClone(c));
  return { nodes, wires };
}

/** Cut: the fragment, and the diagram without it (its wires to the rest go with it, as with Delete). */
export function cutFragment(g: Graph, ids: Iterable<NodeId>): { fragment: Fragment; g: Graph } {
  return { fragment: copyFragment(g, ids), g: borrar(g, ids) };
}

/**
 * Pastes `fragment` into `g`, moved by (dx, dy) on the diagram and by
 * (panelDx, panelDy) on the panel. Every node gets a new id and a new name;
 * a control or indicator gets a free label, numbered as LabVIEW does with a
 * new one ("Numeric 2"). The pasted nodes that were at the top of the fragment
 * go into `scope` (a structure id, or undefined for the OVI's diagram). Returns
 * the diagram and the ids of the top pasted nodes, to select them.
 */
export function pasteFragment(g: Graph, fragment: Fragment, { dx = 0, dy = 0, panelDx = dx, panelDy = dy, scope }: PasteOptions = {}): { g: Graph; ids: NodeId[] } {
  let next = g.siguiente;
  const newId = new Map(fragment.nodes.map((n): [NodeId, NodeId] => [n.id, `n${next++}`]));
  const usedNames = new Set(g.nodos.map((n) => n.name));
  const freeName = (tipo: string) => {
    let k = 1;
    while (usedNames.has(`${tipo}_${k}`)) k++;
    usedNames.add(`${tipo}_${k}`);
    return `${tipo}_${k}`;
  };
  const isTop = (n: DiagramNode) => !newId.has(n.dentro!);
  let labelled = g;
  const pastedNodes = fragment.nodes.map((n) => {
    const node: DiagramNode = { ...structuredClone(n), id: newId.get(n.id)!, name: freeName(n.tipo) };
    // A free label of the panel has no place on the diagram to shift (DT-085).
    if (n.x !== undefined) Object.assign(node, { x: n.x + dx, y: n.y! + dy });
    if (isTop(n)) {
      if (scope === undefined) delete node.dentro;
      else node.dentro = scope;
      delete node.marco;
    } else node.dentro = newId.get(n.dentro!);
    if (node.config?.par) node.config.par = newId.get(node.config.par);
    // A member keeps a region pasted with it; without it, it belongs to none until it is dropped in one (DT-131 §3).
    if (newId.has(n.region!)) node.region = newId.get(n.region!);
    else delete node.region;
    if (node.panel) {
      node.panel = { ...node.panel, x: node.panel.x + panelDx, y: node.panel.y + panelDy };
      node.panel = withPage(node, pageOfCopy(g, n, newId)).panel!;
      // A free label keeps its text: only a control's label is numbered to stay unique.
      if (node.label?.text !== undefined && !isFreeLabel(node)) {
        node.label = { ...node.label, text: etiquetaLibre(labelled, baseLabel(node.label.text)) };
        labelled = { ...labelled, nodos: [...labelled.nodos, node] };
      }
    }
    return node;
  });
  relinkPastedNodes(fragment.nodes, pastedNodes);
  const shiftBends = (bends: number[] | undefined) => bends?.map((value, i) => value + (i % 2 === 0 ? dx : dy));
  const pastedWires = fragment.wires.map((c) => {
    // A copied wire has both its ends on copied nodes (`copyFragment`).
    const wire = { ...structuredClone(c), id: `c${next++}`, de: { ...c.de, nodo: newId.get(c.de.nodo!) }, a: { ...c.a, nodo: newId.get(c.a.nodo!) } } as Wire;
    if (c.codos) wire.codos = shiftBends(c.codos);
    return wire;
  });
  return {
    g: { ...g, nodos: [...g.nodos, ...pastedNodes], cables: [...g.cables, ...pastedWires], siguiente: next },
    ids: fragment.nodes.filter(isTop).map((n) => newId.get(n.id)!),
  };
}

/**
 * The page of the copy of `original` (DT-188): of the copy of its Tab Control when that is copied too, and its own when the
 * original is still there. Pasted in another OVI, it is on the panel itself.
 */
function pageOfCopy(g: Graph, original: DiagramNode, newId: ReadonlyMap<NodeId, NodeId>): PagePlace | undefined {
  const page = pagePlaceOf(original);
  if (!page) return undefined;
  const copiedTab = newId.get(page.tab);
  if (copiedTab !== undefined) return { ...page, tab: copiedTab };
  const isStillThere = g.nodos.some((node) => node.id === original.id && node.tipo === original.tipo && pagePlaceOf(node)?.tab === page.tab);
  return isStillThere ? page : undefined;
}

/** The blocks linked to a panel control by its node name: the Property Node and the control reference (DT-072), and the Invoke Node (DT-184). */
const LINKED_BLOCKS = new Set([PROPERTY_NODE, "control-reference", INVOKE_NODE]);

/**
 * A Property Node, an Invoke Node or a control reference is linked to its control by the control's node name (DT-072 §1, §2), and a
 * pasted node gets a new name: a node pasted with its control follows the copy of the control; pasted alone, it stays
 * linked to the original (unverified: LabVIEW's paste into another VI was not measured).
 */
function relinkPastedNodes(originals: DiagramNode[], pasted: DiagramNode[]): void {
  const newName = new Map(originals.map((node, index) => [node.name, pasted[index]!.name]));
  for (const node of pasted) {
    const link = LINKED_BLOCKS.has(node.tipo) ? node.config?.link : undefined;
    if (typeof link === "string" && newName.has(link)) node.config!.link = newName.get(link);
    // An Event Structure's events call their controls by name too (DT-146).
    for (const event of node.tipo === EVENT_STRUCTURE ? eventFrames(node).flatMap(handledEvents) : []) {
      const control = eventControl(event);
      if (control !== null && newName.get(control) !== undefined) event.source = newName.get(control)!;
    }
  }
}

/** "Numeric 2" → "Numeric": the label a copy is numbered from. */
const baseLabel = (text: string): string => text.replace(/ \d+$/, "");
