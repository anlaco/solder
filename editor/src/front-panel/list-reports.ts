// What the operator of a running panel does to a list besides changing its value (DT-186): the first row and column shown. The Run keeps
// them, for a Property Node to read (core/compiler/panel-inbox.ts), so a window tells it as it tells a control's value.

import type { DiagramNode, NodeId, Value } from "../../../core/model/graph-shapes.ts";
import { isListPanelObject, listClassOf, listOperationKey, listProperties, listPropertyValue } from "../../../core/model/list-controls.ts";
import type { ListState } from "../../../core/model/list-controls.ts";

/** A property of a list that its operator changed, as the inbox takes it: under its list and its name. */
export interface ListOperation { nodo: string; value: Value }

const sameValue = (one: Value, other: Value) => JSON.stringify(one) === JSON.stringify(other);

/** What changed in the lists of the panel between `before` and `after`, two lists of its nodes. */
export function listOperations(before: readonly DiagramNode[], after: readonly DiagramNode[]): ListOperation[] {
  if (before === after) return [];
  const known = new Map<NodeId, DiagramNode>(before.map((node) => [node.id, node]));
  return after.filter((node) => isListPanelObject(node) && known.has(node.id) && known.get(node.id) !== node).flatMap((node) => {
    const valueIn = (of: DiagramNode, property: Parameters<typeof listPropertyValue>[0]) => listPropertyValue(property, of.config?.list as ListState | undefined);
    const operated = listProperties(listClassOf(node.tipo)!).filter(({ operated: byOperator, key }) => byOperator && key !== undefined);
    return operated.filter((property) => !sameValue(valueIn(node, property), valueIn(known.get(node.id)!, property))).map((property) => ({ nodo: listOperationKey(node.id, property.name), value: valueIn(node, property) }));
  });
}
