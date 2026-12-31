// Before the installers are packed (`npm run dist`): the programs an application carries are there for every system they are
// packed for, and are this version's. Without them the installed editor could not build an application (DT-145 step 9).

import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { PROGRAMS_VERSION, programsFolderOf } from "../application/build/application-programs.ts";
import { isRunDirectly } from "./entry-point.mjs";

/** The systems `npm run dist` packs for (package.json `build`), and the files each needs. */
const SYSTEMS = {
  "linux-x64": ["solder-run", "solder-screen", "solder-library-host", "memory-bridge/libsolder_memory_bridge.so", "components.json"],
  "win32-x64": ["solder-run.exe", "solder-screen.exe", "solder-library-host.exe", "memory-bridge/lvrt.dll", "components.json"],
};

/** What is wrong with the programs in `folderOf(system)` for the release `version`: a line for each, none when all are right. */
export function problemsOfPrograms(version, folderOf = programsFolderOf) {
  return Object.entries(SYSTEMS).flatMap(([system, files]) => {
    const folder = folderOf(system);
    const missing = files.filter((file) => !existsSync(path.join(folder, file)));
    if (missing.length) return [`${system}: ${missing.join(", ")} not found in ${folder}`];
    const versionFile = path.join(folder, PROGRAMS_VERSION);
    const built = existsSync(versionFile) ? readFileSync(versionFile, "utf8").trim() : "an unknown version";
    return built === version ? [] : [`${system}: the programs in ${folder} are of ${built}, not of ${version}`];
  });
}

if (isRunDirectly(import.meta.url)) {
  const { version } = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  const problems = problemsOfPrograms(version);
  for (const problem of problems) console.error(problem);
  if (problems.length) {
    console.error('Build them on each system with "node scripts/build-application-programs.mjs".');
    process.exitCode = 1;
  }
}
