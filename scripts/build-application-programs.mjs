// Builds the programs every application built with `solder build` carries (DT-145 §3) for this system, and leaves them in
// application/programs/<system>, with the list of what they are made of. On Linux they are built on the oldest system they
// have to run on, Ubuntu 24.04 (DT-145 §4), since a program asks for the C library of the one it was built on; in a
// container, which also has the web engine's headers the screen needs:
//
//   distrobox create --name solder-build --image ubuntu:24.04 \
//     --additional-packages "build-essential pkg-config libwebkit2gtk-4.1-dev libgtk-3-dev libdbus-1-dev"
//   distrobox enter solder-build -- node scripts/build-application-programs.mjs

import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { COMPONENTS, LIBRARY_HOST_PROGRAM, MEMORY_BRIDGE, PROGRAMS_FOLDER, PROGRAMS_VERSION, RUN_PROGRAM, SCREEN_PROGRAM } from "../application/build/application-programs.ts";
import { isRunDirectly } from "./entry-point.mjs";
import { replaceFile } from "./replace-file.ts";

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
/** Microsoft's C library goes inside each program: a Windows with nothing installed may not have it. */
const STATIC_C_LIBRARY = WINDOWS ? ["-Ctarget-feature=+crt-static"] : [];
const ENVIRONMENT = {
  ...process.env,
  CARGO_ENCODED_RUSTFLAGS: [`--remap-path-prefix=${CARGO_HOME}=/cargo`, `--remap-path-prefix=${REPOSITORY_ROOT}=/solder/`, ...STATIC_C_LIBRARY].join(FLAGS_SEPARATOR),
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

/** The C library of Ubuntu 24.04. */
const NEWEST_GLIBC = [2, 39];

/** The versions of the C library that `symbols`, the output of `objdump -T`, asks for and Ubuntu 24.04 does not have. */
export function tooNewGlibc(symbols) {
  const versions = [...new Set(Array.from(symbols.matchAll(/GLIBC_(\d+)\.(\d+)/g), ([, major, minor]) => `${major}.${minor}`))];
  const [newestMajor, newestMinor] = NEWEST_GLIBC;
  return versions.filter((version) => {
    const [major, minor] = version.split(".").map(Number);
    return major > newestMajor || (major === newestMajor && minor > newestMinor);
  });
}

function requireOldGlibc(file) {
  const { status, stdout } = spawnSync("objdump", ["-T", file], { encoding: "utf8", maxBuffer: Infinity });
  if (status !== 0) throw new Error(`objdump could not read ${file}`);
  const versions = tooNewGlibc(stdout);
  if (versions.length) throw new Error(`${file} needs glibc ${versions.join(", ")}, newer than Ubuntu 24.04's: build it in the container this script names.`);
}

function buildProgram({ file, crate, workspace, built }) {
  cargo(workspace, "build", "--quiet", "--release", "--locked", "-p", crate);
  const target = path.join(PROGRAMS_FOLDER, file);
  mkdirSync(path.dirname(target), { recursive: true });
  const program = path.join(ENVIRONMENT.CARGO_TARGET_DIR, "release", built);
  if (process.platform === "linux") requireOldGlibc(program);
  replaceFile(program, target);
  return componentsOf(cargo(workspace, "tree", "--locked", "-p", crate, "--edges", "normal", "--prefix", "none", "--format", "{p}|{l}"));
}

if (isRunDirectly(import.meta.url)) {
  try {
    const components = Object.fromEntries(PROGRAMS.map((program) => [program.file, buildProgram(program)]));
    writeFileSync(path.join(PROGRAMS_FOLDER, COMPONENTS), `${JSON.stringify(components, null, 1)}\n`);
    writeFileSync(path.join(PROGRAMS_FOLDER, PROGRAMS_VERSION), `${JSON.parse(readFileSync(path.join(REPOSITORY_ROOT, "package.json"), "utf8")).version}\n`);
    console.log(`The programs of the applications are in ${PROGRAMS_FOLDER}`);
  } catch (error) {
    // What Cargo found wrong is already said.
    console.error(error.message);
    process.exitCode = 1;
  }
}
