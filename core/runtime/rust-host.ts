// A Run on the Rust host (native/solder-engine/src/run_host, DT-145): here is only its caller's side in JavaScript. The
// addon runs the OVI on threads of its own and tells its events on this thread; what the bytes of the panel and the
// questions mean is read by the same code as on the JavaScript host.

import { bytesToText } from "../model/string-bytes.ts";
import { MAXIMUM_PAGES } from "../compiler/memory-map.ts";
import { createPanelReports } from "./panel-reports.ts";
import { createRoundStart, createRunStart } from "./run-start.ts";
import { abortedError } from "./scheduler.mjs";
import { DIALOG_CLOSED, askAboutError, askAboutFile, askWithButtons } from "./user-questions.ts";
import type { CompiledModule } from "../compiler/compiler.ts";
import type { NodeId } from "../model/graph-shapes.ts";
import type { PanelListeners } from "./panel-reports.ts";
import type { PanelStart, StartWord } from "./run-start.ts";
import { createOpenQuestions } from "./open-questions.ts";
import type { UserDialogs, FileDialogs } from "./user-questions.ts";

/** An event of the addon (native/solder-io-node/src/engine_run.rs `EngineRunEvent`). */
interface RunEvent {
  kind: "panel" | "applied" | "error-question" | "button-question" | "file-question" | "question-closed" | "done" | "aborted" | "deadlock" | "failed";
  bytes?: Uint8Array;
  message?: string;
  clumps?: string[];
  question?: number;
  numbers?: number[];
  texts?: Uint8Array[];
  prompt?: Uint8Array;
  start?: Uint8Array;
}

/** The addon's functions of a Run (engine_run.rs). */
interface RunAddon {
  engineRunStart(bytes: Uint8Array, start: object, onEvent: (event: RunEvent) => void): number;
  engineRunWrite(run: number, block: Uint8Array): void;
  engineRunAbort(run: number): void;
  engineRunAnswer(question: number, reply: { stop: boolean; aboutAFile: boolean; error: number; yes: boolean; text?: Uint8Array | undefined; button?: number | undefined }): void;
}

/** What an OVI keeps between Runs while it stays loaded (DT-045): the memory of its last one and the module it was. */
interface KeptState {
  bytes?: Uint8Array;
  memory?: Uint8Array;
}

/** Where the viewers' writes wait (panel-inbox-writer.mjs). */
interface ControlInbox {
  take(controls: CompiledModule["controles"], events: CompiledModule["operatorEvents"], operatedSlots?: CompiledModule["operatedSlots"]): Uint8Array | null;
  noteRefused(count: number): void;
  onWrite?: (() => void) | null;
}

/** The options of a Run this host takes (runtime.mjs `ejecutar`). */
export interface RustRunOptions extends PanelListeners, UserDialogs {
  threads: number;
  maximumPages?: number;
  windowsPaths: boolean;
  separador: string;
  inbox: ControlInbox;
  dialogs?: FileDialogs;
  estadoPanel?: PanelStart;
  panelOpen?: boolean;
  estado?: KeptState;
  /** A round of Run Continuously after the first (DT-160): it goes on from the memory in `estado`. */
  isLaterRound?: boolean;
  randomSeed?: bigint;
  senal?: AbortSignal;
  alAcabarTurno?: () => void;
}

/** How often what the viewers wrote is handed to the Run: a frame of the display, as the Run passes over its panel. */
const WRITES_EVERY_MS = 16;

const flat = (words: StartWord[]) => words.flat();
const sameBytes = (one: Uint8Array | undefined, other: Uint8Array) => !!one && one.length === other.length && one.every((byte, index) => byte === other[index]);

/** What the addon starts the Run from (`EngineRunStart`). */
function addonStart(compiled: CompiledModule, values: Record<NodeId, unknown>, options: RustRunOptions) {
  const start = options.isLaterRound ? createRoundStart(compiled) : createRunStart(compiled, values, { panel: options.estadoPanel, panelOpen: options.panelOpen ?? false });
  return {
    memoryPages: compiled.memoryPages, maximumPages: options.maximumPages ?? MAXIMUM_PAGES, outboxCell: compiled.panelOutbox.cell, inboxCell: compiled.panelInbox.cell,
    wordsBefore: flat(start.wordsBefore), controlValues: start.controlValues, indicatorValues: start.indicatorValues, wordsAfter: flat(start.wordsAfter),
    stringCells: start.strings.map(([cell]) => cell), strings: start.strings.map(([, bytes]) => bytes),
    globals: compiled.globalItems.map(({ globalKey, signature, slotCell }) => ({ global: globalKey, signature, slotCell })),
    clumpCounts: [compiled.clumps.length, ...compiled.planes.map((plan) => plan.length)],
    threads: options.threads, windowsPaths: options.windowsPaths, decimalSeparator: options.separador.codePointAt(0) ?? 0,
    randomSeed: options.randomSeed,
    formerMemory: options.estado && sameBytes(options.estado.bytes, compiled.bytes) ? options.estado.memory : undefined,
    keepMemory: !!options.estado,
    // The editor's engine session, so that it can be killed from outside (DT-114 §5).
    group: (globalThis as { solderEngineGroup?: number }).solderEngineGroup,
  };
}

