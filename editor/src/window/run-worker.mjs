// The worker where an OVI runs (DT-039, decision 3; DT-040): off the page's thread, so
// that the interface does not freeze while the OVI works.
//
// It receives:
//   { orden: "run", clave, compilado, valores, separador, charts, poolPorts, depuracion?, estadoPanel? }
//        the key of the top-level OVI (its path), the module, the value of the controls, the decimal
//        separator of the system, the ids of the Waveform Charts and one port to each thread of the
//        window's pool (DT-063 §11): this worker coordinates the Run and the pool runs its clumps. `compilado` carries `debugFlag`
//        and `debugNodes` (DT-047). `depuracion` is `{ plan, config, stepFirst }` when the page wants
//        the debugger of this Run: the plan of the diagram (debug-plan.mjs), what it wants now
//        (debug-controller.mjs `configure`) and whether to stop before the first node (Start Single Stepping).
//        `ioPort`, when the OVI talks to instruments, is this Run's port to the editor's I/O process (DT-065 §3).
//   { orden: "control", nodo, valor }      a control changed while the OVI runs
//        `continuous` asks for Run Continuously: the diagram runs again and again until "stop-continuing", an Abort or an error (DT-160).
//   { orden: "stop-continuing" }           Run Continuously's button, pressed again: the round in progress is the last
//   { orden: "abort" }                     Abort
//   { orden: "respuesta", id, valor }      what the user answered to a dialog: "continuar" or "parar" in the one of
//                                          automatic error handling, nothing in the one of Simple Error Handler
//   { orden: "debug-config", config }      Highlight Execution, Retain Wire Values, probes and breakpoints changed
//   { orden: "debug-pause" }               the Pause button of an OVI that runs
//   { orden: "debug-resume", modo }        Continue ("continue"), Step Into ("into"), Step Over ("over") or Step Out ("out")
//   { orden: "io-exited" }                 the I/O process ended: what the Run waits for from an instrument fails
// It sends:
//   { escritos: { nodo: valor }, series: { nodo: [valor…] }, propiedades: [{ nodo, property, value }…],
//     controlesEscritos: { nodo: valor } }  what reaches the panel, live: the indicators' last values; a Waveform
//                                          Chart's every write, in order (`series`); the newest value of each property
//                                          a Property Node changed, in the order of their last writes (DT-127 §1, §2);
//                                          the last Value a Property Node wrote to each control
//   { soltar: nodo }                       a Latch that was read, back to FALSE
//   { dialogo: { id, pregunta, status, code, source } }   an error dialog waiting for an answer (DT-043):
//                                          "error-automatico" (Continue or Stop) or "dialogo-error" (OK)
//   { questionClosed: id }   that question is taken back (DT-189): its dialog closes, unanswered
//   { dialogo: { id, pregunta: "button-dialog", message, buttons } }   a message with buttons (DT-176), answered with the
//                                          place of the one pressed
//   { debug: { ran: nodo, pace, values: [{ node, port, value, at }] } }   a node ran: the values of its outputs and,
//                                          with Highlight Execution, how long the worker holds the OVI to show it (ms)
//   { debug: { paused: { node, kind, phase?, wire?, container, name } } }   the OVI stopped (kind: "before", "at", "wire",
//                                          "frame" of a structure with its phase, or "diagram" at the end)
//   { debug: { resumed: true } }           the OVI goes on
//   { fin: true, error?, abortado? }       the OVI has finished
//
// The runtime passes over the panel's memory at the end of each turn of the scheduler, before a
// dialog and when the OVI finishes (DT-063 §10), and what it reports is sent then: a loop that writes
// thousands of times a second does not flood the page, and the panel shows the last value, as
// LabVIEW does. A Waveform Chart is not like that: each write is a point of its history, so every one
// its history still holds is sent.

import { createDebugController } from "../debugging/debug-controller.mjs";
import { ejecutar } from "../../../core/runtime/runtime.mjs";
import { createControlInbox } from "../../../core/runtime/panel-inbox-writer.mjs";
import { createIoClient } from "../../../core/runtime/io-protocol.mjs";
import { DIALOG_CLOSED } from "../../../core/runtime/user-questions.ts";
import { BUTTON_DIALOG } from "../run-error-dialog/button-dialog-view.ts";

/**
 * What each top-level OVI and its subOVIs keep from one Run to the next, by the key of the OVI
 * (DT-045): a functional global keeps counting while the hierarchy stays loaded. The core
 * discards it by itself when the compiled module changes.
 */
