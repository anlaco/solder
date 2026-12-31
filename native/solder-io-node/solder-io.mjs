// Loads Solder's own VISA (DT-065), the addon `scripts/build-native.mjs` builds. Its functions answer
// promises with VISA's status codes: open(resource) → { session, status, nameOut }, write(session, bytes) →
// { count, status }, read(session, count) → { data, status }, close(session) → status, and, at once,
// attributes(session) (with `serial` on a serial session, DT-070), changeAttributes(session, { timeoutMs,
// terminationCharacter, terminationCharacterEnabled, baudRate, dataBits, parity, stopBits, flowControl,
// endModeForReads }), bytesAtPort(session) → { count, status } and sessionNamed(resource) → the session open on it or 0.
// The file functions (DT-067) answer LabVIEW's error codes, 0 for none:
// fileOpen(name, operation, access) → { refnum, error }, fileClose(refnum) → { name, error },
// fileWrite(refnum, bytes, convertEol) → error, fileWriteLines(refnum, lines, convertEol) → error,
// fileRead(refnum, count, convertEol) → { text, error }, fileReadLine(refnum, convertEol) → { text, error },
// fileReadLines(refnum, count) → { lines, error }, fileSize(refnum) → { size, error }, fileMoveToEnd(refnum) → error,
// fileDelete(name, entireHierarchy) → error, and, at once,
// fileName(refnum). libraryRequest(message) → the answer's message calls a native library for the Call Library Function
// Node (DT-080, DT-144; native/solder-io/src/library_request.rs), and setLibraryFolders(folders) says, for the whole
// process, where the libraries the add-ons bring are looked for first (DT-087). The memory bridge next to the addon is
// installed as it loads (DT-088 §4).

import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

/** The addon's file for a system and processor: one per platform, so a release can carry Linux's and Windows'. */
export const addonFileName = (platform = process.platform, arch = process.arch) => `solder-io-${platform}-${arch}.node`;

/** The folder electron-builder packs the app into: an archive, which only Electron's own `fs` and `require` read. */
const PACKED_APP_FOLDER = /([\\/])app\.asar([\\/])/;
/** Where electron-builder copies the files `asarUnpack` lists (package.json), as real files the system can load. */
const UNPACKED_APP_FOLDER = "$1app.asar.unpacked$2";

/**
 * The path of a native file beside this module, outside the archive when the app is installed (issue #23): the
 * system's loader (LoadLibraryExW, dlopen) cannot open a file inside `app.asar`. `windows` gives Windows' path on
 * any system, for the tests.
 */
export function nativeFilePath(relativePath, moduleUrl = import.meta.url, { windows = process.platform === "win32" } = {}) {
  return fileURLToPath(new URL(`./${relativePath}`, moduleUrl), { windows }).replace(PACKED_APP_FOLDER, UNPACKED_APP_FOLDER);
}

export const ADDON_PATH = nativeFilePath(addonFileName());

/**
 * The memory bridge's file on each system (DT-088 §4): the library that offers LabVIEW's memory functions, by LabVIEW's
 * names, to the libraries the Call Library Function Node loads. On Windows it is `lvrt.dll`, the module a library built
 * with LabVIEW's `labview.lib` looks them up in (measured, 2026-11-08).
 */
const MEMORY_BRIDGE_FILE = { linux: "libsolder_memory_bridge.so", darwin: "libsolder_memory_bridge.dylib", win32: "lvrt.dll" };

/** Where the memory bridge of a system and processor sits, beside the addon: a folder of its own, since its name is fixed. */
export const memoryBridgeRelativePath = (platform = process.platform, arch = process.arch) => `memory-bridge/${platform}-${arch}/${MEMORY_BRIDGE_FILE[platform]}`;

export const MEMORY_BRIDGE_PATH = nativeFilePath(memoryBridgeRelativePath());

let solderIo = null;

/**
 * Solder's VISA with the shape every host shares (core/runtime/io-protocol.mjs): the addon's operations,
 * with the bytes to write given as a Uint8Array, which a message port carries and a Buffer is not.
 */
export function loadSolderIo() {
  if (solderIo) return solderIo;
  const addon = createRequire(import.meta.url)(ADDON_PATH);
  // Before any library is loaded, so that a library that resizes handles finds the functions it calls. Without the
  // bridge, such a library does not load (error 12), as it would not outside LabVIEW; the others still run.
  const hasMemoryBridge = existsSync(MEMORY_BRIDGE_PATH);
  if (hasMemoryBridge) addon.installMemoryBridge(MEMORY_BRIDGE_PATH);
  // The library host is a built application's (DT-145 §3); the editor's Runs take it with the Rust host (its step 7).
  // Until then only the tests and the benches ask for it, by its program's path.
  const libraryHostProgram = process.env.SOLDER_LIBRARY_HOST;
  if (libraryHostProgram) addon.useLibraryHost(libraryHostProgram, hasMemoryBridge ? MEMORY_BRIDGE_PATH : undefined);
  const asBuffer = (bytes) => Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  solderIo = {
    ...addon,
    write: (session, bytes) => addon.write(session, asBuffer(bytes)),
    // An addon built before DT-128's amendment (the Windows one until it is rebuilt) knows no session by name.
    sessionNamed: addon.sessionNamed ?? (() => 0),
    fileWrite: (refnum, bytes, convertEol) => addon.fileWrite(refnum, asBuffer(bytes), convertEol),
    fileWriteLines: (refnum, lines, convertEol) => addon.fileWriteLines(refnum, lines.map(asBuffer), convertEol),
    libraryRequest: async (message) => {
      const answer = await addon.libraryRequest(asBuffer(message));
      return new Uint8Array(answer.buffer, answer.byteOffset, answer.byteLength).slice();
    },
    // The store of globals (DT-116): its bytes as a Uint8Array, which a message port carries.
    globalRead: (slot) => {
      const buffer = addon.globalRead(slot);
      return buffer == null ? null : new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength).slice();
    },
    globalWrite: (slot, bytes) => addon.globalWrite(slot, asBuffer(bytes)),
    globalInit: (slot, bytes) => addon.globalInit(slot, asBuffer(bytes)),
  };
  return solderIo;
}

/** The addon itself, for the engine (DT-114): wasmtime and its memories, beside Solder's I/O in the same file. */
export const loadEngineAddon = () => createRequire(import.meta.url)(ADDON_PATH);
