// The types of a function of one value over arrays and clusters (DT-155), as LabVIEW 2026 Q3 has them (labview-captures/reports/2026-12-25-time-and-compare.md): an array goes element by element
// with others of as many dimensions, a cluster field by field with others of as many fields, and what is neither is the same for all of them.

import { arrayOf, dimensionsOf, esArray, esCluster, esNumerico } from "./types.ts";
import { sharedName } from "./value-names.ts";
import type { ClusterType, DataType, ElementType } from "./types.ts";

/** The types of a function's terminals, in the order of the catalog; undefined is a terminal with no wire. */
export interface TerminalTypes {
  ins: (DataType | undefined)[];
  outs: (DataType | undefined)[];
}

/** The types of the function on values that are neither arrays nor clusters, or null when it does not take them. */
type OnValues = (types: (DataType | undefined)[]) => TerminalTypes | null;

export const isContainer = (type: DataType | undefined): boolean => esArray(type) || esCluster(type);

const elementOf = (type: DataType | undefined): DataType | undefined => (esArray(type) ? type.array : type);

/** The types of the function of values `onValues` with `types` wired, or null when they do not go together. */
export function liftedTypes(types: (DataType | undefined)[], onValues: OnValues): TerminalTypes | null {
  if (types.some(esArray)) return overArrays(types, onValues);
  if (types.some(esCluster)) return overClusters(types, onValues);
  return onValues(types);
}

function overArrays(types: (DataType | undefined)[], onValues: OnValues): TerminalTypes | null {
  const arrays = types.filter(esArray);
  const dimensions = dimensionsOf(arrays[0]);
  const isAlike = arrays.every((type) => dimensionsOf(type) === dimensions);
  // A cluster, or an array of them, goes with arrays of clusters and with no array of anything else.
  const hasClusters = types.some(esCluster) || arrays.some((type) => esCluster(type.array));
  const clustersFit = !hasClusters || arrays.every((type) => esCluster(type.array));
  if (!isAlike || !clustersFit) return null;
  const inside = liftedTypes(types.map(elementOf), onValues);
  const asArray = (type: DataType | undefined): DataType | undefined => type && arrayOf(type as ElementType, dimensions);
  return inside && { ins: inside.ins.map((type, input) => (esArray(types[input]) ? asArray(type) : type)), outs: inside.outs.map(asArray) };
}

function overClusters(types: (DataType | undefined)[], onValues: OnValues): TerminalTypes | null {
  const clusters = types.filter(esCluster);
  const [{ cluster: fields }] = clusters;
  if (clusters.some(({ cluster }) => cluster.length !== fields.length)) return null;
  const inside = fields.map((_, place) => liftedTypes(types.map((type) => (esCluster(type) ? type.cluster[place].type : type)), onValues));
  if (inside.length === 0 || !inside.every((types) => types !== null)) return null;
  const asCluster = (pick: (types: TerminalTypes) => DataType | undefined): DataType | undefined => {
    const own = inside.map(pick);
    return own.every((type) => type !== undefined) ? ({ cluster: fields.map((_, place) => ({ name: sharedName(clusters.map(({ cluster }) => cluster[place].name)), type: own[place] })) } as ClusterType) : undefined;
  };
  return {
    ins: types.map((type, input) => (esCluster(type) ? asCluster(({ ins }) => ins[input]) : inside[0].ins[input])),
    outs: inside[0].outs.map((_, output) => asCluster(({ outs }) => outs[output])),
  };
}

/** Whether two values are compared whole (Compare Aggregates): both arrays or both clusters, and alike all the way in but for the kind of their numbers. */
export function areComparedWhole(one: DataType | undefined, other: DataType | undefined): boolean {
  if (esArray(one) && esArray(other)) return dimensionsOf(one) === dimensionsOf(other) && areComparedWhole(one.array, other.array);
  if (esCluster(one) && esCluster(other)) return one.cluster.length === other.cluster.length && one.cluster.every((field, place) => areComparedWhole(field.type, other.cluster[place].type));
  return !isContainer(one) && !isContainer(other) && (one === other || (esNumerico(one) && esNumerico(other)));
}
