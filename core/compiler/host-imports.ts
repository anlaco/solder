// What a compiled module imports from its host: the contract between a module and every host that runs it (DT-126 §4).
// By DT-120 only hardware, the computer and the user belong here; everything else is computed inside the module. The
// order is the module's import section, so a function's index is its position here. Each import names the capability
// it belongs to: a host answers every import of a capability it has, and declares absent the capabilities it lacks
// (core/runtime/host-contract.mjs). The field names `modulo`, `nombre`, `params` and `results` are read by the encoder
// and the runtime, so they stay.

import type { ValueType } from "./wasm-encoder.ts";

/**
 * The contract's version, stamped into every module (the custom section `HOST_CONTRACT_SECTION`) and checked by every
 * host before it runs one (DT-126 §4). It is raised whenever an import is added, removed, renamed or changes its
 * signature or meaning, or a host has to do something it did not: 8, hand the panel's inbox no block while the module
 * keeps one (DT-146 §1); 9, the date and the time (DT-158); 10, dialogs
 * with a message and buttons (DT-176); 11, a question taken back (DT-189); the Rust host keeps the same number (`native/solder-engine`, `HOST_CONTRACT_VERSION`).
 */
export const HOST_CONTRACT_VERSION = 11;

/** The name of the custom section that carries the contract's version in a module. */
export const HOST_CONTRACT_SECTION = "solder.host_contract";

/**
 * The capabilities a host may have (DT-126 §4), each the reason its imports leave the module (DT-120 §1): the
 * computer's clocks, the user's debugger and dialogs, the hardware's instruments and libraries, and the
 * computer's files and store of globals. The panel is no capability: its values and its state are in the memory.
 */
export const CAPABILITIES = {
  clock: "the clocks of the computer",
  debugger: "the debugger",
  dialogs: "the dialogs to the user",
  instruments: "VISA instrument I/O",
  files: "files and their dialogs",
  libraries: "the Call Library Function Node",
  globals: "the store of global variables",
} as const;

/** A capability of a host (DT-126 §4). */
export type Capability = keyof typeof CAPABILITIES;

/** An import of the host contract: its module and name, its signature and the capability it belongs to. */
export interface HostImport {
  modulo: string;
  nombre: string;
  params: ValueType[];
  results: ValueType[];
  capability: Capability;
}

/**
 * What the module imports from its host, always in this order: the clocks, the debugger, the dialogs, VISA, the file
 * requests, the Call Library Function Node and the store of globals. The panel's values and its state are not
 * imported: they are in the memory (panel-memory.ts, DT-063 §10; panel-state.ts, DT-143).
 */
