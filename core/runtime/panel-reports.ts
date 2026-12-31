// What a Run tells its caller about the panel, read from the outbox's block (DT-126 §6), whichever host carried it.

import { readOutbox } from "./panel-outbox-reader.mjs";
import type { CompiledModule } from "../compiler/compiler.ts";
import type { PanelObjectEntry } from "../compiler/panel-registry.ts";
import type { NodeId } from "../model/graph-shapes.ts";

/** What the Run's caller hears about the panel (runtime.mjs `ejecutar`). */
export interface PanelListeners {
  alEscribir?: (nodo: NodeId, value: unknown) => void;
  alEscribirControl?: (nodo: NodeId, value: unknown) => void;
  alSoltar?: (nodo: NodeId) => void;
  /** An event locked the panel until its case ends, or its last case ended (DT-146 §5). */
  onPanelLocked?: (locked: boolean) => void;
  /** The operator asked to close the window, and the program let it. */
  onMayClose?: () => void;
  alCambiarPanel?: (change: { nodo: NodeId; property: string; value: unknown }) => void;
}

/** The value a panel shows for what `entry`'s object holds in memory: a resource name or a task shows its name. */
function shownValue(entry: PanelObjectEntry, value: any): unknown {
  if (entry.historyLength) return value;
  if (entry.resourceName) return value["resource name"];
  return entry.task ? value.name : value;
}

/**
 * Reads the outbox's blocks of a Run of `compiled`: each value goes to `listeners`, an indicator's last one is kept in
 * `written` and a control's in `values`. A control the diagram changed comes after the indicators: a Latch the diagram
 * read as TRUE went back to FALSE (checked in LabVIEW with the Stop button), and what a Local Variable or Value wrote
 * is kept as the control's value (LabVIEW's next Run reads it, reports/2026-11-28-local-variable-behavior.md Q1).
 */
export function createPanelReports(compiled: CompiledModule, values: Record<NodeId, unknown>, written: Record<NodeId, unknown>, listeners: PanelListeners): (outbox: Uint8Array) => void {
  const { indicadores, controles, panelObjects } = compiled;
  const entries = [...indicadores, ...controles];
  const report = (entry: PanelObjectEntry, value: unknown, index: number) => {
    const { nodo } = entry;
    const shown = shownValue(entry, value);
    if (index < indicadores.length) {
      written[nodo] = shown;
      listeners.alEscribir?.(nodo, shown);
      return;
    }
    values[nodo] = shown;
    // A Latch the diagram read is FALSE again; a TRUE is what a Property Node wrote to it.
    if (entry.mecanica?.startsWith("latch") && !value) listeners.alSoltar?.(nodo);
    else listeners.alEscribirControl?.(nodo, shown);
  };
  return (outbox) => readOutbox(outbox, entries, report, panelObjects as any, (change: any) => listeners.alCambiarPanel?.(change), (locked: boolean) => listeners.onPanelLocked?.(locked), () => listeners.onMayClose?.());
}
