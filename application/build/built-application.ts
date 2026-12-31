// The folder of an application already built, read back (DT-145 §6): what its manifest says a build left there. The folder
// may have come with somebody else's project, so nothing in it is taken for granted.

import { lstatSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { executable } from "./application-programs.ts";

/** What says what is in the folder of an application and what its Run starts from. */
export const MANIFEST = "application.json";

/** The names of the files a build wrote, by their path in the folder. */
export interface BuiltFiles {
  files: string[];
  programs: string[];
}

const namesIn = (hashes: unknown): string[] => (hashes && typeof hashes === "object" ? Object.keys(hashes) : []);

/** What the last build wrote in `folder`, by its manifest; null when there is none, or it is not one. */
export function builtFiles(folder: string): BuiltFiles | null {
  const manifest = path.join(folder, MANIFEST);
  try {
    if (!statSync(manifest).isFile()) return null;
    const { files, programs } = JSON.parse(readFileSync(manifest, "utf8"));
    return { files: namesIn(files), programs: namesIn(programs) };
  } catch {
    return null;
  }
}

/** Can `name`, with no extension, be a program's of the folder, and not a path out of it? */
export const isProgramName = (name: string): boolean => name !== "" && name !== "." && name !== ".." && name === path.basename(name);

/**
 * The program of the application `name` that a build left in `folder`; null when there is none. Its hash is not looked at,
 * since an old application is patched by replacing its programs (DT-145 §5).
 */
export function builtProgram(folder: string, name: string): string | null {
  const fileName = executable(name);
  if (!isProgramName(name) || !builtFiles(folder)?.programs.includes(fileName)) return null;
  const program = path.join(folder, fileName);
  return lstatSync(program, { throwIfNoEntry: false })?.isFile() ? program : null;
}
