#!/usr/bin/env node
// Solder's command line, with no user interface (provisional plan §3):
//
//   cli/solder.mjs run   file.ovi   runs the OVI and prints its indicators
//   cli/solder.mjs wat   file.ovi   prints the WebAssembly module as text
//   cli/solder.mjs check file.ovi   says whether it can run and, if not, why
//   cli/solder.mjs build file.ovi   makes an application of it, a folder that runs with no Solder (DT-145)
//
//   --threads N   with run: the threads of the pool (DT-063 §11), by default one per logical processor,
//                 as each of LabVIEW's execution systems has; 1 runs the clumps in the exact order
//   --output FOLDER, --name NAME, --panel-style STYLE, --programs FOLDER
//                 with build: where the application goes (by default `builds/NAME` beside the OVI), what it is called
//                 (as the OVI), how its panel looks (as Solder's releases draw it) and where Solder's programs are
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
import { loadHierarchy } from "../core/model/hierarchy.ts";
import { leer } from "../core/model/ovi-format.ts";
import { startValue } from "../core/model/control-values.ts";
import { formatear } from "../core/model/types.ts";
import { wat } from "../core/compiler/wasm-encoder.ts";
import { loadSolderIo } from "../native/solder-io-node/solder-io.mjs";
import { isOviLibPath, resolveOviLibPath } from "../core/model/ovi-lib.ts";
import { readPolymorphic } from "../core/model/polymorphic.ts";
import { readTypeDefinition } from "../core/model/type-definition.ts";
import { loadInstalledAddons } from "../editor/electron/installed-addons.mjs";
import { defaultPanelStyle } from "../editor/src/front-panel/panel-style.mjs";
import { ApplicationLibraries } from "../application/build/application-libraries.ts";
import { PROGRAMS_FOLDER } from "../application/build/application-programs.ts";
import { buildApplication } from "../application/build/build-application.ts";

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
       solder.mjs build file.ovi [--output folder] [--name name] [--panel-style style] [--programs folder]`;
let parsed;
try {
  parsed = parseArgs({ allowPositionals: true, options: Object.fromEntries(["threads", "output", "name", "panel-style", "programs"].map((option) => [option, { type: "string" }])) });
} catch {
  console.error(USAGE);
  process.exit(2);
}
const [orden, fichero] = parsed.positionals;
const threads = parsed.values.threads === undefined ? availableParallelism() : Number(parsed.values.threads);
if (!["run", "wat", "check", "build"].includes(orden) || !fichero || !Number.isInteger(threads) || threads < 1) {
  console.error(USAGE);
  process.exit(2);
}

// The OVI and its subOVIs, each read from the path its caller stores relative to itself (DT-045), or from ovi.lib
// for a `<ovilib>/…` path (DT-073).
const resolvePath = (caller, stored) => (isOviLibPath(stored) ? path.resolve(resolveOviLibPath(stored, OVI_LIB)) : path.resolve(path.dirname(caller), stored));
// An application names its libraries as it has them (DT-145), in each of its OVIs.
const applicationLibraries = orden === "build" ? new ApplicationLibraries(ADDON_LIBRARY_FOLDERS) : null;
const loadOVI = (key, oviCatalog) => {
  try {
    const graph = leer(readFileSync(key, "utf8"), oviCatalog);
    return applicationLibraries?.prepare(graph, key) ?? graph;
  } catch (e) {
    if (e.code === "ENOENT") return null;
    console.error(`${key}: ${e.message}`);
    process.exit(1);
  }
};
const loadPolymorphic = (key) => {
  try {
    return readPolymorphic(readFileSync(key, "utf8"));
  } catch (e) {
    if (e.code === "ENOENT") return null;
    console.error(`${key}: ${e.message}`);
    process.exit(1);
  }
};
// A type definition that is missing or cannot be read breaks the OVI that follows it, as LabVIEW's does (DT-096 §3).
const loadTypeDefinition = (key) => {
  try {
    return readTypeDefinition(readFileSync(key, "utf8"), cat);
  } catch {
    return null;
  }
};
const hierarchy = loadHierarchy(path.resolve(fichero), cat, { resolvePath, loadOVI, loadPolymorphic, loadTypeDefinition });
for (const e of hierarchy.errors) console.error(`${e.vi ?? fichero}: ${e.motivo}`);
if (hierarchy.errors.length) process.exit(1);
const { g, cat: rootCatalog } = hierarchy.ovis.get(hierarchy.root);
const c = compilar(g, rootCatalog, { name: path.basename(fichero) });
if (c.errores) failWithErrors(c.errores);

/** Says why the OVI does not compile, and ends. */
function failWithErrors(errors) {
  // Each error says what it is about: the wire's two ends or the node (issue #5).
  const porId = new Map(g.nodos.map((n) => [n.id, n]));
  const extremo = (e) => (e.suelto ? "a loose end" : `${porId.get(e.nodo)?.name ?? e.nodo}.${e.puerto}`);
  const de = (e) => {
    if (e.cable !== undefined) {
      const w = g.cables.find((x) => x.id === e.cable);
      return w ? `the wire ${extremo(w.de)} → ${extremo(w.a)}` : `the wire ${e.cable}`;
    }
    if (e.nodo !== undefined) return `the node "${porId.get(e.nodo)?.label?.text ?? porId.get(e.nodo)?.name ?? e.nodo}"`;
    return null;
  };
  for (const e of errors) {
    const donde = de(e);
    console.error(`${fichero}: ${donde ? `${donde}: ` : ""}${e.motivo}`);
  }
  process.exit(1);
}
if (orden === "check") {
  console.log(`${fichero}: se puede ejecutar`);
} else if (orden === "build") {
  buildApplicationOf(g, rootCatalog);
} else if (orden === "wat") {
  process.stdout.write(wat(c.modulo));
} else {
  const porId = new Map(g.nodos.map((n) => [n.id, n]));
  const valores = Object.fromEntries(c.controles.map((k) => [k.nodo, startValue(porId.get(k.nodo))]));
  // The pool lives as long as this one Run (DT-063 §11).
  const pool = createNodePool(threads);
  const escritos = await ejecutar(c, valores, { poolPorts: pool.connect(), io: instrumentIo() }).finally(() => pool.close());
  for (const i of c.indicadores) {
    const n = porId.get(i.nodo);
    const v = escritos[i.nodo];
    console.log(`${n.label?.text ?? n.name} = ${shownValue(v, i.tipo)}`);
  }
}

/** Makes the application of the OVI `graph` and says where it is and what it needs of the system. */
function buildApplicationOf(graph, catalog) {
  const { name = path.parse(fichero).name, output, "panel-style": panelStyle = defaultPanelStyle(true), programs = PROGRAMS_FOLDER } = parsed.values;
  const outputFolder = path.resolve(output ?? path.join(path.dirname(fichero), "builds", name));
  try {
    const source = { graph, catalog, oviName: path.basename(fichero), title: name };
    const errors = buildApplication({ source, name, libraries: applicationLibraries, programsFolder: path.resolve(programs), outputFolder, panelStyle, solder: SOLDER_VERSION });
    if (errors.length) failWithErrors(errors);
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
  console.log(`The application is in ${outputFolder}`);
  if (applicationLibraries.ofTheSystem.size) console.log(`It needs these libraries of the system: ${[...applicationLibraries.ofTheSystem].sort().join(", ")}`);
  if (applicationLibraries.pathsFromDiagram) console.log("A library whose path is wired on a diagram is not in it: it has to be where that path says.");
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
