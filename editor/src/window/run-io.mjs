// Reaching the editor's instrument I/O process (DT-065 §3) from a page: a global's Front Panel follows its store
// there (global-panel-link.mjs). A Run gets its own port in the run process (engine-session.mjs).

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