export const HOST_IMPORTS: HostImport[] = [
  // Every string function is the runtime library's, inside the module (native/solder-library, DT-120): no `cad` import
  // is left.
  // The millisecond timer (U32), the Run's clock for timers (the host's, virtual in the reference
  // traces) and the real clock in milliseconds for the budget of a loop's iterations. The waits,
  // yields, subplans and subOVI turns are the module's own scheduler (pool-scheduler.ts).
  { modulo: "tiempo", nombre: "reloj", params: [], results: ["i32"], capability: "clock" },
  { modulo: "tiempo", nombre: "ahora", params: [], results: ["f64"], capability: "clock" },
  { modulo: "tiempo", nombre: "reloj_real", params: [], results: ["f64"], capability: "clock" },
  // The date and the time (DT-158): the nanoseconds since 1970 by the computer's own clock, which somebody may set; the
  // time zone at some seconds since 1970, written at an address: its offset, whether it is summer time, its name; and the
  // words of the system's language for a date (native/solder-library/src/time/host.rs says how both are laid out).
  { modulo: "tiempo", nombre: "wall_clock", params: [], results: ["i64"], capability: "clock" },
  { modulo: "tiempo", nombre: "time_zone", params: ["i64", "i32"], results: [], capability: "clock" },
  { modulo: "tiempo", nombre: "locale_words", params: ["i32", "i32"], results: ["i32"], capability: "clock" },
  // Debugging (DT-047): the value of each output of a node that just ran, by its wasm type
  // (a string, array or cluster goes by address), and then the node itself, which may
  // suspend the clump (a breakpoint, a step, Highlight Execution's pace).
  ...(["i32", "i64", "f32", "f64"] as const).map((vt): HostImport => ({ modulo: "dep", nombre: `valor_${vt}`, params: ["i32", "i32", vt], results: [], capability: "debugger" })),
  { modulo: "dep", nombre: "nodo", params: ["i32"], results: ["i32"], capability: "debugger" },
  // One request of a VISA function, or of a VISA session's Property Node (DT-143), computed inside the module (DT-128):
  // the node's request record, which says what to ask the instrument and where the host writes its answer
  // (native/solder-library/src/visa_record.rs, core/runtime/instrument-io.mjs).
  { modulo: "io", nombre: "visa_request", params: ["i32"], results: ["i32"], capability: "instruments" },
  // One dialog to the user computed inside the module: an error's (DT-141), where Stop ends the Run, or a message with
  // buttons (DT-176), where the host writes the one pressed; the record says what to show
  // (native/solder-library/src/dialog_record.rs, core/runtime/dialog-requests.mjs).
  { modulo: "io", nombre: "dialog_request", params: ["i32"], results: ["i32"], capability: "dialogs" },
  // One request to the disk of a file function computed inside the module (DT-125, DT-142): the node's request record,
  // which says what to do and where the host writes its answer (native/solder-library/src/file_record.rs,
  // core/runtime/file-requests.mjs, and on wasmtime native/solder-engine/src/native_files.rs).
  { modulo: "io", nombre: "file_request", params: ["i32"], results: ["i32"], capability: "files" },
  // A file function's question to the user (DT-142): Choose, the confirmations of Replace and Delete, File Dialog, on
  // the same record; a host with no dialogs answers Cancel.
  { modulo: "io", nombre: "file_dialog_request", params: ["i32"], results: ["i32"], capability: "dialogs" },
  // The question of the record, of either of the two imports above, is taken back (DT-189): Abort OVI stopped who asked it. The
  // host closes its dialog and answers at once as if closed; one already answered, or never asked, is none to close.
  { modulo: "io", nombre: "dialog_cancel", params: ["i32"], results: [], capability: "dialogs" },
  // One call of a Call Library Function Node computed inside the module (DT-080, DT-144): the node's request record, with
  // the cell of the call's message and the one its answer goes to (native/solder-library/src/library_call.rs,
  // core/runtime/library-requests.mjs, and on wasmtime native/solder-engine/src/native_library.rs).
  { modulo: "io", nombre: "library_request", params: ["i32"], results: ["i32"], capability: "libraries" },
  // The store of globals (DT-116): an item's slot and the cell of a string block holding its flat value
  // (flat-values.ts). Read gives GLOBAL_ABSENT while the store has no value for it; init keeps a value only then.
  ...["global_read", "global_write", "global_init"].map((nombre): HostImport => ({ modulo: "glb", nombre, params: ["i32", "i32"], results: ["i32"], capability: "globals" })),
];

/** The index of the import named `name`, as a `call` names it. */
export function importIndex(name: string): number {
  const index = HOST_IMPORTS.findIndex((hostImport) => hostImport.nombre === name);
  // An unknown name would give −1, which a list of indices keeps silently and a call encodes as a wrong function.
  if (index < 0) throw new Error(`"${name}" is not an import of the host contract.`);
  return index;
}

/**
 * The imports that may park the clump that calls them (DT-063 §8): the dialogs, the debugger, VISA and files, which wait
 * for the outside; and the store of globals, which a page's engine reaches through the I/O process (DT-116 §4).
 */
export const PARKING_IMPORT_INDICES = ["nodo", "dialog_request", "visa_request", "file_request", "file_dialog_request", "library_request", "global_read", "global_write", "global_init"].map(importIndex);
