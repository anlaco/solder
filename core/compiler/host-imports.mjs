// What a compiled module imports from its host (DT-039): the functions written in JavaScript, the clocks, the
// dialogs, the debugger and the outside world (VISA, files, the Property Node, the Call Library Function Node). By
// DT-120 only hardware, the computer and the user belong here: the `cad`, `arr`, `math` and `pth` functions are a
// bridge while they last and move inside the module. The
// order is the module's import section, so a function's index is its position here. The field names (`modulo`,
// `nombre`, `params`, `results`) are read by the encoder and the runtime, so they stay.


/**
 * What the module imports from its host, always in this order: the string, array and math functions
 * written in JavaScript, the clocks, the dialogs and the debugger. The panel is not imported: it is in
 * the memory (panel-memory.mjs, DT-063 §10).
 */
export const HOST_IMPORTS = [
  // Every string function is the runtime library's, inside the module (native/solder-library, DT-120): no `cad` import
  // is left.
  // The millisecond timer (U32), the Run's clock for timers (the host's, virtual in the reference
  // traces) and the real clock in milliseconds for the budget of a loop's iterations. The waits,
  // yields, subplans and subOVI turns are the module's own scheduler (pool-scheduler.mjs).
  { modulo: "tiempo", nombre: "reloj", params: [], results: ["i32"] },
  { modulo: "tiempo", nombre: "ahora", params: [], results: ["f64"] },
  { modulo: "tiempo", nombre: "reloj_real", params: [], results: ["f64"] },
  // Debugging (DT-047): the value of each output of a node that just ran, by its wasm type
  // (a string, array or cluster goes by address), and then the node itself, which may
  // suspend the clump (a breakpoint, a step, Highlight Execution's pace).
  ...["i32", "i64", "f32", "f64"].map((vt) => ({ modulo: "dep", nombre: `valor_${vt}`, params: ["i32", "i32", vt], results: [] })),
  { modulo: "dep", nombre: "nodo", params: ["i32"], results: ["i32"] },
  // Automatic error handling (DT-043): the error of a node whose error out is unwired; the host shows the dialog and
  // waits for Continue or Stop (it parks).
  { modulo: "tiempo", nombre: "error_automatico", params: ["i32", "i32"], results: ["i32"] },
  // Simple Error Handler (DT-043): decides the error (error in's, or the one of the code and source), shows its
  // dialog if there is one and waits, and leaves error out, source out and message in their places; it returns
  // error?. Parameters: error in, code, the source's handle, the dialog type, error out's buffer, source out's cell,
  // message's cell.
  { modulo: "tiempo", nombre: "dialogo_error", params: ["i32", "i32", "i32", "i32", "i32", "i32", "i32"], results: ["i32"] },
  // Solder's VISA (DT-065 §4, DT-066): each function parks its clump while the Run's coordinator talks to the
  // instrument, which writes the outputs into their places (core/runtime/instrument-io.mjs). By address:
  // the resource name in, the error in, then the outputs; the last parameter is the call chain's index.
  { modulo: "io", nombre: "visa_open", params: ["i32", "i32", "i32", "i32", "i32", "i32"], results: ["i32"] },
  { modulo: "io", nombre: "visa_write", params: ["i32", "i32", "i32", "i32", "i32", "i32", "i32"], results: ["i32"] },
  { modulo: "io", nombre: "visa_read", params: ["i32", "i32", "i32", "i32", "i32", "i32", "i32", "i32"], results: ["i32"] },
  { modulo: "io", nombre: "visa_close", params: ["i32", "i32", "i32", "i32"], results: ["i32"] },
  // One request of a file function computed inside the module (DT-125): the node's request record, which says what to
  // do and where the host writes its answer (native/solder-library/src/file_record.rs, core/runtime/file-requests.mjs).
  { modulo: "io", nombre: "file_request", params: ["i32"], results: ["i32"] },
  // The Property Node (DT-072): its index in `propertyNodes`, its rows' records, the reference in (0 for an implicit
  // node), the error in, the reference out's and the error out's places and the call chain's index. The host runs
  // the rows top to bottom and writes what they read.
  { modulo: "io", nombre: "property_node", params: Array(7).fill("i32"), results: ["i32"] },
  // The Call Library Function Node (DT-080): its index in `callLibraries`, its records (the return value's, then one
  // per parameter), the path in (0 without Specify path on diagram), the error in, the error out's place and the
  // call chain's index. The host calls the library and writes what it gave back.
  { modulo: "io", nombre: "call_library", params: Array(6).fill("i32"), results: ["i32"] },
  // The store of globals (DT-116): an item's slot and the cell of a string block holding its flat value
  // (flat-values.mjs). Read gives GLOBAL_ABSENT while the store has no value for it; init keeps a value only then.
  ...["global_read", "global_write", "global_init"].map((nombre) => ({ modulo: "glb", nombre, params: ["i32", "i32"], results: ["i32"] })),
];

/** The index of the import named `name`, as a `call` names it. */
export const importIndex = (name) => HOST_IMPORTS.findIndex((hostImport) => hostImport.nombre === name);

/**
 * The imports that may park the clump that calls them (DT-063 §8): the dialogs, the debugger, VISA and files, which wait
 * for the outside; and the store of globals, which a page's engine reaches through the I/O process (DT-116 §4).
 */
export const PARKING_IMPORT_INDICES = ["nodo", "error_automatico", "dialogo_error", "visa_open", "visa_write", "visa_read", "visa_close", "file_request", "property_node", "call_library", "global_read", "global_write", "global_init"].map(importIndex);
