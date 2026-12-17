// Reaching the editor's instrument I/O process (DT-065 §3): whether a Run on V8 needs its port, and the port
// itself. Without it a Run that uses globals stops at once: "there is no store of globals"
// (core/runtime/global-store.mjs).

/** `compiled` is the compiler's result. */
export const runReachesIoProcess = (compiled) => compiled.usesInstrumentIo || compiled.globalItems?.length > 0;

/**
 * A port to the instrument I/O process, which the main process sends as a window message because a port cannot
 * cross the context bridge (preload.cjs). Outside Electron there is none: the Run says so if it reaches a VISA
 * function.
 */
export function instrumentIoPort() {
  if (!window.solder?.io) return Promise.resolve(null);
  return new Promise((resolve) => {
    const receive = (event) => {
      if (event.source !== window || !event.data?.solderIoPort) return;
      window.removeEventListener("message", receive);
      resolve(event.ports[0]);
    };
    window.addEventListener("message", receive);
    window.solder.io.conectar();
  });
}
