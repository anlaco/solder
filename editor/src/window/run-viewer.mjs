// A window as a viewer of its OVI's Run in the run service (DT-134 stage c): the Run lives in the run process, held
// there by the main process while the OVI is in memory, and each window, the Front Panel and the Block Diagram alike,
// attaches over a message port of its own. It speaks the run client's operations (DT-126 §8) as the messages of
// DT-113 §1 (core/runtime/run-service-port.mjs) and hears every event of the Run, whichever window pressed Run.
//
// What it hears besides the engine's own messages (core/runtime/run-service.mjs): `{ session }` first, the Run as it
// stands, which `snapshotMessages` turns into the engine's messages so a window opened in mid-Run takes it in as if it
// had seen it; `{ runStarted }`, every viewer into Run mode; `{ answered: id }`, another viewer answered.

/**
 * The messages that bring a window that attaches now to the Run of `session` (run-record.mjs `snapshot()`), in the
 * order the engine would have sent them. An OVI that is not running gives none: its windows already hold the values
 * of its last Run in its graph, as LabVIEW's VI in memory does.
 */
export function snapshotMessages(session) {
  if (!session?.running) return [];
  const messages = [{ runStarted: true, ...(session.continuous && { continuous: true }) }];
  if (Object.keys(session.values).length || Object.keys(session.series).length) messages.push({ escritos: session.values, series: session.series });
  if (session.properties.length) messages.push({ propiedades: session.properties });
  if (Object.keys(session.controls).length) messages.push({ controlesEscritos: session.controls });
  messages.push(...session.pending);
  if (session.locked) messages.push({ bloqueado: true });
  if (session.paused) messages.push({ debug: { paused: session.paused } });
  return messages;
}

/**
 * A viewer over `port` (a MessagePort, or anything with `postMessage`, `onmessage` and `close`): every message of the
 * Run reaches `onEvent(message)`, the snapshot already turned into messages. Gives the run client's operations.
 */
export function createRunViewer(port, onEvent) {
  const send = (message) => port.postMessage(message);
  port.onmessage = ({ data }) => {
    if (data?.session) return snapshotMessages(data.session).forEach(onEvent);
    onEvent(data);
  };
  return {
    /** Starts a Run: the run message of DT-113 §1 without `orden`; the service names the OVI, never the window. */
    run: (request) => send({ orden: "run", ...request }),
    raiseOperatorEvent: (operatorEvent) => send({ orden: "operator-event", operatorEvent }),
    writeControl: (node, value) => send({ orden: "control", nodo: node, valor: value }),
    answer: (id, value) => send({ orden: "respuesta", id, valor: value }),
    debugConfig: (config) => send({ orden: "debug-config", config }),
    debugPause: () => send({ orden: "debug-pause" }),
    debugResume: (mode) => send({ orden: "debug-resume", modo: mode }),
    /** Run Continuously pressed again: the round in progress is the last. */
    stopContinuing: () => send({ orden: "stop-continuing" }),
    abort: () => send({ orden: "abort" }),
    /** Detaches: the window lets go of its OVI, which the main process still holds while it is in memory. */
    close() {
      port.onmessage = null;
      port.close();
    },
  };
}
