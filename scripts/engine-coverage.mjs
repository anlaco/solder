// How much of the engine is native Rust and how much still a bridge to the JavaScript runtime (DT-113 §3, DT-114):
// each function the compiled module imports, by family, and the pieces of a Run the runtime does around the module.
// The native imports are what the addon says it answers itself; everything else is a bridge. `--json` prints the
// counts as JSON, for a test or another script.

import { HOST_IMPORTS } from "../core/compiler/host-imports.mjs";
import { loadEngineAddon } from "../native/solder-io-node/solder-io.mjs";

/**
 * The pieces of a Run outside the imports, and where each lives now. The clump scheduler is the module's own
 * WebAssembly (DT-063 §9), so it already runs in the engine; the rest is the JavaScript coordinator of runtime.mjs.
 */
const RUN_PIECES = [
  { name: "clump scheduler (pool-scheduler.mjs, in the module)", native: true },
  { name: "turn driver of one thread (runTurns)", native: false },
  { name: "pool coordinator (runOnPool, pool-thread.mjs)", native: false },
  { name: "panel walk: indicators, charts, Latches (walkIndicators)", native: false },
  { name: "controls written into the panel (syncControls)", native: false },
  { name: "state kept between Runs (restoreState, saveState)", native: false },
];

/** Every import and every piece, native or bridged, with the counts by family. */
export function engineCoverage(nativeImports = loadEngineAddon().engineNativeImports()) {
  const native = new Set(nativeImports);
  const families = new Map();
  for (const { modulo, nombre } of HOST_IMPORTS) {
    const family = families.get(modulo) ?? { family: modulo, native: 0, bridged: 0 };
    if (native.has(`${modulo}.${nombre}`)) family.native += 1;
    else family.bridged += 1;
    families.set(modulo, family);
  }
  const imports = [...families.values()];
  const importsNative = imports.reduce((sum, family) => sum + family.native, 0);
  const piecesNative = RUN_PIECES.filter((piece) => piece.native).length;
  return {
    imports,
    importsNative,
    importsTotal: HOST_IMPORTS.length,
    pieces: RUN_PIECES,
    piecesNative,
    piecesTotal: RUN_PIECES.length,
  };
}

const percent = (part, whole) => `${((100 * part) / whole).toFixed(1)} %`;

function printCoverage(coverage) {
  console.log("Imports of the module, by family:");
  for (const { family, native, bridged } of coverage.imports) console.log(`  ${family.padEnd(8)} ${String(native).padStart(3)} native  ${String(bridged).padStart(3)} bridged`);
  console.log(`  all      ${coverage.importsNative} of ${coverage.importsTotal} native (${percent(coverage.importsNative, coverage.importsTotal)})`);
  console.log("Pieces of a Run:");
  for (const piece of coverage.pieces) console.log(`  ${piece.native ? "native " : "bridged"}  ${piece.name}`);
  console.log(`  all      ${coverage.piecesNative} of ${coverage.piecesTotal} native (${percent(coverage.piecesNative, coverage.piecesTotal)})`);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const coverage = engineCoverage();
  if (process.argv.includes("--json")) console.log(JSON.stringify(coverage, null, 2));
  else printCoverage(coverage);
}
