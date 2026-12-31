// The windows' TypeScript (DT-135 §3). Chromium runs no TypeScript, so the solder:// scheme serves every .ts file with
// its types deleted. Node's stripping puts spaces where the types were, so each line and column a window runs is the
// one written, and no source map is needed. Node 26 still marks stripTypeScriptTypes experimental (it warns once): if
// it changes or goes, only this file changes, to `amaro`, the package Node uses inside, pinned.

import { readFile } from "node:fs/promises";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";

const TYPESCRIPT_EXTENSION = ".ts";

/** Whether solder:// serves `file` as TypeScript to be stripped. */
export const isTypeScript = (file) => path.extname(file) === TYPESCRIPT_EXTENSION;

/** The JavaScript a window runs for the TypeScript file `file`: its source with the types blanked out. */
export async function javascriptOfTypeScriptFile(file) {
  return stripTypeScriptTypes(await readFile(file, "utf8"));
}
