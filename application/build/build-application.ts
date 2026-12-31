// `solder build` (DT-145 §9): the folder of an application from an OVI already loaded with its hierarchy.

import { applicationFiles } from "./application-files.ts";
import { applicationPrograms, COMPONENTS, LIBRARY_HOST_PROGRAM, SCREEN_PROGRAM } from "./application-programs.ts";
import { LIBRARIES_FOLDER } from "./application-libraries.ts";
import { isProgramName } from "./built-application.ts";
import { pageFiles } from "./page-files.ts";
import { writeApplication } from "./write-application.ts";
import type { CompileError } from "../../core/compiler/compiler-shapes.ts";
import type { ApplicationSource } from "./application-files.ts";
import type { ApplicationLibraries } from "./application-libraries.ts";

export interface ApplicationBuild {
  source: ApplicationSource;
  /** What the application's program is called, with no extension. */
  name: string;
  libraries: ApplicationLibraries;
  programsFolder: string;
  outputFolder: string;
  panelStyle: string;
  /** The version of Solder. */
  solder: string;
  /** The application's own version. */
  version?: string;
}

/** The names of the folder's own that the application's program cannot take, as Windows compares them. */
const TAKEN_NAMES = new Set(["panel", LIBRARIES_FOLDER, "memory-bridge", "application.json", "application.wasm", COMPONENTS, SCREEN_PROGRAM, LIBRARY_HOST_PROGRAM, "solder-screen", "solder-library-host"]);

/** Builds the application; the errors that keep its OVI from compiling, or none. What else goes wrong is thrown, said. */
export function buildApplication({ source, name, libraries, programsFolder, outputFolder, panelStyle, solder, version }: ApplicationBuild): CompileError[] {
  if (!isProgramName(name) || TAKEN_NAMES.has(name.toLowerCase())) throw new Error(`An application cannot be named "${name}": choose another name.`);
  if (libraries.problems.length) throw new Error(libraries.problems.join("\n"));
  const programs = applicationPrograms(programsFolder, name, libraries.used);
  const shared = new Map([...pageFiles(panelStyle), ...libraries.files()]);
  const built = applicationFiles(source, { shared, programs, solder, version, systemLibraries: [...libraries.ofTheSystem] });
  if ("errors" in built) return built.errors;
  writeApplication(outputFolder, built.files, programs);
  return [];
}
