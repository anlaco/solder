// What a Run starts from, as addresses of the module's memory and bytes to put there (DT-145): prepared here, next to
// the compiler, whose layouts it knows, and written by a host that does not know what they mean. The JavaScript host
// (runtime.mjs) and the Rust one (native/solder-engine/src/run_host) start every Run from it; an application carries it
// in its folder.

import { startingIndicators } from "../compiler/panel-memory.ts";
import { SCHEDULER } from "../compiler/memory-map.ts";
import { HEADER } from "../compiler/scheduler-layout.ts";
import { PANEL_RECORD } from "../compiler/panel-memory.ts";
import { valuesBlock } from "./panel-inbox-writer.mjs";
import { panelStateStart } from "./panel-state.mjs";
import type { CompiledModule } from "../compiler/compiler.ts";
import type { NodeId } from "../model/graph-shapes.ts";

/** A word of the memory: its address and its value. */
export type StartWord = [address: number, value: number];
/** A string of the memory: its cell and its bytes. */
export type StartString = [cell: number, bytes: Uint8Array];

export interface RunStart {
  /** Written first: nothing seen by the outbox, and every object enabled, so that the values are taken. */
  wordsBefore: StartWord[];
  /** The controls' values and the shown values of the indicators the diagram reads, as blocks of the inbox. */
  controlValues: Uint8Array;
  indicatorValues: Uint8Array;
  /** The panel's state, and every clump starting afresh. */
  wordsAfter: StartWord[];
  strings: StartString[];
}

/** The words that are 0 when a diagram starts, at every round of Run Continuously too (DT-160): the parked clumps' frames and the first calls. */
export const clearedEachRound = ({ frames, firstCallFlags }: Pick<CompiledModule, "frames" | "firstCallFlags">): number[] => [...frames, ...firstCallFlags];

/** The start of a later round of Run Continuously: the memory the round before left holds the panel, its values and its state. */
export function createRoundStart(compiled: CompiledModule): RunStart {
  const nothing = new Uint8Array();
  return { wordsBefore: [], controlValues: nothing, indicatorValues: nothing, wordsAfter: clearedEachRound(compiled).map((address): StartWord => [address, 0]), strings: [] };
}

/** The state a window hands a Run (panel-state.mjs). */
export interface PanelStart {
  objects?: Record<NodeId, { visible?: boolean; disabled?: number; bounds?: { Width: number; Height: number } }>;
  keyFocus?: NodeId | null;
}

/**
 * The start of a Run of `compiled`: `values` are the controls', and an indicator's shown value where there is one
 * (DT-111 §2: LabVIEW does not reset an indicator the diagram reads); `panel` and `panelOpen` are the window's.
 */
export function createRunStart(compiled: CompiledModule, values: Record<NodeId, unknown>, { panel, panelOpen = false }: { panel?: PanelStart | undefined; panelOpen?: boolean } = {}): RunStart {
  const entries = [...compiled.indicadores, ...compiled.controles];
  const disabledOf = (nodo: NodeId) => panel?.objects?.[nodo]?.disabled ?? 0;
  const state = panelStateStart(compiled, panel, panelOpen);
  return {
    wordsBefore: [
      // The outbox reports what changed in this Run, from no write seen (DT-126 §6).
      ...entries.map((_, index): StartWord => [compiled.panelOutbox.seen + 4 * index, 0]),
      // An OVI kept in memory still has the last Run's count of writes to each indicator: left as it was, the outbox would
      // report that Run's values again, and a chart's points, which the window already has in its history.
      ...compiled.indicadores.map(({ record }): StartWord => [record + PANEL_RECORD.version, 0]),
      // A control the last Run left disabled still starts with its value (DT-127's amendment of 2026-12-09).
      ...entries.map(({ record }): StartWord => [record + PANEL_RECORD.disabled, 0]),
      // The first values raise no event, whatever the last Run left in the memory (DT-146); prepare_run opens them.
      [SCHEDULER + HEADER.eventsOpen, 0], [SCHEDULER + HEADER.panelLocks, 0],
      ...(compiled.panelOutbox.lockSeen === undefined ? [] : [[compiled.panelOutbox.lockSeen, 0] as StartWord]),
    ],
    controlValues: valuesBlock(compiled.controles, values),
    indicatorValues: valuesBlock(startingIndicators(compiled.indicadores).filter(({ nodo }) => nodo in values), values, startingIndicators(compiled.indicadores)),
    wordsAfter: [
      ...entries.map(({ nodo, record }): StartWord => [record + PANEL_RECORD.disabled, disabledOf(nodo)]),
      ...state.words,
      // A Run that was aborted left its parked clumps' frames behind; and a Feedback Node with its initializer on the
      // node initializes on the first call of each Run (DT-109).
      ...clearedEachRound(compiled).map((address): StartWord => [address, 0]),
    ],
    strings: state.strings,
  };
}
