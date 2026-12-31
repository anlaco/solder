// The default of a control that the module's data cannot hold as the panel shows it (DT-179): a map, a set or a variant with something inside,
// each a counted tree or block of the heap, and a path, a VISA resource name or a DAQ task, which are not laid out as the text shown. It is kept in the module as the flat bytes a panel
// would send, and read into a place of the node's own where it is needed.

import { isDaqTask } from "../model/daq-name.ts";
import { PATH, VARIANT, VISA_RESOURCE, dimensionsOf, esArray, esCluster, flattenArrayValue, inMemory, isCollection } from "../model/types.ts";
import { elementValueIn } from "../model/cluster-values.ts";
import { encodeFlatValue } from "../runtime/flat-value-codec.mjs";
import { heldValue } from "../runtime/variant-value.mjs";
import { unflattenFrom } from "./flat-values.ts";
import { clusterLayout } from "./wasm-types.ts";
import type { DataType } from "../model/types.ts";
import type { Value } from "../model/graph-shapes.ts";
import type { NodeEmission } from "./compiler-shapes.ts";
import type { Instruction } from "./wasm-encoder.ts";

/** Whether `value`, of the diagram's type `type`, has a map, a set or a variant that is not empty, a path, a resource name or a task, however deep. */
export function isKeptFlat(type: DataType | undefined, value: any): boolean {
  if (type === undefined || value === undefined || value === null) return false;
  if (type === PATH) return true;
  if (type === VISA_RESOURCE || isDaqTask(type)) return typeof value === "string" && value !== "";
  if (type === VARIANT) return value.type !== undefined || !!value.attributes?.length;
  if (isCollection(type)) return value.length > 0;
  if (esArray(type)) return flattenArrayValue(value, dimensionsOf(type), undefined).elements.some((element) => isKeptFlat(type.array, element));
  if (esCluster(type)) return type.cluster.some((field, index) => isKeptFlat(field.type, elementValueIn(value, index, field.name)));
  return false;
}

/** The instructions that leave `value`, one that `isKeptFlat`, in a place of `node`'s, and its address. `type` is the diagram's. */
export function flatDefault(node: Pick<NodeEmission, "cadena" | "bufer" | "celda" | "temporal">, type: DataType, value: Value): Instruction[] {
  const layout = inMemory(type);
  const bytes = node.cadena(encodeFlatValue(layout, heldValue(type, value)));
  const place = esCluster(layout) ? node.bufer(clusterLayout(layout).tam) : node.celda();
  return unflattenFrom(layout, bytes, place, node.temporal);
}
