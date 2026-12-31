// The values of the front-panel controls (DT-053). Each control has a default
// value, `config.value`, which is what the file saves, and a current value,
// `currentValue`, which typing into it or operating it changes and which the
// file never saves; without one, the current value is the default. The editor,
// the command line and the tests all start an OVI from the current values.

import { EMPTY_PATH } from "./paths.ts";
import { esArray } from "./types.ts";
import type { DiagramNode, Graph, NodeId, Value } from "./graph-shapes.ts";

/** The error cluster with no error: what an unwired `error in` carries. */
export const NO_ERROR = Object.freeze({ status: false, code: 0, source: "" });

/** Not A Refnum: what a refnum constant holds (DT-170), and a control refnum until a reference is passed to it (DT-072 §2). */
export const NOT_A_REFNUM = 0;

// A VISA resource name control holds its resource string (DT-066); a path control, a path (DT-067); a control refnum, a refnum; a DAQ name control, the text of its name (DT-076 §5).
/** The variant that holds nothing, which a variant control starts with (DT-147 §4). */
export const EMPTY_VARIANT: Value = { attributes: [] };

/** 1904-01-01 00:00:00 UTC, which a time stamp control starts with (DT-097). */
export const ZERO_TIME_STAMP: Value = Object.freeze({ seconds: 0n, fraction: 0n }) as unknown as Value;

const EMPTY_VALUE_BY_CONTROL: Record<string, Value> = { "str-control": "", "cluster-control": NO_ERROR, "arr-control": [], "map-control": [], "set-control": [], "visa-control": "", "path-control": EMPTY_PATH, "refnum-control": NOT_A_REFNUM, "daq-name-control": "", "variant-control": EMPTY_VARIANT, "time-stamp-control": ZERO_TIME_STAMP, "table-control": [] };

const CONTROL_TYPES = new Set(["control", "bool-control", "str-control", "cluster-control", "arr-control", "visa-control", "path-control", "refnum-control", "daq-name-control", "variant-control", "map-control", "set-control", "time-stamp-control", "listbox-control", "multicolumn-listbox-control", "table-control", "tab-control", "tree-control"]);

/** Is this node a control of the front panel? */
export const isControl = (node: DiagramNode): boolean => CONTROL_TYPES.has(node.tipo);

/** The value the control `node` saves: its default, or the empty value of its type when it has none. */
export const defaultValue = (node: DiagramNode): Value => node.config?.value ?? EMPTY_VALUE_BY_CONTROL[node.tipo] ?? (esArray(node.config?.type) ? [] : 0);

/** The value the control `node` holds now, and starts a Run with. */
export const startValue = (node: DiagramNode): Value => (hasCurrentValue(node) ? node.currentValue : defaultValue(node));

/** Has the panel object a current value apart from its default? */
export const hasCurrentValue = (node: DiagramNode): boolean => node.currentValue !== undefined;

/** The value a panel object holds now, as stored: its current value, or its default (`undefined` when it has none). */
export const currentValue = (node: DiagramNode): Value => (hasCurrentValue(node) ? node.currentValue : node.config?.value);

const changeNodes = (graph: Graph, shouldChange: (node: DiagramNode) => boolean, change: (node: DiagramNode) => DiagramNode): Graph => {
  const changed = graph.nodos.map((node) => (shouldChange(node) ? change(node) : node));
  return changed.every((node, index) => node === graph.nodos[index]) ? graph : { ...graph, nodos: changed };
};

const withoutCurrentValue = ({ currentValue, ...node }: DiagramNode): DiagramNode => node;

/** Typing into the panel object `id` or operating it: only its current value changes. */
export const setCurrentValue = (graph: Graph, id: NodeId, value: Value): Graph => changeNodes(graph, (node) => node.id === id, (node) => ({ ...node, currentValue: value }));

/**
 * Make Current Value(s) Default: the current value of each panel object in
 * `ids` (all of them when omitted) becomes its default, the one the file saves.
 */
export const makeCurrentValuesDefault = (graph: Graph, ids?: NodeId[]): Graph =>
  changeNodes(
    graph,
    (node) => hasCurrentValue(node) && (!ids || ids.includes(node.id)),
    (node) => withoutCurrentValue({ ...node, config: { ...node.config, value: node.currentValue } }),
  );

/** Reinitialize (Values) to Default: each panel object in `ids` (all of them when omitted) goes back to its default. */
export const reinitializeToDefault = (graph: Graph, ids?: NodeId[]): Graph =>
  changeNodes(graph, (node) => hasCurrentValue(node) && (!ids || ids.includes(node.id)), withoutCurrentValue);
