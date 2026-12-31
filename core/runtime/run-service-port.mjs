// A holder of the run service (run-service.mjs, DT-134) served over one message port: a window, or later a remote
// viewer over a WebSocket, holds its OVI for as long as its port lives. The port speaks DT-113 §1's messages the way a
// window spoke them to its engine, plus `{ orden: "close" }`, and gets back what the service sends a viewer.
//
// The port's own end lets go too: a window that crashes or is closed without a word closes its port, and the OVI it
// held is let go of as if it had closed in order, so no Run is ever left without an owner (DT-134 §5).

/** What each message that comes in does to the holder; anything else is ignored, as a worker ignores it. */
const OPERATIONS = {
  // The key is the OVI's, given when the port was attached, never the message's own.
  run: (holder, { orden, clave, ...request }) => holder.run(request),
  control: (holder, { nodo, valor }) => holder.writeControl(nodo, valor),
  "operator-event": (holder, { operatorEvent }) => holder.raiseOperatorEvent(operatorEvent),
  respuesta: (holder, { id, valor }) => holder.answer(id, valor),
  "debug-config": (holder, { config }) => holder.debugConfig(config),
  "debug-pause": (holder) => holder.debugPause(),
  "debug-resume": (holder, { modo }) => holder.debugResume(modo),
  "stop-continuing": (holder) => holder.stopContinuing(),
  abort: (holder) => holder.abort(),
  close: (holder) => holder.close(),
};

/**
 * Holds the OVI `key` in `service` for `port`: `port.post(message)` sends to it, `port.onMessage(listener)` and
 * `port.onClose(listener)` are its two events. With `view` false the port does not view the Run: it is sent only
 * `{ running }` each time the OVI starts or stops running, as the main process holds every OVI in memory (DT-134 stage
 * c §1). Gives the holder.
 */
export function serveHolderOnPort(service, key, port, { view = true } = {}) {
  const post = (message) => port.post(message);
  const holder = service.open(key, view ? { onEvent: post } : { onRunning: (running) => post({ running }) });
  port.onMessage((message) => OPERATIONS[message?.orden]?.(holder, message));
  port.onClose(() => holder.close());
  return holder;
}
