// What the compiler knows about kinds of node and type: which nodes take time and run alone in a clump, which panel
// objects are controls, which types it can carry on a wire, and the coercion between a DAQ task and a string.

import { DAQ_TASK_LAYOUT, isDaqTask } from "../model/daq-name.ts";
import { VARIANT, carriesUndefinedArray, dimensionsOf, esArray, esCluster, esNumerico, isCollection } from "../model/types.ts";
import { INVOKE_NODE } from "../model/invoke-node.ts";
import { MAKE_ASYNCHRONOUS_CALL } from "./asynchronous-calls.ts";
import { ins } from "./instructions.ts";
import { MAX_COMPILED_DIMENSIONS } from "./memory-ops.ts";
import { clusterLayout } from "./wasm-types.ts";
import type { DiagramNode } from "../model/graph-shapes.ts";
import type { DataType } from "../model/types.ts";
import type { Instruction } from "./wasm-encoder.ts";

/** The VISA functions (DT-066): each waits for an instrument, and a Run that has one needs the I/O. */
export const VISA_FUNCTIONS = new Set(["visa-open", "visa-write", "visa-read", "visa-close"]);
/** The file functions (DT-067): each waits for the disk, served by the same I/O as VISA. */
export const FILE_FUNCTIONS = new Set(["open-create-replace-file", "close-file", "write-to-text-file", "read-from-text-file", "get-file-size", "delete", "write-delimited-spreadsheet-vi", "read-delimited-spreadsheet-vi", "file-dialog"]);
/** The functions that wait for a notification (DT-170). */
export const NOTIFIER_WAITS = ["wait-on-notification", "wait-on-notification-with-notifier-history", "wait-on-notification-from-multiple", "wait-on-notification-from-multiple-with-notifier-history"] as const;
/** The nodes that take time: each runs in its own clump and yields while it waits. */
export const LARGOS = new Set(["wait-ms", "wait-until-next-ms-multiple", "time-delay", "simple-error-handler", "general-error-handler", "one-button-dialog", "two-button-dialog", "property-node", "call-library", "global-variable", ...VISA_FUNCTIONS, ...FILE_FUNCTIONS, "enqueue-element", "enqueue-element-at-opposite-end", "dequeue-element", "preview-queue-element", ...NOTIFIER_WAITS, "wait-on-occurrence", "call-by-reference", "wait-on-asynchronous-call", INVOKE_NODE, MAKE_ASYNCHRONOUS_CALL]);


export const PANEL_CONTROLS = ["control", "bool-control", "str-control", "cluster-control", "arr-control", "visa-control", "path-control", "refnum-control", "daq-name-control", "variant-control", "map-control", "set-control", "time-stamp-control", "listbox-control", "multicolumn-listbox-control", "table-control", "tab-control", "tree-control"];

/**
 * The panel objects whose value the editor holds as a VISA resource name's text alone (DT-066): the runtime
 * gives it a session of 0, which the first VISA function that uses it opens from the name.
 */
export const RESOURCE_NAME_PANEL_OBJECTS = new Set(["visa-control", "visa-indicator"]);

/**
 * Los tipos que el compilador sabe llevar hoy por un cable: numéricos,
 * booleanos, cadenas, clusters de ellos y arrays de una o dos dimensiones de ellos.
 */
export const escalar = (t: DataType | undefined): boolean =>
  t === "boolean" || t === "string" || t === VARIANT || (isCollection(t) && !carriesUndefinedArray(t)) || esNumerico(t) || (esCluster(t) && t.cluster.every((f) => escalar(f.type))) || (esArray(t) && dimensionsOf(t) <= MAX_COMPILED_DIMENSIONS && escalar(t.array));

/** The text of the label of a panel object, which a variant of its value keeps (DT-147): its name, unless its label says another. */
export const labelTextOf = (object: DiagramNode): string => object.label?.text ?? object.name ?? "";

/** Where a task's name lies in its memory (DT-087 §7). */
export function daqTaskNameOffset(): number {
  const name = clusterLayout(DAQ_TASK_LAYOUT).campos.find((field) => field.nombre === "name");
  if (!name) throw new Error("A DAQ task's layout has no name field.");
  return name.off;
}

/**
 * The coercion dot between a DAQ task and a string (measured, reports/2026-11-06-daqmx-types.md), or null for any other
 * pair: a task gives its name, the string field of its cluster. A string into a task, which LabVIEW looks up among the
 * tasks saved in MAX, is not built: no terminal takes a task yet but the DAQ plugin's.
 */
export function daqTaskCoercion(from: DataType | undefined, to: DataType | undefined, read: Instruction[]): Instruction[] | null {
  if (isDaqTask(from) && to === "string") return [...read, ins("i32.const", daqTaskNameOffset()), ins("i32.add")];
  if (from === "string" && isDaqTask(to)) throw new Error("A string wired to a DAQ task cannot run yet: Solder has no saved tasks to look it up in.");
  return null;
}

/** The nodes that show an error themselves: automatic error handling leaves theirs alone. */
export const ERROR_HANDLERS = new Set(["simple-error-handler", "general-error-handler"]);