const statesByOVI = new Map();

/** What the window writes to the controls during the Run, carried into the module's inbox (DT-127 §5). */
let controlInbox = null;
let parar = null;
/** Whether another round follows the one in progress (Run Continuously, DT-160). */
let continuous = false;
let pendientes = {};
/** What was written to each Waveform Chart since the last message, in order. */
let pendingChartWrites = {};
/**
 * The newest value of each property a Property Node changed since the last message, by object and property: a viewer
 * shows the newest state, never queues every write (DT-127 §2), so a loop writing Visible each turn cannot flood it.
 */
let pendingPanelChanges = new Map();
/** The last Value a Property Node wrote to each control since the last message, for the same reason. */
let pendingControlWrites = {};

/** Keeps `change` as the newest of its object and property, placed after the changes written before it. */
function notePanelChange(change) {
  const key = `${change.nodo}\u0000${change.property}`;
  pendingPanelChanges.delete(key);
  pendingPanelChanges.set(key, change);
}
/** The ids of the Waveform Charts of the OVI that runs. */
let chartNodeIds = new Set();
/** The most that is kept of a chart between two messages: its history (1024 points by default) cannot use more than the last ones. */
const MAX_BUFFERED_CHART_WRITES = 100000;
/** Solder's VISA for the Run in progress, through its port to the I/O process (io-protocol.mjs), or `null`. */
let instrumentIo = null;
/** The debugger of the Run in progress (debug-controller.mjs), or `null`. */
let debugController = null;
/** Los diálogos que esperan al usuario: su id y cómo seguir. */
const respuestas = new Map();
let siguiente = 0;

/** Shows a dialog in the page and waits for its answer; what was written so far goes first, for the panel to show it. */
function askInDialog(question, takenBack) {
  vaciar();
  return new Promise((answer) => {
    const id = ++siguiente;
    respuestas.set(id, answer);
    // Abort OVI stopped who asks (DT-189): nobody waits for the answer, and the dialog goes.
    takenBack?.addEventListener("abort", () => respuestas.delete(id) && postMessage({ questionClosed: id }), { once: true });
    postMessage({ dialogo: { id, ...question } });
  });
}

const preguntar = (pregunta, { status, code, source, mensaje, conStop, conEnlace }, takenBack) => askInDialog({ pregunta, status, code, source, mensaje, conStop, conEnlace }, takenBack);

/** The place of the button pressed; an Abort closes the dialog. */
async function askForButton({ message, buttons }, takenBack) {
  const answer = await askInDialog({ pregunta: BUTTON_DIALOG, message, buttons }, takenBack);
  return typeof answer === "number" ? answer : DIALOG_CLOSED;
}

/** What Abort answers every waiting dialog with. */
const ABORTED = "parar";

/**
 * Asks the window for a file dialog or a confirmation of the Run (DT-067, amendment of 2026-10-29), `kind`
 * "choose-file", "confirm" or "file-dialog", and waits for its answer. What was written so far goes first, as for the
 * error dialogs.
 */
function askWindow(kind, request) {
  vaciar();
  return new Promise((answer) => {
    const id = ++siguiente;
    respuestas.set(id, answer);
    postMessage({ archivo: { id, kind, request } });
  });
}

/** The Run's `dialogs` host (core/runtime/file-dialogs.mjs): an Abort answers Cancel. */
const windowDialogs = {
  chooseFile: async (request) => {
    const chosen = await askWindow("choose-file", request);
    return typeof chosen === "string" && chosen !== ABORTED ? chosen : null;
  },
  confirm: async (question) => (await askWindow("confirm", question)) === true,
  fileDialog: async (request) => {
    const answer = await askWindow("file-dialog", request);
    return answer && typeof answer === "object" ? answer : null;
  },
};

/** Notes a write to a chart, without keeping more than any history can hold. */
function noteChartWrite(nodo, valor) {
  const serie = (pendingChartWrites[nodo] ??= []);
  serie.push(valor);
  if (serie.length > MAX_BUFFERED_CHART_WRITES) serie.splice(0, serie.length - MAX_BUFFERED_CHART_WRITES);
}

/** The debugger of a Run: what the page sent, wired to the messages of this worker. */
function startDebugger({ compilado, depuracion }) {
  const controller = createDebugController({
    debugNodes: compilado.debugNodes ?? [],
    plan: depuracion.plan,
    send: (message) => {
      // What the OVI wrote so far goes first, so that the panel and the diagram agree.
      vaciar();
      postMessage(message);
    },
  });
  controller.configure(depuracion.config);
  if (depuracion.stepFirst) controller.startStepping();
  return controller;
}

