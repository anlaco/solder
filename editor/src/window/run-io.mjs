// Whether a Run on V8 in the editor needs its port to the I/O process (DT-065 §3): to talk to instruments, files and
// libraries, or to reach the store of globals, which the I/O process holds through Solder's addon (DT-116 §4). Without
// the port a Run that uses globals stops at once: "there is no store of globals" (core/runtime/global-store.mjs).

/** `compiled` is the compiler's result. */
export const runReachesIoProcess = (compiled) => compiled.usesInstrumentIo || compiled.globalItems?.length > 0;
