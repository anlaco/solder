// The panel of a built application while its OVI runs (DT-145 §4): what it shows, what the Run says and what the user
// does to it. No window here: application-page.ts draws it and hands it the mouse and the keys. The drawing and the
// operating are the editor's own (editor/src/front-panel), so a panel is one thing in both.

import * as CV from "../../core/model/control-values.ts";
import { createPanelReports } from "../../core/runtime/panel-reports.ts";
import { listOperations } from "../../editor/src/front-panel/list-reports.ts";
import { operationsBlock, valuesBlock } from "../../core/runtime/panel-inbox-writer.mjs";
import { bytesToText } from "../../core/model/string-bytes.ts";
import { TO_RUN, TO_SCREEN, jsonBody, messageBytes, readMessage } from "../../core/runtime/panel-link.ts";
import { changesWhatIsShown } from "../../editor/src/front-panel/tab-panel.ts";
import * as P from "../../editor/src/front-panel/front-panel.mjs";
import * as GS from "../../editor/src/front-panel/graph-state.mjs";
import * as PO from "../../editor/src/front-panel/panel-operation.mjs";
import { CLOSE_OPERATION } from "../../editor/src/front-panel/close-question.mjs";
import { createOperatorEvents, pointerPlace } from "../../editor/src/front-panel/operator-events.mjs";
import { isVisible } from "../../editor/src/front-panel/panel-properties.mjs";
import { applyPanelChange } from "../../editor/src/window/panel-changes.mjs";
import { controlValues, sameValue } from "../../editor/src/window/run-values.mjs";
import type { PanelDocument } from "../build/panel-document.ts";
import type { ButtonQuestion, FileQuestion } from "../../core/runtime/user-questions.ts";

const PANEL_DOCUMENT_FORMAT = 1;

/** A question of the Run, its texts read. */
export type RunQuestion =
  | { question: number; error: { automatic: boolean; dialogType: number; status: boolean; code: number; source: string; message: string } }
  | { question: number; buttons: ButtonQuestion }
  | { question: number; file: FileQuestion };

export interface RunEnd {
  how: "done" | "aborted" | "failed";
  message?: string;
}

/** What a message from the Run asks the page to do. */
export type Reaction = { paint: "whole" | "changed" } | { question: RunQuestion } | { questionClosed: number } | { ended: RunEnd } | "close-asked" | null;

/** A key as the panel reads it. */
export type PressedKey = Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey"> & Partial<Pick<KeyboardEvent, "code" | "timeStamp">>;
interface Point {
  x: number;
  y: number;
}

const ALL_OF_IT = new Uint8Array([1]);
const WHAT_CHANGES = new Uint8Array([0]);

const textOf = (hexadecimal: string): string => bytesToText(Uint8Array.from(hexadecimal.match(/../g) ?? [], (pair) => Number.parseInt(pair, 16)));

/** A panel's graph as the drawing reads it: its objects, and a wire into each graph that says the type it receives. */
function graphOf({ nodes, graphTypes }: PanelDocument) {
  const wires = Object.keys(graphTypes).map((nodo) => ({ id: `into ${nodo}`, de: { nodo: "", puerto: "" }, a: { nodo, puerto: "value" } }));
  const types = { cables: new Map(Object.entries(graphTypes).map(([nodo, tipo]) => [`into ${nodo}`, { tipo, roto: false }])) };
  return { graph: { nodos: nodes, cables: wires, siguiente: 1 }, types };
}

