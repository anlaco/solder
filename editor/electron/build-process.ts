// The process that builds an application for the editor (DT-145 step 9), an Electron utilityProcess: compiling and writing
// it would stop every window, and Cancel only has to end it. It builds what `solder build` does, with the same code
// (application/build/build-ovi.ts), one application in its whole life.

import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";

import { buildOvi } from "../../application/build/build-ovi.ts";
import { OviProblems } from "../../application/build/ovi-files.ts";
import { cargarCatalogo } from "../../core/model/graph.ts";
import { loadInstalledAddons } from "./installed-addons.mjs";
import type { BuildStage, BuiltApplication } from "../../application/build/build-ovi.ts";

/** What the main process asks for. */
export interface BuildOrder {
  ovi: string;
  /** The OVIs as they are in the editor, with their unsaved edits, by their path with forward slashes. */
  texts: Record<string, string>;
  name: string;
  outputFolder: string;
  programsFolder: string;
  panelStyle: string;
  version: string;
  solder: string;
  oviLibRoot: string;
}

/** What this process says: where it is, and one end. */
export type BuildReport = { stage: BuildStage } | { built: BuiltApplication } | { failed: string[] };

// A schema of the repository, which nobody else writes: any JSON.
const readSchema = (name: string): any => JSON.parse(readFileSync(path.join(import.meta.dirname, "../../docs/schema", name), "utf8"));

function build({ texts, oviLibRoot, ...order }: BuildOrder, report: (message: BuildReport) => void): BuiltApplication {
  const { oviLib, libraryFolders } = loadInstalledAddons({
    oviLibRoot, nodePlatform: process.platform, architecture: process.arch, homeDirectory: homedir(), environment: process.env, solderVersion: order.solder,
  });
  const readText = (file: string): string => texts[file.replaceAll("\\", "/")] ?? readFileSync(file, "utf8");
  return buildOvi({ ...order, files: { catalog: cargarCatalogo(readSchema("blocks.json"), readSchema("properties.json")), oviLib, readText }, addonLibraryFolders: libraryFolders, onStage: (stage) => report({ stage }) });
}

// Electron gives a utilityProcess its port to the main process in `parentPort`, which Node's types do not know.
const { parentPort } = process as unknown as { parentPort?: Electron.ParentPort };
parentPort?.once("message", ({ data }: { data: BuildOrder }) => {
  const report = (message: BuildReport) => parentPort.postMessage(message);
  try {
    report({ built: build(data, report) });
  } catch (error) {
    report({ failed: error instanceof OviProblems ? error.lines : [(error as Error).message] });
  }
});
