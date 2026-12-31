// Builds Solder's own VISA for Node (DT-065) with Cargo and leaves it where `loadSolderIo` finds it, and Solder's own
// `nilvaiu` in the DAQ add-on's platform part (DT-087, amendment of 2026-11-13 §8).
// `--release` builds it optimized, as `npm run dist` needs; without it, the debug build of the tests.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isRunDirectly } from "./entry-point.mjs";
import { replaceFile } from "./replace-file.ts";
import { ADDON_RESOURCE_FOLDER } from "../core/model/addons.ts";
import { platformName } from "../editor/electron/installed-addons.mjs";
import { ADDON_PATH, MEMORY_BRIDGE_PATH, addonFileName, memoryBridgeRelativePath } from "../native/solder-io-node/solder-io.mjs";

const REPOSITORY_ROOT = fileURLToPath(new URL("..", import.meta.url));
const ADDON_CRATE = "solder-io-node";
/** The library that offers LabVIEW's memory functions to the libraries the addon loads (DT-088 §4). */
const MEMORY_BRIDGE_CRATE = "solder-memory-bridge";
/** Solder's own `nilvaiu`, the DAQ add-on's library (DT-087). */
const DAQ_LIBRARY_CRATE = "nilvaiu";
/** The program that loads other makers' libraries for a built application (DT-145 §3). */
const LIBRARY_HOST_CRATE = "solder-library-host";
const CRATES = [ADDON_CRATE, MEMORY_BRIDGE_CRATE, DAQ_LIBRARY_CRATE, LIBRARY_HOST_CRATE];

/** The library host's program as Cargo leaves it, which SOLDER_LIBRARY_HOST names (native/solder-io-node/solder-io.mjs). */
export const libraryHostProgram = ({ release = false } = {}) =>
  path.join(REPOSITORY_ROOT, "target", release ? "release" : "debug", `${LIBRARY_HOST_CRATE}${process.platform === "win32" ? ".exe" : ""}`);

/** The DAQ add-on part of this platform, whose `resource/` holds its library (addons/README.md). */
const daqLibraryFolder = () => path.join(REPOSITORY_ROOT, "addons", `daq-${platformName(process.platform, process.arch)}`, "1", ADDON_RESOURCE_FOLDER);

/** The file name Cargo gives a crate's `cdylib` on each operating system. */
function cargoLibraryFileName(crate, platform = process.platform) {
  const stem = crate.replaceAll("-", "_");
  const fileName = { linux: `lib${stem}.so`, darwin: `lib${stem}.dylib`, win32: `${stem}.dll` }[platform];
  if (!fileName) throw new Error(`no library file name known for ${platform}`);
  return fileName;
}

export function buildNative({ release = false } = {}) {
  const profileArguments = release ? ["--release"] : [];
  const crateArguments = CRATES.flatMap((crate) => ["-p", crate]);
  const { status } = spawnSync("cargo", ["build", "--quiet", ...crateArguments, ...profileArguments], { cwd: REPOSITORY_ROOT, stdio: "inherit" });
  if (status !== 0) throw new Error(`cargo build ${crateArguments.join(" ")} failed`);
  const built = (crate) => new URL(`target/${release ? "release" : "debug"}/${cargoLibraryFileName(crate)}`, `file://${REPOSITORY_ROOT}`);
  replaceFile(built(ADDON_CRATE), ADDON_PATH);
  mkdirSync(path.dirname(MEMORY_BRIDGE_PATH), { recursive: true });
  replaceFile(built(MEMORY_BRIDGE_CRATE), MEMORY_BRIDGE_PATH);
  mkdirSync(daqLibraryFolder(), { recursive: true });
  replaceFile(built(DAQ_LIBRARY_CRATE), path.join(daqLibraryFolder(), cargoLibraryFileName(DAQ_LIBRARY_CRATE)));
}

/**
 * The addons a release packs that this machine does not build (DT-062): Windows' is built in the Windows virtual
 * machine (`cargo build --release -p solder-io-node -p solder-memory-bridge`) and its `solder_io_node.dll` and
 * `solder_memory_bridge.dll` copied here as `solder-io-win32-x64.node` and `memory-bridge/win32-x64/lvrt.dll`.
 */
const ADDONS_BUILT_ELSEWHERE = [addonFileName("win32", "x64"), memoryBridgeRelativePath("win32", "x64")];

/** A name the addon registers only when it carries the engine (DT-114 §1): an older addon lacks it. */
export const ENGINE_EXPORT_NAME = "engineInstantiate";

/** Whether the addon file at `url` carries the engine, read from its bytes: Windows' cannot be loaded here. */
export const addonCarriesEngine = (url) => readFileSync(url).includes(Buffer.from(ENGINE_EXPORT_NAME));

/**
 * Fails when an addon the release packs is missing, since electron-builder would leave it out without a word, or when
 * one was built before the engine was in it (DT-114 §1): the release would run OVIs on V8 only on that system.
 */
export function requireReleaseAddons() {
  const addonUrl = (fileName) => new URL(`../native/solder-io-node/${fileName}`, import.meta.url);
  const missing = ADDONS_BUILT_ELSEWHERE.filter((fileName) => !existsSync(addonUrl(fileName)));
  if (missing.length) throw new Error(`The release needs ${missing.join(", ")} in native/solder-io-node/ (built in the Windows virtual machine).`);
  const withoutEngine = [addonFileName(), addonFileName("win32", "x64")].filter((fileName) => !addonCarriesEngine(addonUrl(fileName)));
  if (withoutEngine.length) throw new Error(`${withoutEngine.join(", ")} has no engine: build it again from this commit (in the Windows virtual machine for Windows).`);
}

if (isRunDirectly(import.meta.url)) {
  buildNative({ release: process.argv.includes("--release") });
  if (process.argv.includes("--for-release")) requireReleaseAddons();
}
