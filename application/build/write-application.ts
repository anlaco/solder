// Writes the folder of a built application (DT-145 §6). Building again replaces what the last build wrote and leaves
// everything else: what the application or its user keeps there is not the builder's.

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { MANIFEST } from "./application-files.ts";
import type { ApplicationFiles } from "./application-files.ts";

const EXECUTABLE = 0o755;
const ORDINARY = 0o644;

/** The files the last build wrote in `folder`, by its manifest; none if the folder is new or empty. */
function filesOfLastBuild(folder: string): string[] {
  if (!existsSync(folder) || readdirSync(folder).length === 0) return [];
  const manifest = path.join(folder, MANIFEST);
  if (!existsSync(manifest)) throw new Error(`${folder} has other files and no application: choose an empty folder.`);
  const { files, programs } = JSON.parse(readFileSync(manifest, "utf8"));
  // The programs first: Windows does not delete one that is running, and then nothing else of the application is lost.
  return Object.keys({ ...programs, ...files }).filter((name) => isInside(folder, name));
}

/** A manifest is only a file: a name in it that leaves the folder is not one the builder wrote. */
function isInside(folder: string, name: string): boolean {
  const relative = path.relative(folder, path.resolve(folder, name));
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

/** Writes `files` and the `programs`, which can be run, in `folder`. */
export function writeApplication(folder: string, files: ApplicationFiles, programs: ApplicationFiles): void {
  // Of an interrupted build there is always a manifest that names every file it may have left: the old one until its files
  // are gone, and then the new one, written before its own. So it can be built again, and it is not taken for a whole one.
  for (const name of filesOfLastBuild(folder)) rmSync(path.join(folder, name), { force: true });
  const write = (name: string, bytes: Uint8Array, mode: number) => {
    const file = path.join(folder, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, bytes, { mode });
  };
  write(MANIFEST, files.get(MANIFEST)!, ORDINARY);
  for (const [name, bytes] of programs) write(name, bytes, EXECUTABLE);
  for (const [name, bytes] of files) if (name !== MANIFEST) write(name, bytes, ORDINARY);
}