/** Runs `compiled` on the Rust host of `addon`; resolves with what the indicators showed last, as `ejecutar` does. */
export function runOnRustHost(addon: RunAddon, compiled: CompiledModule, values: Record<NodeId, unknown>, options: RustRunOptions): Promise<Record<NodeId, unknown>> {
  const written: Record<NodeId, unknown> = {};
  const readPanel = createPanelReports(compiled, values, written, options);
  return new Promise((resolve, reject) => {
    let failure: unknown = null;
    const fail = (error: unknown) => {
      failure ??= error;
      addon.engineRunAbort(run);
    };
    const answer = (question: number, reply: { goesOn: boolean; error?: number; yes?: boolean; text?: Uint8Array | null; button?: number; aboutAFile: boolean }) =>
      addon.engineRunAnswer(question, { stop: !reply.goesOn, aboutAFile: reply.aboutAFile, error: reply.error ?? 0, yes: reply.yes ?? false, text: reply.text ?? undefined, button: reply.button });
    const questions = createOpenQuestions();
    const finish = (event: RunEvent) => {
      clearInterval(writes);
      options.inbox.onWrite = null;
      options.senal?.removeEventListener("abort", abort);
      if (options.estado) Object.assign(options.estado, { bytes: compiled.bytes, memory: event.bytes });
      options.alAcabarTurno?.();
      const error = failure ?? endingError(event);
      if (error) reject(error);
      else resolve(written);
    };
    const hear = (event: RunEvent) => {
      if (event.kind === "panel") {
        readPanel(event.bytes!);
        options.alAcabarTurno?.();
      } else if (event.kind === "applied") options.inbox.noteRefused(event.numbers![0]);
      else if (event.kind === "error-question") Promise.resolve(questions.ask(event.question!, (takenBack) => askAboutError(errorQuestion(event, compiled), options, takenBack), true)).then((goesOn) => answer(event.question!, { goesOn, aboutAFile: false })).catch(fail);
      else if (event.kind === "button-question") Promise.resolve(questions.ask(event.question!, (takenBack) => askWithButtons(buttonQuestion(event), options, takenBack), DIALOG_CLOSED)).then((button) => answer(event.question!, { goesOn: true, aboutAFile: false, button })).catch(fail);
      else if (event.kind === "file-question") askAboutFile(fileQuestion(event), options.dialogs).then((reply) => answer(event.question!, { goesOn: true, aboutAFile: true, ...reply })).catch(fail);
      // The host has answered it already, and drops what is answered here.
      else if (event.kind === "question-closed") questions.takeBack(event.question!);
      else finish(event);
    };
    const run = addon.engineRunStart(compiled.bytes, addonStart(compiled, values, options), (event) => {
      try {
        hear(event);
      } catch (error) {
        fail(error);
      }
    });
    const abort = () => addon.engineRunAbort(run);
    if (options.senal?.aborted) abort();
    else options.senal?.addEventListener("abort", abort, { once: true });
    const handOver = () => {
      const block = options.inbox.take(compiled.controles, compiled.operatorEvents, compiled.operatedSlots);
      if (block) addon.engineRunWrite(run, block);
    };
    const writes = setInterval(handOver, WRITES_EVERY_MS);
    // An event does not wait for the next frame (DT-146 §1); the Run keeps what its lock holds back.
    if (compiled.handlesEvents) options.inbox.onWrite = handOver;
  });
}

function errorQuestion({ numbers, texts }: RunEvent, compiled: CompiledModule) {
  const [automatic, dialogType, status, code, node] = numbers!;
  const [source, message] = texts!.map(bytesToText);
  return { automatic: automatic !== 0, dialogType, status: status !== 0, code, source, message, nodo: compiled.automaticos[node] };
}

function buttonQuestion({ texts }: RunEvent) {
  const [message, ...buttons] = texts!.map(bytesToText);
  return { message, buttons };
}

function fileQuestion({ numbers, texts, prompt, start }: RunEvent) {
  const [request, number, secondNumber, multiple] = numbers!;
  return { request, number, secondNumber, multiple: multiple !== 0, texts: texts!.map(bytesToText), prompt: prompt ? bytesToText(prompt) : null, start: bytesToText(start!) };
}

/** The error a Run that did not end well is rejected with, as `ejecutar` rejects on the JavaScript host. */
function endingError({ kind, message, clumps }: RunEvent): Error | null {
  if (kind === "done") return null;
  if (kind === "aborted") return abortedError();
  return Object.assign(new Error(message), kind === "deadlock" && { deadlock: clumps });
}
