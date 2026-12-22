// Builds the programs every application built with `solder build` carries (DT-145 §3) for this system, and leaves them in
// application/programs/<system>, with the list of what they are made of. The screen's needs the web engine's headers: on
// Linux, the package libwebkit2gtk-4.1-dev.

import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { COMPONENTS, LIBRARY_HOST_PROGRAM, MEMORY_BRIDGE, PROGRAMS_FOLDER, RUN_PROGRAM, SCREEN_PROGRAM } from "../application/build/application-programs.ts";
import { isRunDirectly } from "./entry-point.mjs";

const REPOSITORY_ROOT = fileURLToPath(new URL("..", import.meta.url));
const SCREEN_FOLDER = path.join(REPOSITORY_ROOT, "native/solder-screen");
const WINDOWS = process.platform === "win32";

/** Each file of the folder: the crate that makes it, the folder of its workspace and what Cargo calls it. */
const PROGRAMS = [
  { file: RUN_PROGRAM, crate: "solder-runtime", workspace: REPOSITORY_ROOT, built: RUN_PROGRAM },
  { file: LIBRARY_HOST_PROGRAM, crate: "solder-library-host", workspace: REPOSITORY_ROOT, built: LIBRARY_HOST_PROGRAM },
  { file: MEMORY_BRIDGE, crate: "solder-memory-bridge", workspace: REPOSITORY_ROOT, built: WINDOWS ? "solder_memory_bridge.dll" : "libsolder_memory_bridge.so" },
  { file: SCREEN_PROGRAM, crate: "solder-screen", workspace: SCREEN_FOLDER, built: SCREEN_PROGRAM },
];

/**
 * What is delivered does not say in whose folder it was built: a panic's place would. A target folder of its own, since
 * other flags would have Cargo build everything again at each change from one to the other.
 */
const CARGO_HOME = process.env.CARGO_HOME ?? path.join(homedir(), ".cargo");
const FLAGS_SEPARATOR = "\x1f";
const ENVIRONMENT = {
  ...process.env,
  CARGO_ENCODED_RUSTFLAGS: [`--remap-path-prefix=${CARGO_HOME}=/cargo`, `--remap-path-prefix=${REPOSITORY_ROOT}=/solder/`].join(FLAGS_SEPARATOR),
  CARGO_TARGET_DIR: path.join(REPOSITORY_ROOT, "target/application"),
};

function cargo(workspace, ...options) {
  const { status, stdout } = spawnSync("cargo", options, { cwd: workspace, env: ENVIRONMENT, stdio: ["ignore", "pipe", "inherit"], encoding: "utf8" });
  if (status !== 0) throw new Error(`cargo ${options.join(" ")} failed in ${workspace}`);
  return stdout;
}

/** The components of `text`, lines `name vVERSION …|license` of `cargo tree`, each once and in order; where a crate of ours is on this disk is left out. */
export function componentsOf(text) {
  const components = new Map();
  for (const line of text.split("\n")) {
    const [, name, version, license] = /^(\S+) v(\S+).*\|(.*?)(?: \(\*\))?$/.exec(line) ?? [];
    if (name) components.set(`${name} ${version}`, { name, version, license });
  }
  return [...components].sort(([one], [other]) => (one < other ? -1 : 1)).map(([, component]) => component);
}

function buildProgram({ file, crate, workspace, built }) {
  cargo(workspace, "build", "--quiet", "--release", "--locked", "-p", crate);
  const target = path.join(PROGRAMS_FOLDER, file);
  mkdirSync(path.dirname(target), { recursive: true });
  copyFileSync(path.join(ENVIRONMENT.CARGO_TARGET_DIR, "release", built), target);
  return componentsOf(cargo(workspace, "tree", "--locked", "-p", crate, "--edges", "normal", "--prefix", "none", "--format", "{p}|{l}"));
}

if (isRunDirectly(import.meta.url)) {
  try {
    const components = Object.fromEntries(PROGRAMS.map((program) => [program.file, buildProgram(program)]));
    writeFileSync(path.join(PROGRAMS_FOLDER, COMPONENTS), `${JSON.stringify(components, null, 1)}\n`);
    console.log(`The programs of the applications are in ${PROGRAMS_FOLDER}`);
  } catch (error) {
    // What Cargo found wrong is already said.
    console.error(error.message);
    process.exitCode = 1;
  }
}