function vaciar() {
  const message = {
    ...(Object.keys(pendientes).length ? { escritos: pendientes } : {}),
    ...(Object.keys(pendingChartWrites).length ? { series: pendingChartWrites } : {}),
    ...(pendingPanelChanges.size ? { propiedades: [...pendingPanelChanges.values()] } : {}),
    ...(Object.keys(pendingControlWrites).length ? { controlesEscritos: pendingControlWrites } : {}),
  };
  if (!Object.keys(message).length) return;
  postMessage(message);
  pendientes = {};
  pendingChartWrites = {};
  pendingPanelChanges = new Map();
  pendingControlWrites = {};
}

/** The end of a round of Run Continuously, which the debugger may hold as it holds the end of a Run: whether another follows. */
async function endRound() {
  if (continuous && debugController) {
    debugController.flush();
    vaciar();
    await debugController.finishDiagram();
  }
  return continuous;
}

onmessage = async ({ data }) => {
  if (data.orden === "control") return void controlInbox?.write(data.nodo, data.valor);
  if (data.orden === "operator-event") return void controlInbox?.raise(data.operatorEvent);
  if (data.orden === "respuesta") {
    respuestas.get(data.id)?.(data.valor);
    return respuestas.delete(data.id);
  }
  if (data.orden === "debug-config") return debugController?.configure(data.config);
  if (data.orden === "debug-pause") return debugController?.requestPause();
  if (data.orden === "debug-resume") return debugController?.resume(data.modo);
  if (data.orden === "abort") {
    parar?.abort();
    debugController?.release();
    // Un diálogo abierto no puede dejar el OVI esperando: Abort lo contesta.
    for (const ok of respuestas.values()) ok(ABORTED);
    return respuestas.clear();
  }
  if (data.orden === "stop-continuing") return void (continuous = false);
  if (data.orden === "io-exited") return instrumentIo?.fail("The instrument I/O process stopped.");
  if (data.orden !== "run") return;
  controlInbox = createControlInbox();
  chartNodeIds = new Set(data.charts);
  parar = new AbortController();
  continuous = data.continuous === true;
  if (!statesByOVI.has(data.clave)) statesByOVI.set(data.clave, {});
  const opciones = {
    estado: statesByOVI.get(data.clave),
    inbox: controlInbox,
    senal: parar.signal,
    separador: data.separador,
    alErrorAutomatico: (e, takenBack) => preguntar("error-automatico", e, takenBack),
    alDialogoError: (e, takenBack) => preguntar("dialogo-error", e, takenBack),
    onButtonDialog: askForButton,
    alEscribir: (nodo, v) => {
      if (chartNodeIds.has(nodo)) noteChartWrite(nodo, v);
      else pendientes[nodo] = v;
    },
    alAcabarTurno: vaciar,
    alSoltar: (nodo) => postMessage({ soltar: nodo }),
    alEscribirControl: (nodo, valor) => (pendingControlWrites[nodo] = valor),
    panelOpen: true,
    estadoPanel: data.estadoPanel,
    alCambiarPanel: notePanelChange,
    onPanelLocked: (bloqueado) => postMessage({ bloqueado }),
    onMayClose: () => postMessage({ mayClose: true }),
    goesOn: continuous ? endRound : undefined,
    poolPorts: data.poolPorts,
    dialogs: windowDialogs,
  };
  // Solder's VISA, through this Run's port to the editor's I/O process (DT-065 §3).
  instrumentIo = data.ioPort ? createIoClient(data.ioPort) : null;
  if (instrumentIo) opciones.io = instrumentIo;
  debugController = data.depuracion ? startDebugger(data) : null;
  if (debugController) opciones.depurador = debugController.hooks;
  try {
    await ejecutar(data.compilado, { ...data.valores }, opciones);
    debugController?.flush();
    vaciar();
    await debugController?.finishDiagram();
    postMessage({ fin: true });
  } catch (e) {
    vaciar();
    postMessage(e.abortado ? { fin: true, abortado: true } : { fin: true, error: e.message });
  } finally {
    debugController?.flush();
    debugController?.release();
    debugController = null;
    controlInbox = null;
    parar = null;
    instrumentIo?.disconnect();
    instrumentIo = null;
  }
};
