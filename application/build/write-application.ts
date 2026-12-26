// Writes the folder of a built application (DT-145 §6). Building again replaces what the last build wrote and leaves
// everything else: what the application or its user keeps there is not the builder's. The folder may have come with
// somebody else's project, so nothing in it can have the builder delete or write a file outside.

import { existsSync, lstatSync, mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

import { MANIFEST, builtFiles } from "./built-application.ts";
import type { ApplicationFiles } from "./application-files.ts";

const EXECUTABLE = 0o755;
const ORDINARY = 0o644;
/** The new manifest while it is written: it takes the old one's place whole. */
const UNFINISHED_MANIFEST = `${MANIFEST}.new`;

/** The files the last build wrote in `folder`, by its manifest; none if the folder is new or empty. */
function filesOfLastBuild(folder: string): string[] {
  if (!existsSync(folder) || readdirSync(folder).length === 0) return [];
  const built = builtFiles(folder);
  if (!built) throw new Error(`${folder} has other files and no application: choose an empty folder.`);
  // The programs first: Windows does not delete one that is running, and then nothing else of the application is lost.
  return [...new Set([...built.programs, ...built.files])].filter((name) => isInside(folder, name));
}

/** A manifest is only a file: a name in it that leaves the folder is not one the builder wrote. */
function isInside(folder: string, name: string): boolean {
  const relative = path.relative(folder, path.resolve(folder, name));
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

/** The folders between `folder` and the file `name` of it, the outermost first. */
function foldersTo(folder: string, name: string): string[] {
  const parents = path.dirname(path.normalize(name)).split(path.sep).filter((part) => part !== ".");
  return parents.map((_part, index) => path.join(folder, ...parents.slice(0, index + 1)));
}

/** The builder makes no links: through one in place of a folder (a junction in Windows) it would work somewhere else. */
function refuseLinkedFolders(folder: string, names: string[]): void {
  const inner = new Set(names.flatMap((name) => foldersTo(folder, name)));
  const linked = [...inner].find((place) => lstatSync(place, { throwIfNoEntry: false })?.isSymbolicLink());
  if (linked) throw new Error(`${linked} is a link to another place, and the application would be written there: remove it, or choose another folder.`);
}

/** Writes a file that was not there: over an old one that is a link, or has another name elsewhere, it would change that other file. */
function writeNew(file: string, bytes: Uint8Array, mode: number): void {
  rmSync(file, { force: true });
  writeFileSync(file, bytes, { mode, flag: "wx" });
}

/** Writes `files` and the `programs`, which can be run, in `folder`. */
export function writeApplication(folder: string, files: ApplicationFiles, programs: ApplicationFiles): void {
  const old = filesOfLastBuild(folder);
  refuseLinkedFolders(folder, [...old, ...programs.keys(), ...files.keys()]);
  // Of an interrupted build there is always a manifest that names every file it may have left: the old one until its files
  // are gone, and then the new one, written before its own. So it can be built again, and it is not taken for a whole one.
  for (const name of old) rmSync(path.join(folder, name), { force: true });
  mkdirSync(folder, { recursive: true });
  const unfinished = path.join(folder, UNFINISHED_MANIFEST);
  writeNew(unfinished, files.get(MANIFEST)!, ORDINARY);
  renameSync(unfinished, path.join(folder, MANIFEST));
  const write = (name: string, bytes: Uint8Array, mode: number) => {
    const file = path.join(folder, name);
    mkdirSync(path.dirname(file), { recursive: true });
    writeNew(file, bytes, mode);
  };
  for (const [name, bytes] of programs) write(name, bytes, EXECUTABLE);
  for (const [name, bytes] of files) if (name !== MANIFEST) write(name, bytes, ORDINARY);
}
