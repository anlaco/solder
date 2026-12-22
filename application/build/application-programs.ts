// The programs of a built application (DT-145 §3): Solder's own, the same for every application of a system, which
// scripts/build-application-programs.mjs leaves in a folder. They are copied beside the application's own files.

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { ApplicationFiles } from "./application-files.ts";

const WINDOWS = process.platform === "win32";
const executable = (name: string): string => (WINDOWS ? `${name}.exe` : name);

/** The program that runs the application, which takes the application's name. */
export const RUN_PROGRAM = executable("solder-run");
/** The names the other programs find each other by: main.rs of native/solder-runtime. */
export const SCREEN_PROGRAM = executable("solder-screen");
export const LIBRARY_HOST_PROGRAM = executable("solder-library-host");
export const MEMORY_BRIDGE = WINDOWS ? "memory-bridge/lvrt.dll" : "memory-bridge/libsolder_memory_bridge.so";
/** What the programs are made of: the name, version and license of every component in each. */
export const COMPONENTS = "components.json";

/** Where the programs of this system are, once built. */
export const PROGRAMS_FOLDER = fileURLToPath(new URL(`../programs/${process.platform}-${process.arch}`, import.meta.url));

/** The programs in `folder` for the application `name`, with those that load libraries if it `callsLibraries`. */
export function applicationPrograms(folder: string, name: string, callsLibraries: boolean): ApplicationFiles {
  const needed = [RUN_PROGRAM, SCREEN_PROGRAM, COMPONENTS, ...(callsLibraries ? [LIBRARY_HOST_PROGRAM, MEMORY_BRIDGE] : [])];
  const missing = needed.filter((file) => !existsSync(path.join(folder, file)));
  if (missing.length) throw new Error(`${missing.join(", ")} not found in ${folder}: build the programs with "node scripts/build-application-programs.mjs".`);
  return new Map(needed.map((file) => [file === RUN_PROGRAM ? executable(name) : file, new Uint8Array(readFileSync(path.join(folder, file)))]));
}
