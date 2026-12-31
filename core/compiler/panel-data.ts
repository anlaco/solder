// What the host needs to read and write a panel value that is not a scalar (DT-063 §10): a cluster's full layout, an
// array's element and dimensions, and whether a value is a DAQ task (DT-087 §7). The keys are read by the runtime.

import { isNamedCluster } from "../model/cluster-values.ts";
import { isDaqTask } from "../model/daq-name.ts";
import { PATH, dimensionsOf, esArray, esCluster, holdsVariant, isCollection } from "../model/types.ts";
import { arrayElement } from "./memory-ops.ts";
import { clusterLayout, wasmTypeOf } from "./wasm-types.ts";
import type { ArrayElement } from "./memory-ops.ts";
import type { ClusterLayout, LaidOutField } from "./wasm-types.ts";
import type { ClusterType, DataType } from "../model/types.ts";
import type { ValueType } from "./wasm-encoder.ts";

/** A cluster's layout as the host reads it: each field with its value type and, inside it, its own cluster or array. */
export interface FullClusterLayout extends Omit<ClusterLayout, "campos"> {
  byName: boolean;
  campos: FullField[];
}

/** A field of a FullClusterLayout. */
export interface FullField extends LaidOutField {
  wasm: ValueType | null;
  disposicion?: FullClusterLayout;
  array?: PanelData;
}

/** An array's element as the host reads it: how it is stored, its type, its layout when a cluster, a path's mark. */
export type PanelElement = ArrayElement & { tipo: DataType; disposicion?: FullClusterLayout; path?: true };

/** What the host needs to read and write a compound panel value: a cluster's layout, or an array's dimensions and element. */
export interface PanelData {
  disposicion?: FullClusterLayout;
  dims?: number;
  elemento?: PanelElement;
}

/** What the host needs to read and write a compound value of the panel: a cluster's layout or an array's element. */
export function panelData(t: DataType | undefined): PanelData {
  if (esCluster(t)) return { disposicion: fullClusterLayout(t) };
  if (esArray(t)) return { dims: dimensionsOf(t), elemento: { ...arrayElement(t.array), tipo: t.array, ...(esCluster(t.array) ? { disposicion: fullClusterLayout(t.array) } : {}) } };
  return {};
}

/** The panel data of a value of memory type `t` and logical type `logical`: an array of paths says so of its elements. */
export function panelDataOf(t: DataType | undefined, logical: DataType | undefined): PanelData {
  const data = panelData(t);
  return esArray(logical) && logical.array === PATH && data.elemento ? { ...data, elemento: { ...data.elemento, path: true } } : data;
}

/**
 * What the host needs to know of a DAQ task control or indicator (DT-087 §7): the editor holds a task on the panel as
 * its name alone, so the host writes a control's text as a task with no record (record 0) and reads an indicator's
 * name out of the task wire.
 */
export const taskPanelData = (logicalType: DataType | undefined): { task?: true } => (isDaqTask(logicalType) ? { task: true } : {});

/** Whether there is a map or a set in this type: the values inside are of the diagram's types (DT-179). */
const holdsCollection = (type: DataType): boolean => isCollection(type) || (esArray(type) && holdsCollection(type.array)) || (esCluster(type) && type.cluster.some((field) => holdsCollection(field.type)));

/** Whether there is a path in a cluster of this type, however deep. */
const holdsPathInCluster = (type: DataType): boolean =>
  esCluster(type) ? type.cluster.some((field) => field.type === PATH || (esArray(field.type) && field.type.array === PATH) || holdsPathInCluster(field.type)) : esArray(type) && holdsPathInCluster(type.array);

/**
 * The type in the diagram of a value that the host has to take apart by it, since memory does not say what it is: one that holds a
 * variant, itself or inside (DT-147 §4), or a path in a cluster.
 */
export const takenApartData = (logicalType: DataType | undefined): { takenApartAs?: DataType } =>
  logicalType !== undefined && (holdsVariant(logicalType) || holdsPathInCluster(logicalType) || holdsCollection(logicalType)) ? { takenApartAs: logicalType } : {};

/** A cluster's layout with those of the clusters inside it, so that the host reads and writes it. */
export function fullClusterLayout(t: ClusterType): FullClusterLayout {
  const d = clusterLayout(t);
  // A field that is an array carries what the host needs to read it (its element and dimensions).
  // The host reads one of Solder's own clusters as a record by name, and any other as a list (cluster-values.ts).
  return { ...d, byName: isNamedCluster(t), campos: d.campos.map((c) => ({ ...c, wasm: wasmTypeOf(c.tipo), ...(esCluster(c.tipo) ? { disposicion: fullClusterLayout(c.tipo) } : {}), ...(esArray(c.tipo) ? { array: panelData(c.tipo) } : {}) })) };
}
