#!/usr/bin/env node
// Solder's command line, with no user interface (provisional plan §3):
//
//   cli/solder.mjs run   file.ovi   runs the OVI and prints its indicators
//   cli/solder.mjs wat   file.ovi   prints the WebAssembly module as text
//   cli/solder.mjs check file.ovi   says whether it can run and, if not, why
//   cli/solder.mjs build file.ovi   makes an application of it, a folder that runs with no Solder (DT-145)
//
//   cli/solder.mjs save-as file      opens the file and saves it as an .ovi: an old .sdg or .qvi, or one of a format there is a reader for
//                                   (application/build/document-readers.ts), which run, wat and check open too
//
//   --threads N   with run: the threads of the pool (DT-063 §11), by default one per logical processor,
//                 as each of LabVIEW's execution systems has; 1 runs the clumps in the exact order
//   --output FOLDER, --name NAME, --panel-style STYLE, --programs FOLDER
//                 with build: where the application goes (by default `builds/NAME` beside the OVI), what it is called
//                 (as the OVI), how its panel looks (as Solder's releases draw it) and where Solder's programs are
//   --output FILE, --replace
//                 with save-as: where it is saved (by default beside it, with its name), and over what is there
//
// Controls take their default value from the panel.

import { readFileSync } from "node:fs";
import { availableParallelism, homedir } from "node:os";
import { parseArgs } from "node:util";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compilar } from "../core/compiler/compiler.ts";
import { ejecutar } from "../core/runtime/runtime.mjs";
import { createNodePool } from "../core/runtime/node-pool.mjs";
import { cargarCatalogo } from "../core/model/graph.ts";
import { startValue } from "../core/model/control-values.ts";
import { formatear } from "../core/model/types.ts";
import { wat } from "../core/compiler/wasm-encoder.ts";
import { loadSolderIo } from "../native/solder-io-node/solder-io.mjs";
import { loadInstalledAddons } from "../editor/electron/installed-addons.mjs";
import { defaultPanelStyle } from "../editor/src/front-panel/panel-style.mjs";
import { PROGRAMS_FOLDER } from "../application/build/application-programs.ts";
import { buildOvi } from "../application/build/build-ovi.ts";
import { OviProblems, compileErrorLines } from "../application/build/ovi-files.ts";
import { besideAsOvi, openDocument, saveAsOvi } from "./documents.ts";

const AQUI = path.dirname(fileURLToPath(import.meta.url));
const readJson = (relativePath) => JSON.parse(readFileSync(path.join(AQUI, relativePath), "utf8"));
const readSchema = (name) => readJson(`../docs/schema/${name}`);
const SOLDER_VERSION = readJson("../package.json").version;
// ovi.lib and the add-ons installed on this machine (DT-081), found as the editor finds them.
const { oviLib: OVI_LIB, libraryFolders: ADDON_LIBRARY_FOLDERS } = loadInstalledAddons({
  oviLibRoot: path.join(AQUI, "../ovi.lib"),
  nodePlatform: process.platform,
  architecture: process.arch,
  homeDirectory: homedir(),
  environment: process.env,
  solderVersion: SOLDER_VERSION,
});
const cat = cargarCatalogo(readSchema("blocks.json"), readSchema("properties.json"));

/** An indicator's value as the panel would show it. */
function shownValue(value, type) {
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return `[${value.map((element) => shownValue(element, type?.array)).join(", ")}]`;
  if (value && typeof value === "object") return `{ ${Object.entries(value).map(([field, element]) => `${field}: ${shownValue(element)}`).join(", ")} }`;
  return formatear(value, type);
}

const USAGE = `usage: solder.mjs run|wat|check file.ovi (or an old .sdg or .qvi) [--threads N]
       solder.mjs build file.ovi [--output folder] [--name name] [--panel-style style] [--programs folder]
       solder.mjs save-as file [--output file.ovi] [--replace]`;
let parsed;
try {
  parsed = parseArgs({ allowPositionals: true, options: { ...Object.fromEntries(["threads", "output", "name", "panel-style", "programs"].map((option) => [option, { type: "string" }])), replace: { type: "boolean" } } });
} catch {
  console.error(USAGE);
  process.exit(2);
}
const [orden, fichero] = parsed.positionals;
const threads = parsed.values.threads === undefined ? availableParallelism() : Number(parsed.values.threads);
if (!["run", "wat", "check", "build", "save-as"].includes(orden) || !fichero || !Number.isInteger(threads) || threads < 1) {
  console.error(USAGE);
  process.exit(2);
}