/** The panel of `document`, drawn with `ctx` (`{ separador, medir, pathRules }`); `onLocked` hears when an event locks it, and `onMayClose` that the OVI lets the window close (DT-146). */
export function createApplicationPanel(document: PanelDocument, ctx: object, { onLocked = () => {}, onMayClose = () => {} }: { onLocked?: (locked: boolean) => void; onMayClose?: () => void } = {}) {
  if (document.format !== PANEL_DOCUMENT_FORMAT) throw new Error(`The panel has form ${document.format}, and this page reads form ${PANEL_DOCUMENT_FORMAT}.`);
  const { graph, types } = graphOf(document);
  const drawing = { cat: {}, glifos: {}, ...ctx };
  let state: any = P.inicial(graph as any);
  let pressed: any = null;
  /** The controls' values as the Run has them, to send only what the user changes. */
  let known: Record<string, unknown> = controlValues(graph as any);
  const locking = new Set(document.controls.filter(({ locksPanel }) => locksPanel).map(({ nodo }) => nodo));
  let tookLock = false;
  const toPaint = new Set<string>();
  let paintWhole = true;

  const setControl = (nodo: string, value: any) => {
    known[nodo] = value;
    state = { ...state, g: CV.setCurrentValue(state.g, nodo, value) };
    paintWhole = true;
  };
  const charts = new Set(document.indicators.filter(({ historyLength }) => historyLength).map(({ nodo }) => nodo));
  /** What one message brings: a chart's points are added together, since each time its whole history is copied. */
  let brought: { values: Record<string, unknown>; series: Record<string, unknown[]> } = { values: {}, series: {} };
  const showBrought = () => {
    const { values, series } = brought;
    brought = { values: {}, series: {} };
    [...Object.keys(values), ...Object.keys(series)].forEach((nodo) => toPaint.add(nodo));
    const withPoints = Object.entries(series).reduce((all: any, [nodo, points]) => {
      const node = state.g.nodos.find((candidate: any) => candidate.id === nodo);
      return GS.appendedToChart(all, nodo, points, GS.wireTypeOf(state.g, types as any, nodo), GS.graphSettings(node).historyLength);
    }, state.charts ?? {});
    state = { ...state, valores: { ...state.valores, ...values }, charts: withPoints };
  };
  const runState = {
    graph: () => state.g,
    runState: () => state.runProps,
    setGraph: (g: any) => void (state = { ...state, g }),
    setRunState: (runProps: any) => void (state = { ...state, runProps }),
  };
  const reports = createPanelReports({ indicadores: document.indicators, controles: document.controls, panelObjects: document.linkedObjects } as any, {}, {}, {
    alEscribir: (nodo, value) => void (charts.has(nodo) ? (brought.series[nodo] ??= []).push(value) : (brought.values[nodo] = value)),
    alEscribirControl: setControl,
    alSoltar: (nodo) => setControl(nodo, false),
    onPanelLocked: onLocked,
    onMayClose,
    alCambiarPanel: (change) => {
      applyPanelChange(change as any, runState);
      paintWhole = true;
    },
  });

  const operatorEvents = createOperatorEvents(document.operatorEvents.filter(({ asks }) => !asks));
  /** The user's mouse or keyboard did what these events say, which goes to the Run before what it does to a control. */
  const raised = (events: any[]): Uint8Array[] => {
    tookLock = !!operatorEvents.lock(events);
    return events.length ? [messageBytes(TO_RUN.WRITE, operationsBlock(events, document.controls, document.operatorEvents, document.operatedSlots))] : [];
  };
  const focus = () => (state.edicion ? pointerPlace({ id: state.edicion.nodo }, state.g.nodos).object : null);
  /** The user did something: the new state, and the messages that tell the Run of it. */
  const operated = (next: any, { cancels = false } = {}): Uint8Array[] => {
    if (next === state) return [];
    const retyped = cancels ? null : PO.typedControl(state, next);
    const ofLists = listOperations(state.g.nodos, next.g.nodos).filter(({ nodo }) => document.operatedSlots.some((slot) => slot.nodo === nodo));
    state = next;
    paintWhole = true;
    const values: Record<string, unknown> = controlValues(state.g);
    const changed = Object.keys(values).filter((nodo) => nodo === retyped || !sameValue(known[nodo], values[nodo]));
    tookLock ||= changed.some((nodo) => locking.has(nodo));
    known = values;
    const written = document.controls.filter(({ nodo }) => changed.includes(nodo));
    return [
      ...(ofLists.length ? [messageBytes(TO_RUN.WRITE, operationsBlock(ofLists, document.controls, document.operatorEvents, document.operatedSlots))] : []),
      ...(written.length ? [messageBytes(TO_RUN.WRITE, valuesBlock(written, values, document.controls))] : []),
    ];
  };

  return {
    /** What the page says first: `hello` is what the Run needs of this computer, and it wants the whole panel. */
    greeting: (hello: object): Uint8Array[] => [messageBytes(TO_RUN.HELLO, hello), messageBytes(TO_RUN.WANT, ALL_OF_IT)],
    /** What the page says once it has painted what it was given. */
    painted: (): Uint8Array => messageBytes(TO_RUN.WANT, WHAT_CHANGES),

    receive(message: Uint8Array): Reaction {
      const { kind, body } = readMessage(message);
      if (kind === TO_SCREEN.PANEL) {
        reports(body);
        showBrought();
        return { paint: paintWhole ? "whole" : "changed" };
      }
      if (kind === TO_SCREEN.QUESTION) return { question: readQuestion(jsonBody(body)) };
      if (kind === TO_SCREEN.QUESTION_CLOSED) return { questionClosed: jsonBody(body).question };
      if (kind === TO_SCREEN.ENDED) return { ended: jsonBody(body) };
      if (kind === TO_SCREEN.CLOSE_ASKED) return "close-asked";
      // Something a newer Run says, or its greeting.
      return null;
    },

    /** Whether a case of the OVI answers for the window, which locks the panel until it does. */
    answersForWindow: document.operatorEvents.some(({ asks, locksPanel }) => asks && locksPanel),
    /** The question to the Run, whether the window may close. */
    askToClose: (): Uint8Array[] => [messageBytes(TO_RUN.WRITE, operationsBlock([CLOSE_OPERATION], document.controls, document.operatorEvents, document.operatedSlots))],
    /** Whether the OVI hears the mouse and the keys, and a slow Mouse Move only the newest (panel-lock.mjs). */
    hearsOperator: operatorEvents.isWanted,
    moveLocks: operatorEvents.moveLocks,
    /** The mouse did something that changes no control: `over` is the panelTarget under it now. */
    mouse(kind: "move" | "press" | "release" | "wheel" | "leave", over: any, point: Point, event: MouseEvent): Uint8Array[] {
      const place = pointerPlace(over, state.g.nodos);
      return raised(kind === "leave" ? operatorEvents.leave() : operatorEvents[kind](place, point, event as any));
    },
    /** A key released, as an event. */
    keyUp: (event: KeyboardEvent): Uint8Array[] => raised(operatorEvents.key(event, focus())),

    /** Left pressed on `target`: with the browser's `event`, it is told as one too. */
    press: (target: any, point: Point, event?: MouseEvent): Uint8Array[] => {
      const told = raised(event ? operatorEvents.press(pointerPlace(target, state.g.nodos), point, event) : []);
      const { panel, pressed: held } = PO.pressWhileRunning(state, drawing, target, point, { shift: event?.shiftKey, ctrl: event?.ctrlKey || event?.metaKey, twice: (event?.detail ?? 0) >= 2 });
      pressed = held;
      return [...told, ...operated(panel)];
    },
    release: (over?: any, point?: Point, event?: MouseEvent): Uint8Array[] => {
      const told = raised(event && point ? operatorEvents.release(pointerPlace(over, state.g.nodos), point, event) : []);
      const held = pressed;
      pressed = null;
      return [...told, ...operated(PO.releaseWhileRunning(state, held))];
    },
    /** Whether the wheel over `target` goes through the rows of a list. */
    scrolls: (target: any): boolean => PO.wheelWhileRunning(state, target, 0) !== null,
    /** The wheel over a list, which goes through its rows; it is told as an event too. */
    wheel: (target: any, notches: number, point: Point, event: WheelEvent): Uint8Array[] => {
      const told = raised(operatorEvents.wheel(pointerPlace(target, state.g.nodos), point, event as any));
      return [...told, ...operated(PO.wheelWhileRunning(state, target, notches) ?? state)];
    },
    /** Whether a key is for the panel: something is being typed, or a list has the keys. */
    types: (key: PressedKey): boolean => PO.typeInPanel(state, key, { isRunning: true }) !== null,
    /** Null when the key is not for the panel. */
    type: (key: PressedKey, event?: KeyboardEvent): Uint8Array[] | null => {
      const typed = PO.typeInPanel(state, key, { isRunning: true });
      const told = raised(event ? operatorEvents.key(event, focus()) : []);
      if (typed) return [...told, ...operated(typed, { cancels: key.key === "Escape" })];
      return event ? told : null;
    },
    /** Whether the last thing done changed a control whose event locks the panel. */
    tookLock: (): boolean => tookLock,
    /** What was being typed is taken as it is: the window lost the focus. */
    confirm: (): Uint8Array[] => [...raised([]), ...operated(P.confirmar(state))],

    /** The whole panel's HTML, and nothing waits to be painted. */
    html(): string {
      paintWhole = false;
      toPaint.clear();
      return P.contenido(state, drawing, types as any);
    },
    /** The HTML of each object whose value changed since the last paint, or null when the whole panel has to be painted. */
    changedHtml(): [string, string][] | null {
      if (paintWhole || changesWhatIsShown(state.g, toPaint)) return null;
      const objects = [...toPaint].filter((nodo) => isVisible(state.runProps, nodo)).map((nodo): [string, string | null] => [nodo, P.objectHtml(state, drawing, nodo, types as any)]);
      toPaint.clear();
      return objects.filter((object): object is [string, string] => object[1] !== null);
    },
  };
}

function readQuestion({ question, error, buttons, file }: any): RunQuestion {
  if (error) return { question, error: { ...error, source: textOf(error.source), message: textOf(error.message) } };
  if (buttons) return { question, buttons: { message: textOf(buttons.message), buttons: buttons.buttons.map(textOf) } };
  return { question, file: { ...file, texts: file.texts.map(textOf), prompt: file.prompt === null ? null : textOf(file.prompt), start: textOf(file.start) } };
}
