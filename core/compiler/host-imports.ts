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
 * signature or meaning; the Rust host keeps the same number (`native/solder-engine`, `HOST_CONTRACT_VERSION`).
 */
export const HOST_CONTRACT_VERSION = 3;

/** The name of the custom section that carries the contract's version in a module. */
export const HOST_CONTRACT_SECTION = "solder.host_contract";

/**
 * The capabilities a host may have (DT-126 §4), each the reason its imports leave the module (DT-120 §1): the
 * computer's clocks, the user's debugger and dialogs, the hardware's instruments and libraries, the computer's files
 * and store of globals, and the panel's Property Nodes.
 */
export const CAPABILITIES = {
  clock: "the clocks of the computer",
  debugger: "the debugger",
  dialogs: "the error dialogs",
  instruments: "VISA instrument I/O",
  files: "files and their dialogs",
  panel: "Property Nodes",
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
 * requests, the Property Node, the Call Library Function Node and the store of globals. The panel's values are not
 * imported: they are in the memory (panel-memory.ts, DT-063 §10).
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
  // Debugging (DT-047): the value of each output of a node that just ran, by its wasm type
  // (a string, array or cluster goes by address), and then the node itself, which may
  // suspend the clump (a breakpoint, a step, Highlight Execution's pace).
  ...(["i32", "i64", "f32", "f64"] as const).map((vt): HostImport => ({ modulo: "dep", nombre: `valor_${vt}`, params: ["i32", "i32", vt], results: [], capability: "debugger" })),
  { modulo: "dep", nombre: "nodo", params: ["i32"], results: ["i32"], capability: "debugger" },
  // Automatic error handling (DT-043): the error of a node whose error out is unwired; the host shows the dialog and
  // waits for Continue or Stop (it parks).
  { modulo: "tiempo", nombre: "error_automatico", params: ["i32", "i32"], results: ["i32"], capability: "dialogs" },
  // Simple Error Handler (DT-043): decides the error (error in's, or the one of the code and source), shows its
  // dialog if there is one and waits, and leaves error out, source out and message in their places; it returns
  // error?. Parameters: error in, code, the source's handle, the dialog type, error out's buffer, source out's cell,
  // message's cell.
  { modulo: "tiempo", nombre: "dialogo_error", params: ["i32", "i32", "i32", "i32", "i32", "i32", "i32"], results: ["i32"], capability: "dialogs" },
  // One request of a VISA function computed inside the module (DT-128): the node's request record, which says what to
  // ask the instrument and where the host writes its answer (native/solder-library/src/visa_record.rs,
  // core/runtime/instrument-io.mjs).
  { modulo: "io", nombre: "visa_request", params: ["i32"], results: ["i32"], capability: "instruments" },
  // One request of a file function computed inside the module (DT-125): the node's request record, which says what to
  // do and where the host writes its answer (native/solder-library/src/file_record.rs, core/runtime/file-requests.mjs).
  { modulo: "io", nombre: "file_request", params: ["i32"], results: ["i32"], capability: "files" },
  // The Property Node (DT-072): its index in `propertyNodes`, its rows' records, the reference in (0 for an implicit
  // node), the error in, the reference out's and the error out's places and the call chain's index. The host runs
  // the rows top to bottom and writes what they read.
  { modulo: "io", nombre: "property_node", params: Array<ValueType>(7).fill("i32"), results: ["i32"], capability: "panel" },
  // A Value written by a Property Node computed inside the module waits until the window has drawn it, as LabVIEW's
  // does (DT-072 §6), only while a window draws the panel (the module's draw flag, DT-126 §6).
  { modulo: "io", nombre: "panel_draw", params: [], results: ["i32"], capability: "panel" },
  // The Call Library Function Node (DT-080): its index in `callLibraries`, its records (the return value's, then one
  // per parameter), the path in (0 without Specify path on diagram), the error in, the error out's place and the
  // call chain's index. The host calls the library and writes what it gave back.
  { modulo: "io", nombre: "call_library", params: Array<ValueType>(6).fill("i32"), results: ["i32"], capability: "libraries" },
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
export const PARKING_IMPORT_INDICES = ["nodo", "error_automatico", "dialogo_error", "visa_request", "file_request", "property_node", "panel_draw", "call_library", "global_read", "global_write", "global_init"].map(importIndex);
