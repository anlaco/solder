// The right-click menus of a Map and a Set on the Front Panel (DT-179), as measured in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-31-collections-panel.md §6): the frame's, and those of a place that holds a number or a string. The menu of
// a place of any other type was not measured: the frame's opens there. The rows come from the inventory.

import { setCurrentValue } from "../../../core/model/control-values.ts";
import type { DiagramNode, Graph, NodeId } from "../../../core/model/graph-shapes.ts";
import { NUMERICOS, POR_ABREVIATURA, esEnum, esNumerico, isMap } from "../../../core/model/types.ts";
import type { DataType, NumericType } from "../../../core/model/types.ts";
import { isCollectionObject, typeInPlace, typeOf, typedCollection } from "../common/collection-typing.ts";
import type { CollectionPlace } from "../common/collection-typing.ts";
import { shownOf } from "./collection-panel.ts";

export const COLLECTION_MENU = "context.collection-control";
const NUMERIC_PLACE_MENU = "context.collection-element";
const STRING_PLACE_MENU = "context.collection-element-string";
const MENUS = new Set([COLLECTION_MENU, NUMERIC_PLACE_MENU, STRING_PLACE_MENU]);
export const isCollectionMenu = (root: string | undefined): boolean => root !== undefined && MENUS.has(root);

interface PanelState {
  g: Graph;
  menu: { raiz: string; nodo: NodeId; place?: CollectionPlace } | null;
  valores?: Record<NodeId, unknown>;
}

const isNumber = (type: DataType | undefined): type is NumericType => type !== undefined && esNumerico(type) && !esEnum(type);

/** The menu of the Map or the Set `node`, or of its `place` when the click was there; null for any other object. */
export function panelMenuRoot(node: DiagramNode, place?: CollectionPlace): string | null {
  if (!isCollectionObject(node)) return null;
  const held = place && typeInPlace(typeOf(node), place);
  return held === "string" ? STRING_PLACE_MENU : isNumber(held) ? NUMERIC_PLACE_MENU : COLLECTION_MENU;
}

/** The ticked rows, with the root's prefix: what is shown, which cannot be hidden yet, and a place's own settings. */
export function menuMarks(menu: PanelState["menu"], node: DiagramNode | undefined): string[] {
  if (!menu || !node || !isCollectionMenu(menu.raiz)) return [];
  const rows = (...names: string[]) => names.map((name) => `${menu.raiz}.${name}`);
  if (menu.raiz === STRING_PLACE_MENU) return rows("normal-display", "enable-wrapping");
  if (menu.raiz === NUMERIC_PLACE_MENU) {
    const held = menu.place && typeInPlace(typeOf(node), menu.place);
    return isNumber(held) ? rows(`representation.${NUMERICOS[held].abrev.toLowerCase()}`) : [];
  }
  const bar = shownOf(node).rows > 1 ? "visible-items.vertical-scrollbar" : "visible-items.horizontal-scrollbar";
  return rows("visible-items.label", "visible-items.size", bar, "visible-items.discriminator");
}

/** The rows a set has not and those a map has not, and how an indicator words two of them. */
export function menuVariants(root: string, node: DiagramNode) {
  const row = (name: string) => `${root}.${name}`;
  const notItsOwn = isMap(typeOf(node)) ? ["data-operations.empty-set"] : ["data-operations.empty-map", "auto-arrange-key-value", "visible-items.discriminator"];
  const isIndicator = node.tipo.endsWith("-indicator");
  return {
    ocultos: new Set(root === COLLECTION_MENU ? notItsOwn.map(row) : []),
    rotulos: new Map(isIndicator ? [[row("change-to-indicator"), "Change to Control"], [row("advanced.hide-control"), "Hide Indicator"]] : []),
  };
}

const withoutShownValue = (values: Record<NodeId, unknown> | undefined, id: NodeId) => Object.fromEntries(Object.entries(values ?? {}).filter(([shown]) => shown !== id));

/** Empty Set or Empty Map, and the Representation of a place, which leaves the object empty as every change of its type; null for any other row. */
export function menuCommand<State extends PanelState>(d: State, id: string): State | null {
  if (!d.menu || !isCollectionMenu(d.menu.raiz)) return null;
  const { raiz, nodo, place } = d.menu;
  const changed = (g: Graph): State => ({ ...d, g, valores: withoutShownValue(d.valores, nodo), menu: null });
  if (id === `${raiz}.data-operations.empty-set` || id === `${raiz}.data-operations.empty-map`) return changed(setCurrentValue(d.g, nodo, []));
  const picked = id.startsWith(`${raiz}.representation.`) ? POR_ABREVIATURA[id.slice(id.lastIndexOf(".") + 1)] : undefined;
  if (!picked || !place) return null;
  const node = d.g.nodos.find((candidate) => candidate.id === nodo)!;
  return picked === typeInPlace(typeOf(node), place) ? { ...d, menu: null } : changed(typedCollection(d.g, nodo, place, picked));
}
