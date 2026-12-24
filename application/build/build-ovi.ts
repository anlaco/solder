// Builds the application of an OVI from its file (DT-145 §9). The command line's `solder build` and the editor's build
// process (editor/electron/build-process.ts) both come here, so that they build the same.

import { symbolsFor } from "../../core/model/conditional-symbols.ts";
import path from "node:path";

import { ApplicationLibraries } from "./application-libraries.ts";
import { buildApplication } from "./build-application.ts";
import { OviProblems, compileErrorLines, loadOviFiles } from "./ovi-files.ts";
import type { OviFiles } from "./ovi-files.ts";

export interface OviBuild {
  ovi: string;
  files: Omit<OviFiles, "prepare">;
  /** Where the add-ons' libraries are looked for. */
  addonLibraryFolders: string[];
  name: string;
  outputFolder: string;
  programsFolder: string;
  panelStyle: string;
  /** The version of Solder. */
  solder: string;
  /** The application's own version. */
  version?: string;
  /** Told what the build is doing, for whoever waits for it. */
  onStage?: (stage: BuildStage) => void;
}

export type BuildStage = "loading" | "building";

/** What whoever delivers the application has to know. */
export interface BuiltApplication {
  /** The libraries the system has to have. */
  systemLibraries: string[];
  /** Whether a library's path is wired on a diagram, so that the application does not bring it. */
  pathsFromDiagram: boolean;
}

/** Builds the application in `outputFolder`; what keeps it from being built is thrown. */
export function buildOvi({ ovi, files, addonLibraryFolders, name, onStage = () => {}, ...build }: OviBuild): BuiltApplication {
  const libraries = new ApplicationLibraries(addonLibraryFolders);
  onStage("loading");
  // An application is built for the system it is built on (DT-145), and its Conditional Disable Structures know that it is one (DT-150).
  const { graph, catalog } = loadOviFiles(ovi, { ...files, catalog: { ...files.catalog, symbols: symbolsFor(process.platform, true) }, prepare: (read, file) => libraries.prepare(read, file) });
  onStage("building");
  const errors = buildApplication({ source: { graph, catalog, oviName: path.basename(ovi), title: name }, name, libraries, ...build });
  if (errors.length) throw new OviProblems(compileErrorLines(errors, graph, ovi));
  return { systemLibraries: [...libraries.ofTheSystem].sort(), pathsFromDiagram: libraries.pathsFromDiagram };
}
