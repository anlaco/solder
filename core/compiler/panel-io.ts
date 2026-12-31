// The top-level OVI's panel in shared memory (DT-063 §10): each indicator written into its record and each control read
// from its own, with the record's locks and counters (panel-memory.ts), so that the diagram never waits for the
// editor.

import { esCluster } from "../model/types.ts";
import { ins } from "./instructions.ts";
import { atomicLoad, atomicStore, copyValueTo, isByReference } from "./memory-ops.ts";
import { PANEL_RECORD } from "./panel-memory.ts";
import { callMemory } from "./runtime-functions.ts";
import { clusterLayout, valueTypeOf, wasmTypeOf } from "./wasm-types.ts";
import { isTab, pagesOf } from "../model/tab-control.ts";
import type { Catalog } from "../model/catalog-shapes.ts";
import type { DiagramNode, Value } from "../model/graph-shapes.ts";
import type { DataType } from "../model/types.ts";
import type { NodeEmission, Temporal } from "./compiler-shapes.ts";
import type { Instruction } from "./wasm-encoder.ts";

/**
 * A Boolean control's mechanical action: the one chosen or, when none is, its style's default (Stop, OK and Cancel come
 * with Latch When Released; checked in LabVIEW 2026 Q3, front-panel/boolean-menu-mechanical-action.png).
 */
export function mechanicalAction(catalog: Catalog, panelNode: DiagramNode): string | undefined {
  const byDefault = catalog.bloque(panelNode.tipo).config?.mechanical;
  if (!byDefault) return undefined;
  // The style comes from the file, so only the table's own properties count: a name of Object.prototype
  // is not a style, and its default is used instead (issue #12).
  const byStyle = byDefault["by-style"];
  const style = panelNode.config?.style;
  const styled: Value = byStyle && style !== undefined && Object.hasOwn(byStyle, style) ? byStyle[style] : undefined;
  // Mechanical actions are words ("latch-when-released"…): blocks.json and the file hold nothing else there.
  return (panelNode.config?.mechanical ?? styled ?? byDefault.value) as string | undefined;
}

/**
 * What the panel object `object` keeps of the `value` a diagram writes to it, by its terminal, a Local Variable or a Property
 * Node: a Tab Control, its last page when the value is past it (DT-188); any other object, the value.
 */
export function valueKeptBy(object: DiagramNode, value: Instruction[], temporal: Temporal): Instruction[] {
  if (!isTab(object)) return value;
  const [page, last] = [temporal("i32"), ins("i32.const", pagesOf(object).length - 1)];
  return [...value, ins("local.tee", page), last, ins("local.get", page), last, ins("i32.le_u"), ins("select")];
}

/**
 * An indicator of the top-level OVI written into its record of the panel (DT-063 §10): the diagram never
 * waits for the editor. A scalar is one atomic store, then its version goes up; a string, array or
 * cluster is copied into the record under the write lock, so the host never reads it half-written. A
 * chart (`historyLength`) writes into the next slot of its ring and counts the write. Returns the code,
 * which takes the value from `value`, into the record at `record` whose values take `slot` bytes each.
 */
export function writeIndicator(record: number, slot: number, type: DataType, value: Instruction[], temporal: Temporal, historyLength: number | null = null): Instruction[] {
  const at = (offset: number) => [ins("i32.const", record + offset)];
  const lock = (name: string) => [...at(PANEL_RECORD.lock), callMemory(name)];
  const countWrite = [...at(PANEL_RECORD.version), ins("i32.const", 1), ins("i32.atomic.rmw.add"), ins("drop")];
  // A chart's slot for this write: its count modulo the history; any other indicator has one.
  const slotAddress = historyLength
    ? [...at(PANEL_RECORD.version), ins("i32.atomic.load"), ins("i32.const", historyLength), ins("i32.rem_u"), ins("i32.const", slot), ins("i32.mul"), ins("i32.const", record + PANEL_RECORD.value), ins("i32.add")]
    : at(PANEL_RECORD.value);
  const held = temporal(isByReference(type) ? "i32" : valueTypeOf(type));
  const store = isByReference(type) ? copyValueTo(type, [ins("local.get", held)], slotAddress, temporal) : [...slotAddress, ins("local.get", held), ...atomicStore(wasmTypeOf(type))];
  // A scalar that is not a chart needs no lock: one atomic store is never seen half-written.
  const locked = historyLength || isByReference(type);
  return [...value, ins("local.set", held), ...(locked ? lock("write_lock") : []), ...store, ...countWrite, ...(locked ? lock("write_unlock") : [])];
}

/**
 * A control of the top-level OVI read from its record of the panel (DT-063 §10), where the host writes
 * what the editor sends. A scalar is one atomic load; a Latch is an atomic exchange that leaves FALSE, so
 * only one read sees TRUE, and it counts the release for the host to tell the editor. A string, array or
 * cluster is copied into the node's own buffer under the read lock, as a local variable copies its data. `type` is the
 * value's, the node's first output's unless said.
 */
export function readControl(node: NodeEmission, type: DataType = node.tOut(0)): Instruction[] {
  const record = node.controlRecord ?? 0;
  const at = (offset: number) => [ins("i32.const", record + offset)];
  if (!isByReference(type)) {
    if (!mechanicalAction(node.cat, node.nodo)?.startsWith("latch")) return [...at(PANEL_RECORD.value), ...atomicLoad(wasmTypeOf(type))];
    const pressed = node.temporal("i32");
    return [
      ...at(PANEL_RECORD.value), ins("i32.const", 0), ins("i32.atomic.rmw.xchg"), ins("local.tee", pressed),
      ins("if"), ...at(PANEL_RECORD.released), ins("i32.const", 1), ins("i32.atomic.rmw.add"), ins("drop"), ins("end"),
      ins("local.get", pressed),
    ];
  }
  const own = esCluster(type) ? node.bufer(clusterLayout(type).tam) : node.celda();
  const lock = (name: string) => [...at(PANEL_RECORD.lock), callMemory(name)];
  return [...lock("read_lock"), ...copyValueTo(type, at(PANEL_RECORD.value), [ins("i32.const", own)], node.temporal), ...lock("read_unlock"), ins("i32.const", own)];
}
