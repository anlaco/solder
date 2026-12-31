// The programs of a built application (DT-145 §3): Solder's own, the same for every application of a system, which
// scripts/build-application-programs.mjs leaves in a folder. They are copied beside the application's own files.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { ApplicationFiles } from "./application-files.ts";

const WINDOWS = process.platform === "win32";
/** The file of the program `name` in this system. */
export const executable = (name: string): string => (WINDOWS ? `${name}.exe` : name);

/** The program that runs the application, which takes the application's name. */
export const RUN_PROGRAM = executable("solder-run");
/** The names the other programs find each other by: main.rs of native/solder-runtime. */
export const SCREEN_PROGRAM = executable("solder-screen");
export const LIBRARY_HOST_PROGRAM = executable("solder-library-host");
export const MEMORY_BRIDGE = WINDOWS ? "memory-bridge/lvrt.dll" : "memory-bridge/libsolder_memory_bridge.so";
/** What the programs are made of: the name, version and license of every component in each. */
export const COMPONENTS = "components.json";

/** The version of Solder the programs were built from, beside them; it is not copied to the applications. */
export const PROGRAMS_VERSION = "solder-version.txt";

/** Where the programs of `system` are in the repository, once built. An installed editor has its own (package.json `extraResources`). */
export const programsFolderOf = (system: string): string => fileURLToPath(new URL(`../programs/${system}`, import.meta.url));
export const PROGRAMS_FOLDER = programsFolderOf(`${process.platform}-${process.arch}`);

/** The programs in `folder` for the application `name`, with those that load libraries if it `callsLibraries`. */
export function applicationPrograms(folder: string, name: string, callsLibraries: boolean): ApplicationFiles {
  const needed = [RUN_PROGRAM, SCREEN_PROGRAM, COMPONENTS, ...(callsLibraries ? [LIBRARY_HOST_PROGRAM, MEMORY_BRIDGE] : [])];
  const missing = needed.filter((file) => !existsSync(path.join(folder, file)));
  if (missing.length) throw new Error(`${missing.join(", ")} not found in ${folder}: build the programs with "node scripts/build-application-programs.mjs".`);
  return new Map(needed.map((file) => [file === RUN_PROGRAM ? executable(name) : file, new Uint8Array(readFileSync(path.join(folder, file)))]));
}
