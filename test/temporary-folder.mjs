// A folder for the files of a test, gone when its process ends: /tmp is memory on many computers, and the tests filled it.

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

/** A new empty folder whose name begins with `solder-<name>-`. */
export function temporaryFolder(name) {
  const folder = mkdtempSync(path.join(tmpdir(), `solder-${name}-`));
  process.on("exit", () => rmSync(folder, { recursive: true, force: true }));
  return folder;
}
