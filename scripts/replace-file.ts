// Puts a new file in the place of another that a process may have loaded, as the scripts that build Solder's libraries need.

import { copyFileSync, renameSync, rmSync } from "node:fs";

/**
 * Copies `source` to `target` as a new file that takes the old one's name. Copied over it, a library an open editor has
 * loaded would change under it: Linux drops what the loader had relocated in memory, and the next thread that asks for
 * the library ends the process (the two crashes of 2026-12-31). The old file stays whole for whoever has it loaded.
 */
export function replaceFile(source: string | URL, target: string): void {
  const unfinished = `${target}.${process.pid}.new`; // beside it: a rename does not cross file systems
  try {
    copyFileSync(source, unfinished);
    renameSync(unfinished, target);
  } finally {
    rmSync(unfinished, { force: true });
  }
}
