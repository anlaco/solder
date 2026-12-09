/**
 * The engine OVIs run on in the editor (DT-114 §7, §8). wasmtime, in the engine process, is the default since the
 * developer's amendment of 2026-12-08 to DT-114 §3: whoever uses the editor runs the engine applications ship on.
 * V8, in the page, stays as the way back, asked for with `--engine=v8` or `SOLDER_ENGINE=v8`.
 */
export const RUN_ENGINES = Object.freeze({ V8: "v8", WASMTIME: "wasmtime" });

const ENGINE_ARGUMENT = "--engine=";

/** The engine asked for by the command line, else by `SOLDER_ENGINE`; wasmtime when neither names V8. */
export function runEngineAskedFor(commandLine, environment) {
  const fromCommandLine = commandLine.find((argument) => argument.startsWith(ENGINE_ARGUMENT))?.slice(ENGINE_ARGUMENT.length);
  const asked = fromCommandLine ?? environment.SOLDER_ENGINE;
  return asked === RUN_ENGINES.V8 ? RUN_ENGINES.V8 : RUN_ENGINES.WASMTIME;
}