/** Says each of `lines` as an error, and ends. */
function fail(lines) {
  for (const line of lines) console.error(line);
  process.exit(1);
}

/** What `action` gives; what it could not load or build is said, and ends. */
function orFail(action) {
  try {
    return action();
  } catch (error) {
    return failWithProblems(error);
  }
}

/** Says what could not be loaded, built or saved, and ends; any other error is Solder's own, and goes on. */
function failWithProblems(error) {
  if (error instanceof OviProblems) fail(error.lines);
  throw error;
}

const OVI_FILES = { catalog: cat, oviLib: OVI_LIB };
if (orden === "build") {
  buildApplicationOf(fichero);
  process.exit(0);
}
const document = await openDocument(fichero, OVI_FILES).catch(failWithProblems);
if (orden === "save-as") {
  saveAs(document);
  process.exit(0);
}
const { graph: g, catalog: rootCatalog } = document;
const c = compilar(g, rootCatalog, { name: path.basename(fichero), key: path.resolve(fichero) });
if (c.errores) fail(compileErrorLines(c.errores, g, fichero));

if (orden === "check") {
  console.log(`${fichero}: se puede ejecutar`);
} else if (orden === "wat") {
  process.stdout.write(wat(c.modulo));
} else {
  const porId = new Map(g.nodos.map((n) => [n.id, n]));
  const valores = Object.fromEntries(c.controles.map((k) => [k.nodo, startValue(porId.get(k.nodo))]));
  // The pool lives as long as this one Run (DT-063 §11).
  const pool = createNodePool(threads);
  // A Run that fails says why in one line (issue #3): where it failed inside Solder tells its user nothing.
  const escritos = await ejecutar(c, valores, { poolPorts: pool.connect(), io: instrumentIo() })
    .finally(() => pool.close())
    .catch((error) => fail([`${fichero}: ${error.message}`]));
  for (const i of c.indicadores) {
    const n = porId.get(i.nodo);
    const v = escritos[i.nodo];
    console.log(`${n.label?.text ?? n.name} = ${shownValue(v, i.tipo)}`);
  }
}

/** Saves the document opened from `fichero` as an `.ovi`, and says where. */
function saveAs(document) {
  const target = parsed.values.output ?? besideAsOvi(fichero);
  orFail(() => saveAsOvi(document, target, { replace: parsed.values.replace }));
  console.log(`Saved as ${target}`);
}

/** Makes the application of the OVI of `ovi` and says where it is and what it needs of the system. */
function buildApplicationOf(ovi) {
  const { name = path.parse(ovi).name, output, "panel-style": panelStyle = defaultPanelStyle(true), programs = PROGRAMS_FOLDER } = parsed.values;
  const outputFolder = path.resolve(output ?? path.join(path.dirname(ovi), "builds", name));
  const { systemLibraries, pathsFromDiagram } = orFail(() => {
    try {
      return buildOvi({ ovi, files: OVI_FILES, addonLibraryFolders: ADDON_LIBRARY_FOLDERS, name, outputFolder, programsFolder: path.resolve(programs), panelStyle, solder: SOLDER_VERSION });
    } catch (error) {
      throw error instanceof OviProblems ? error : new OviProblems([error.message]);
    }
  });
  console.log(`The application is in ${outputFolder}`);
  if (systemLibraries.length) console.log(`It needs these libraries of the system: ${systemLibraries.join(", ")}`);
  if (pathsFromDiagram) console.log("A library whose path is wired on a diagram is not in it: it has to be where that path says.");
}

/**
 * Solder's VISA (DT-065), which the command line loads itself. Without the addon (not built), an OVI with no
 * VISA function still runs, and one that has them fails saying that instrument I/O is not available.
 */
function instrumentIo() {
  try {
    const solderIo = loadSolderIo();
    solderIo.setLibraryFolders(ADDON_LIBRARY_FOLDERS);
    return solderIo;
  } catch {
    return undefined;
  }
}
