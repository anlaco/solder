// The record of one OVI's Run in the run service (DT-134): what a viewer that attaches after the Run began needs to
// show the same Run as the viewers that saw it from the start (DT-134 §2: File ▸ Open of a running OVI shows its
// running panel, as LabVIEW does, labview-captures/reports/2026-12-18-window-close-labview-2.md). It is kept from the
// messages the engine sends (DT-113 §1, their list in editor/src/window/run-worker.mjs) and outlives the Run, as a VI
// in memory keeps its indicators' last values and its charts' history when it stops and when it runs again (the
// editor's charts keep theirs across Runs, labview-captures/graphs/REPORT.md §4).

/**
 * The most writes kept of one Waveform Chart. A chart's history holds 1024 points unless its OVI says otherwise
 * (chart-history-dialog.mjs), and the record does not know that length, so it keeps as much as the run worker buffers
 * between two messages (run-worker.mjs MAX_BUFFERED_CHART_WRITES) and the window keeps its own history's length.
 */
export const MAX_RECORDED_CHART_WRITES = 100000;

/** The kinds of message that wait for one answer, each under its own field, with an `id` (run-worker.mjs). */
const QUESTION_FIELDS = ["dialogo", "archivo", "panel"];

/** The question a message asks, as `{ id, message }`, or `null` when it asks none. */
function questionIn(message) {
  const field = QUESTION_FIELDS.find((name) => message[name]);
  return field ? { id: message[field].id, message } : null;
}

/** Appends `writes` to the series of one chart, keeping only the newest `MAX_RECORDED_CHART_WRITES`. */
function appendBounded(series, writes) {
  series.push(...writes);
  if (series.length > MAX_RECORDED_CHART_WRITES) series.splice(0, series.length - MAX_RECORDED_CHART_WRITES);
}

/** An empty record: an OVI that has not run since it entered memory. */
export function createRunRecord() {
  let running = false;
  const values = {};
  const controls = {};
  /** The newest value of each property a Property Node changed, by "node property", in the order of their last writes. */
  const properties = new Map();
  const series = {};
  /** The questions that wait for an answer, by id, in the order they were asked. */
  let pending = new Map();
  /** Where the debugger holds the OVI (the `paused` of a `debug` message), or `null`. */
  let paused = null;
  /** Whether an event of an Event Structure holds the panel locked (DT-146). */
  let locked = false;
  /** Whether it is run continuously (run-service.mjs). */
  let continuous = false;

  const noteProperties = (changes) => {
    for (const change of changes) {
      const key = `${change.nodo} ${change.property}`;
      properties.delete(key);
      properties.set(key, change);
    }
  };

  const noteSeries = (writesByChart) => {
    for (const [chart, writes] of Object.entries(writesByChart)) appendBounded((series[chart] ??= []), writes);
  };

  const noteDebug = (debug) => {
    if (debug.paused) paused = debug.paused;
    if (debug.resumed) paused = null;
  };

  return {
    /** A Run begins with `startValues`, the controls' values it was given (the run message's `valores`). */
    start(startValues = {}) {
      running = true;
      Object.assign(controls, startValues);
      pending = new Map();
      paused = null;
      locked = false;
    },
    /** Takes in one message the engine sent. */
    note(message) {
      if (message.escritos) Object.assign(values, message.escritos);
      if (message.series) noteSeries(message.series);
      if (message.propiedades) noteProperties(message.propiedades);
      if (message.controlesEscritos) Object.assign(controls, message.controlesEscritos);
      // A Latch that was read goes back to FALSE (run-worker.mjs `soltar`).
      if (message.soltar) controls[message.soltar] = false;
      if (message.bloqueado !== undefined) locked = message.bloqueado;
      if (message.debug) noteDebug(message.debug);
      const question = questionIn(message);
      if (question) pending.set(question.id, question.message);
      // Abort OVI took it back (DT-189).
      if (message.questionClosed !== undefined) pending.delete(message.questionClosed);
      if (message.fin) {
        // An ended Run waits for nothing: the run worker answers every question of an aborted Run itself.
        running = false;
        pending = new Map();
        paused = null;
        locked = false;
        continuous = false;
      }
    },
    /** A control a viewer changed while the OVI runs. */
    controlWritten(node, value) {
      controls[node] = value;
    },
    /** Whether the question `id` still waits for its answer. */
    isPending: (id) => pending.has(id),
    /** The question `id` was answered: no viewer is asked it again. */
    answered(id) {
      pending.delete(id);
    },
    set continuous(value) {
      continuous = value;
    },
    get running() {
      return running;
    },
    /** What a viewer that attaches now needs, as plain data a port can carry. */
    snapshot() {
      return {
        running,
        values: { ...values },
        controls: { ...controls },
        properties: [...properties.values()],
        series: Object.fromEntries(Object.entries(series).map(([chart, writes]) => [chart, [...writes]])),
        pending: [...pending.values()],
        paused,
        locked,
        continuous,
      };
    },
  };
}
