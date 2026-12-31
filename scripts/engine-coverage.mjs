// How much of the engine is native Rust and how much still a bridge to the JavaScript runtime (DT-113 §3, DT-114):
// each function the compiled module imports, by family, and the pieces of a Run the runtime does around the module.
// The native imports are what the addon says it answers itself; everything else is a bridge. A function moved inside
// the module (DT-120) is no import any more: it is counted apart, as done. `--json` prints the counts as JSON, for a
// test or another script.

import { FUNCIONES } from "../core/compiler/expression-parser.ts";
import { HOST_IMPORTS } from "../core/compiler/host-imports.ts";
import { ARRAY_FUNCTION_NAMES } from "../core/compiler/array-functions.ts";
import { RUNTIME_LIBRARY } from "../core/compiler/library/runtime-library.ts";
import { loadEngineAddon } from "../native/solder-io-node/solder-io.mjs";

/**
 * The pieces of a Run outside the imports, and where each lives (DT-126 §6): computed by the module, the work of every
 * host by nature (an event loop's timers, threads, a memory kept between Runs, which WebAssembly cannot do itself), or
 * still a bridge to the JavaScript runtime, to move into the module.
 */
const RUN_PIECES = [
  { name: "clump scheduler (pool-scheduler.mjs)", where: "module" },
  { name: "panel walk: indicators, charts, controls the diagram wrote, Latches (panel-outbox.mjs)", where: "module" },
  { name: "controls a viewer wrote, checked and written (panel-inbox.mjs)", where: "module" },
  { name: "turn driver of one thread (runTurns)", where: "host" },
  { name: "pool coordinator (pool-coordinator.ts, pool-thread.mjs)", where: "host" },
  { name: "state kept between Runs (restoreState, saveState)", where: "host" },
];

/**
 * The functions that were imports and are computed inside the module now (DT-120), by the family they were in: the
 * module's own functions whose names the imports had.
 */
const PATH_FUNCTIONS = ["build_path", "strip_path", "path_to_string", "string_to_path", "path_kind", "path_to_array", "array_to_path", "path_is_empty", "paths_equal"];
const MOVED_INSIDE = {
  arr: ARRAY_FUNCTION_NAMES.filter((name) => name.startsWith("a_")),
  pth: PATH_FUNCTIONS.filter((name) => RUNTIME_LIBRARY.exports.has(name)),
  // The string functions on bytes alone (native/solder-library/src/string_exports.rs),
  // and Number/String Conversion (number_exports.rs), whose offsets past come back in cells instead of `extra`, and the
  // spreadsheet strings (spreadsheet_exports.rs), and Format Into String and Scan From String (format_exports.rs).
  cad: ["sub", "reemplazar", "mayus", "minus", "invertir", "rotar", "recortar", "buscar", "cmp", "cmp_ci", "extra",
    "dec", "hex", "oct", "frac", "exp", "eng", "leer_dec", "leer_hex", "leer_oct", "leer_frac", "array_to_spreadsheet", "spreadsheet_to_array",
    "formatear", "escanear"],
  // The Expression Node's functions and x ** y, the former `fn_<name>` and `pow` imports (DT-123), and Random Number's
  // generator (numeric-functions.mjs), the former `random`.
  // The file functions, computed inside the module as steps between the requests of `file_request` (DT-125).
  io: ["file_open", "file_close", "file_write_text", "file_read_text", "file_size", "file_delete", "file_write_spreadsheet", "file_read_spreadsheet", "file_dialog",
    // A control's or an indicator's properties (DT-143) and the Call Library Function Node (DT-144).
    "property_node", "call_library"],
  math: [...Object.entries(FUNCIONES).filter(([, f]) => !f.wasm && !f.module).map(([name]) => `fn_${name}`), "pow", "random"],
};

/** Every import and every piece, native or bridged, with the counts by family; what moved inside counts as done. */
export function engineCoverage(nativeImports = loadEngineAddon().engineNativeImports()) {
  const native = new Set(nativeImports);
  const families = new Map();
  for (const { modulo, nombre } of HOST_IMPORTS) {
    const family = families.get(modulo) ?? { family: modulo, native: 0, bridged: 0, inside: 0 };
    if (native.has(`${modulo}.${nombre}`)) family.native += 1;
    else family.bridged += 1;
    families.set(modulo, family);
  }
  for (const [modulo, names] of Object.entries(MOVED_INSIDE)) {
    const family = families.get(modulo) ?? { family: modulo, native: 0, bridged: 0, inside: 0 };
    family.inside += names.length;
    families.set(modulo, family);
  }
  const imports = [...families.values()];
  const importsInside = imports.reduce((sum, family) => sum + family.inside, 0);
  const importsNative = imports.reduce((sum, family) => sum + family.native, 0) + importsInside;
  const piecesNative = RUN_PIECES.filter((piece) => piece.where !== "bridged").length;
  return {
    imports,
    importsNative,
    importsInside,
    importsTotal: HOST_IMPORTS.length + importsInside,
    pieces: RUN_PIECES,
    piecesNative,
    piecesTotal: RUN_PIECES.length,
  };
}

const percent = (part, whole) => `${((100 * part) / whole).toFixed(1)} %`;

function printCoverage(coverage) {
  console.log("Imports of the module, by family:");
  for (const { family, native, bridged, inside } of coverage.imports) console.log(`  ${family.padEnd(8)} ${String(native).padStart(3)} native  ${String(inside).padStart(3)} inside  ${String(bridged).padStart(3)} bridged`);
  console.log(`  all      ${coverage.importsNative} of ${coverage.importsTotal} off JavaScript (${percent(coverage.importsNative, coverage.importsTotal)}; ${coverage.importsInside} inside the module)`);
  console.log("Pieces of a Run:");
  for (const piece of coverage.pieces) console.log(`  ${piece.where.padEnd(7)}  ${piece.name}`);
  console.log(`  all      ${coverage.piecesNative} of ${coverage.piecesTotal} off the bridges (${percent(coverage.piecesNative, coverage.piecesTotal)})`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const coverage = engineCoverage();
  if (process.argv.includes("--json")) console.log(JSON.stringify(coverage, null, 2));
  else printCoverage(coverage);
}
