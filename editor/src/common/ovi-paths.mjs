// Where the subOVIs of an OVI are, as paths (DT-045, spec/05 §12).
//
// A `subvi` node stores the path of the OVI file it calls relative to the file of
// its caller. A caller that has never been saved has no folder to be relative
// to, so it stores the absolute path and converts it when it is first saved.
// Pure and independent of the system: it works on strings, with `/` as the
// separator (a Windows path is read with its backslashes turned into `/`), so
// the page and the main process share it. An OVI of ovi.lib is stored by its
// symbolic `<ovilib>/…` path instead (DT-073, core/model/ovi-lib.ts), which a
// rebase leaves alone: it does not depend on where the caller is.

import { OPEN_OVI_REFERENCE, PATH_CONSTANT, STATIC_OVI_REFERENCE, oviPathOfConstant } from "../../../core/model/ovi-references.ts";
import { OVI_EXTENSIONS, isOviLibPath, oviLibPathFor, resolveOviLibPath } from "../../../core/model/ovi-lib.ts";
import { POLYMORPHIC_EXTENSION, isPolymorphicPath } from "../../../core/model/polymorphic.ts";
import { GLOBAL_VARIABLE } from "../../../core/model/global-variable.ts";
import { fileJsonText, parseFileJson } from "../../../core/model/file-json.ts";
import { collapse, isAbsolutePath, joinPath, splitPath, withSlashes, withinReach } from "./path-parts.ts";

export { isAbsolutePath };

/**
 * The extension an OVI is written with (DT-094), and the ones Solder wrote before it (DT-051's `.sdg`, the first
 * `.qvi`), which still open: a caller names its subOVIs with the extension they had, so an old file keeps it when it
 * is saved again in place.
 */
export { OVI_EXTENSIONS };
export const OVI_EXTENSION = OVI_EXTENSIONS[0];

/** Whether a path names an OVI file, with any of its extensions and in any case. */
export const isOVIFile = (path) => OVI_EXTENSIONS.some((extension) => path.toLowerCase().endsWith(extension));

/** An OVI's name without its extension, as the error chain and the debugger show it. */
export const withoutOVIExtension = (name) => OVI_EXTENSIONS.reduce((rest, extension) => (rest.toLowerCase().endsWith(extension) ? rest.slice(0, -extension.length) : rest), name);

/**
 * The path a save dialog gave, without the extension the dialog added to a name that already had one of `extensions`:
 * Linux's dialog wrote `first.ovi.ovi` for "first.ovi" typed with the OVI filter chosen (found under Xvfb,
 * labview-captures/reports/2026-11-22-files-tab-editor-try.md). A name typed with a doubled extension on purpose loses
 * the last one too: no Solder file is named so.
 */
export function withoutDoubledExtension(chosen, extensions) {
  const lower = chosen.toLowerCase();
  const added = extensions.find((extension) => lower.endsWith(extension) && extensions.some((first) => lower.slice(0, -extension.length).endsWith(first)));
  return added ? chosen.slice(0, -added.length) : chosen;
}

/** Where Save As writes the path the user chose: as it is if it already names an OVI file, with `.ovi` added if not. */
export function savePathFor(chosen) {
  const path = withoutDoubledExtension(chosen, OVI_EXTENSIONS);
  return isOVIFile(path) ? path : `${path}${OVI_EXTENSION}`;
}

/**
 * Where Save As writes a polymorphic OVI (DT-074): the path the user chose, with `.sdp` added if it does not end so.
 * LabVIEW writes a `.vi`; Solder's polymorphic OVI is a file of its own.
 */
export function polymorphicSavePathFor(chosen) {
  const path = withoutDoubledExtension(chosen, [POLYMORPHIC_EXTENSION]);
  return isPolymorphicPath(path) ? path : `${path}${POLYMORPHIC_EXTENSION}`;
}

/** What Save As proposes for a polymorphic OVI: its name with `.sdp`. */
export const polymorphicSaveProposal = (currentPath, name) => `${(currentPath ?? name).replace(/\.[^./\\]+$/, "")}${POLYMORPHIC_EXTENSION}`;

/** The stylesheet that goes with an OVI file (DT-058 §2): the same name with `.css`, next to it. */
export const companionStylesheetPath = (oviPath) => `${withoutOVIExtension(oviPath)}.css`;

/** `text`, a name given to something in a diagram, as a file's: without what a system does not take in one. */
export const fileNameFrom = (text) => text.replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").replace(/^[. ]+|[. ]+$/g, "");

/** What Save As proposes: the same name with `.ovi`, so an old `.sdg` or `.qvi` is offered under the new extension. */
export const saveAsProposal = (currentPath, name) => (currentPath ? `${withoutOVIExtension(currentPath)}${OVI_EXTENSION}` : `${withoutOVIExtension(name)}${OVI_EXTENSION}`);

/** The key of a saved OVI: its path with `/` as separator, whatever the system. */
export const pathKey = withSlashes;

/** The key of an OVI that has no file yet. It is not a path: it never contains a folder. */
export const untitledKey = (id) => `untitled:${id}`;

/**
 * Is this the key of an entry with no file yet? A type definition made by Make Type Def. is linked by it until it is
 * saved (DT-096 §3, DT-104 §1), so a link may hold one: it names the entry, never a place, and is never rebased.
 */
export const isUntitledKey = (key) => typeof key === "string" && key.startsWith("untitled:");

/** Does this key stand for an OVI saved in a file? */
export const isSavedKey = (key) => typeof key === "string" && isAbsolutePath(key);

/** The name an OVI goes by: its file name once saved, `untitledName` ("Untitled N") before (spec/04 Rule 21k). */
export const oviDisplayName = (key, untitledName) => (isSavedKey(key) ? withSlashes(key).split("/").pop() : untitledName);

/** The folder that holds a saved OVI, or nothing for an unsaved one. */
export function directoryOf(key) {
  if (!isSavedKey(key)) return "";
  const { root, segments } = splitPath(key);
  return joinPath({ root, segments: segments.slice(0, -1) });
}

/** The absolute path a caller (saved or not) names with `storedPath`, which is not one of ovi.lib. */
function namedPath(callerKey, storedPath) {
  if (isAbsolutePath(storedPath)) return joinPath(collapse(splitPath(storedPath)));
  const base = splitPath(directoryOf(callerKey));
  return joinPath(collapse({ root: base.root, segments: [...base.segments, ...splitPath(storedPath).segments] }));
}

/**
 * Where to look for the OVI that a caller (saved or not) refers to with `storedPath`; a `<ovilib>/…` path is resolved
 * against `oviLibRoot`, the ovi.lib folder of this Solder. An OVI on a server its caller is not on is not looked for there.
 */
export function resolveRelative(callerKey, storedPath, oviLibRoot = "") {
  if (isUntitledKey(storedPath)) return storedPath;
  if (isOviLibPath(storedPath)) {
    const resolved = resolveOviLibPath(storedPath, oviLibRoot);
    return isAbsolutePath(resolved) ? joinPath(collapse(splitPath(resolved))) : resolved;
  }
  return withinReach(namedPath(callerKey, storedPath), callerKey);
}

/** `target` written relative to the folder `directory`; if they are on different disks, the absolute path. */
export function relativeBetween(directory, target) {
  const from = splitPath(directory);
  const to = splitPath(target);
  if (from.root !== to.root) return joinPath(to);
  let shared = 0;
  while (shared < from.segments.length && shared < to.segments.length - 1 && from.segments[shared] === to.segments[shared]) shared++;
  const climbs = from.segments.length - shared;
  return [...Array(climbs).fill(".."), ...to.segments.slice(shared)].join("/");
}

/**
 * What a caller stores for a subOVI the user has chosen at `absolutePath`: the
 * symbolic path if it is in ovi.lib (`oviLibRoot`), else the path relative to
 * the caller if it has a file, and the absolute one if not.
 */
export function storedPathFor(callerKey, absolutePath, oviLibRoot = "") {
  const absolute = joinPath(collapse(splitPath(absolutePath)));
  const symbolic = oviLibPathFor(absolute, oviLibRoot);
  if (symbolic) return symbolic;
  return isSavedKey(callerKey) ? relativeBetween(directoryOf(callerKey), absolute) : absolute;
}

/**
 * The path a caller stored while it lived at `fromKey`, as it must be stored
 * once it lives at `toKey` (first save, or Save As to another folder). The
 * OVI it points to is the same one.
 */
export function rebaseStoredPath(storedPath, fromKey, toKey) {
  if (isOviLibPath(storedPath) || isUntitledKey(storedPath)) return storedPath;
  if (!isSavedKey(fromKey) && !isAbsolutePath(storedPath)) return storedPath;
  // An OVI with no file has no folder to be relative to: it holds the whole path, as one chosen in its dialog.
  if (!isSavedKey(toKey)) return namedPath(fromKey, storedPath);
  return relativeBetween(directoryOf(toKey), namedPath(fromKey, storedPath));
}

/** The blocks linked to an OVI by `config.vi`: a call, and a static reference (DT-181). */
const OVI_LINKED_BLOCKS = new Set(["subvi", STATIC_OVI_REFERENCE]);
const isSubOVINode = (node) => OVI_LINKED_BLOCKS.has(node?.tipo) && typeof node.config?.vi === "string";

/** An object's type definition link (DT-096), stored like a subOVI's path: relative to the OVI that follows it. */
const hasTypeDefinitionPath = (holder) => typeof holder?.typedef?.path === "string";

/** A node's configuration with its stored paths (subOVI, type definition) rebased; the same object when nothing moved. */
function rebasedConfig(node, fromKey, toKey) {
  let config = node.config;
  if (isSubOVINode(node)) config = { ...config, vi: rebaseStoredPath(config.vi, fromKey, toKey) };
  if (isLinkedGlobalNode(node)) config = { ...config, global: rebaseStoredPath(config.global, fromKey, toKey) };
  if (hasTypeDefinitionPath(config)) config = { ...config, typedef: { ...config.typedef, path: rebaseStoredPath(config.typedef.path, fromKey, toKey) } };
  const moved = config.vi !== node.config?.vi || config.global !== node.config?.global || config.typedef?.path !== node.config?.typedef?.path;
  return moved ? config : node.config;
}

/** A Global Variable linked to a global's file (DT-116 §2: its path is stored as a subOVI's; `null` for an untitled global). */
const isLinkedGlobalNode = (node) => node.tipo === GLOBAL_VARIABLE && typeof node.config?.global === "string";

/** The graph of an OVI with the subOVI and type definition paths of its nodes rebased from one location to another. */
export function rebaseGraph(g, fromKey, toKey) {
  let changed = false;
  const nodos = g.nodos.map((node) => {
    if (!node.config) return node;
    const config = rebasedConfig(node, fromKey, toKey);
    if (config === node.config) return node;
    changed = true;
    return { ...node, config };
  });
  return changed ? { ...g, nodos } : g;
}

/**
 * `g` with every object that follows the type definition at `fromKey` following it at `toKey` instead, stored as any
 * link of the OVI at `oviKey` is: relative to its file, or as it is while the OVI has none. An untitled type definition
 * that is saved moves its instances' links to its file (measured: "(typedef 'TDa.ctl'[non-strict])" after Save,
 * reports/2026-11-17-typedef-editor-entry.md Q5). The same graph when nothing followed it.
 */
export function relinkTypeDefinition(g, fromKey, toKey, oviKey) {
  const stored = isSavedKey(oviKey) && isSavedKey(toKey) ? relativeBetween(directoryOf(oviKey), toKey) : toKey;
  let changed = false;
  const nodos = g.nodos.map((node) => {
    const link = node.config?.typedef;
    if (typeof link?.path !== "string" || resolveRelative(oviKey, link.path) !== fromKey) return node;
    changed = true;
    return { ...node, config: { ...node.config, typedef: { ...link, path: stored } } };
  });
  return changed ? { ...g, nodos } : g;
}

/**
 * `g` with every Global Variable that links the global at `fromKey` linking it at `toKey`, stored as a subOVI's path:
 * relative to the OVI's file, or as it is while the OVI has none (DT-116 §2). The same graph when none linked it.
 */
export function relinkGlobal(g, fromKey, toKey, oviKey) {
  const stored = isSavedKey(oviKey) && isSavedKey(toKey) ? relativeBetween(directoryOf(oviKey), toKey) : toKey;
  let changed = false;
  const nodos = g.nodos.map((node) => {
    if (!isLinkedGlobalNode(node) || resolveRelative(oviKey, node.config.global) !== fromKey) return node;
    changed = true;
    return { ...node, config: { ...node.config, global: stored } };
  });
  return changed ? { ...g, nodos } : g;
}

/** `g` with every call to the untitled OVI `fromKey`, as Create SubOVI makes one (DT-164), a call to its file `toKey`. */
export function relinkSubOVI(g, fromKey, toKey, oviKey) {
  if (!g.nodos.some((node) => isSubOVINode(node) && node.config.vi === fromKey)) return g;
  const stored = isSavedKey(oviKey) && isSavedKey(toKey) ? relativeBetween(directoryOf(oviKey), toKey) : toKey;
  return { ...g, nodos: g.nodos.map((node) => (isSubOVINode(node) && node.config.vi === fromKey ? { ...node, config: { ...node.config, vi: stored } } : node)) };
}

/** `g` following the file an untitled type definition, global or subOVI (`fromKey`) was saved as, `toKey`. */
export const relinkUntitledFile = (g, fromKey, toKey, oviKey) => relinkSubOVI(relinkGlobal(relinkTypeDefinition(g, fromKey, toKey, oviKey), fromKey, toKey, oviKey), fromKey, toKey, oviKey);

/** Calls `visit` with every object of a file that holds a type definition link: front-panel items and node configurations. */
function eachFileTypeDefinitionHolder(value, visit) {
  if (Array.isArray(value)) return value.forEach((item) => eachFileTypeDefinitionHolder(item, visit));
  if (!value || typeof value !== "object") return;
  if (hasTypeDefinitionPath(value)) visit(value);
  for (const inner of Object.values(value)) eachFileTypeDefinitionHolder(inner, visit);
}

/** The paths of the type definitions (`.octl`, DT-096) an `.ovi` (as an object) follows, in the order they appear. */
export function typeDefinitionPathsInFile(file) {
  const paths = [];
  eachFileTypeDefinitionHolder([file["front-panel"], file["block-diagram"]], (holder) => paths.push(holder.typedef.path));
  return paths;
}

/** Calls `visit` with every call and static reference to an OVI of a `.qvi` as an object (its structures and frames included). */
function eachFileSubOVINode(value, visit) {
  if (Array.isArray(value)) return value.forEach((item) => eachFileSubOVINode(item, visit));
  if (!value || typeof value !== "object") return;
  if (OVI_LINKED_BLOCKS.has(value.type) && typeof value.config?.vi === "string") visit(value);
  for (const inner of Object.values(value)) eachFileSubOVINode(inner, visit);
}

/** The paths a `.qvi` (as an object) stores for its subOVIs, in the order they appear. */
export function subOVIPathsInFile(file) {
  const paths = [];
  eachFileSubOVINode(file["block-diagram"], (node) => paths.push(node.config.vi));
  return paths;
}

/** Calls `visit` with every Global Variable of an `.ovi` as an object that links a global's file (DT-116 §2). */
function eachFileGlobalNode(value, visit) {
  if (Array.isArray(value)) return value.forEach((item) => eachFileGlobalNode(item, visit));
  if (!value || typeof value !== "object") return;
  if (value.type === GLOBAL_VARIABLE && typeof value.config?.global === "string") visit(value);
  for (const inner of Object.values(value)) eachFileGlobalNode(inner, visit);
}

/** The paths an `.ovi` (as an object) stores for the globals its Global Variables link, in the order they appear. */
export function globalPathsInFile(file) {
  const paths = [];
  eachFileGlobalNode(file["block-diagram"], (node) => paths.push(node.config.global));
  return paths;
}

/** Calls `visit` with every node of an `.ovi` as an object, those inside its structures included. */
function eachFileNode(value, visit) {
  if (Array.isArray(value)) return value.forEach((item) => eachFileNode(item, visit));
  if (!value || typeof value !== "object") return;
  if (typeof value.type === "string") visit(value);
  for (const inner of Object.values(value)) eachFileNode(inner, visit);
}

/**
 * The whole paths of OVIs in the Path Constants of an `.ovi` (as an object) that opens references: one wired to Open OVI Reference brings
 * its OVI into the program (DT-181). Which are wired is seen when the hierarchy is loaded; one that cannot be read is no fault of the file.
 */
export function openedPathsInFile(file) {
  let opens = false;
  const paths = [];
  eachFileNode(file["block-diagram"], (node) => {
    if (node.type === OPEN_OVI_REFERENCE) opens = true;
    if (node.type === PATH_CONSTANT) paths.push(oviPathOfConstant(node.config?.default));
  });
  return opens ? paths.filter((path) => path !== null) : [];
}

/** The text of a `.qvi` with its subOVI paths rebased, formatted as the writer does (core/model/ovi-format.ts). */
export function rebaseText(text, fromKey, toKey) {
  const file = parseFileJson(text);
  if (file["solder-polymorphic"] !== undefined) return rebasePolymorphicText(file, text, fromKey, toKey);
  let changed = false;
  eachFileTypeDefinitionHolder([file["front-panel"], file["block-diagram"]], (holder) => {
    const rebased = rebaseStoredPath(holder.typedef.path, fromKey, toKey);
    if (rebased === holder.typedef.path) return;
    holder.typedef.path = rebased;
    changed = true;
  });
  eachFileSubOVINode(file["block-diagram"], (node) => {
    const vi = rebaseStoredPath(node.config.vi, fromKey, toKey);
    if (vi === node.config.vi) return;
    node.config.vi = vi;
    changed = true;
  });
  eachFileGlobalNode(file["block-diagram"], (node) => {
    const global = rebaseStoredPath(node.config.global, fromKey, toKey);
    if (global === node.config.global) return;
    node.config.global = global;
    changed = true;
  });
  return changed ? fileJsonText(file) : text;
}

/**
 * The text of an `.ovi` whose objects that follow the untitled type definition `fromKey` follow its file at `toKey`
 * instead, written as that absolute path: `rebaseText` then stores it relative to the OVI's file. For an OVI with no page
 * to follow the save itself (closed with Defer Decision); an open one follows it in its page (`relinkTypeDefinition`).
 */
export function relinkTypeDefinitionText(text, fromKey, toKey) {
  const file = parseFileJson(text);
  let changed = false;
  eachFileTypeDefinitionHolder([file["front-panel"], file["block-diagram"]], (holder) => {
    if (holder.typedef.path !== fromKey) return;
    holder.typedef.path = toKey;
    changed = true;
  });
  return changed ? fileJsonText(file) : text;
}

/** The text of an `.ovi` whose Global Variables that link the untitled global `fromKey` link its file at `toKey` (DT-116 §8). */
export function relinkGlobalText(text, fromKey, toKey) {
  const file = parseFileJson(text);
  let changed = false;
  eachFileGlobalNode(file["block-diagram"], (node) => {
    if (node.config.global !== fromKey) return;
    node.config.global = toKey;
    changed = true;
  });
  return changed ? fileJsonText(file) : text;
}

/** The text of an `.ovi` whose calls to the untitled OVI `fromKey` call its file at `toKey` (DT-164). */
export function relinkSubOVIText(text, fromKey, toKey) {
  const file = parseFileJson(text);
  let changed = false;
  eachFileSubOVINode(file["block-diagram"], (node) => {
    if (node.config.vi !== fromKey) return;
    node.config.vi = toKey;
    changed = true;
  });
  return changed ? fileJsonText(file) : text;
}

/** The text of an `.ovi` that follows the file an untitled type definition, global or subOVI (`fromKey`) was saved as, `toKey`. */
export const relinkUntitledFileText = (text, fromKey, toKey) => relinkSubOVIText(relinkGlobalText(relinkTypeDefinitionText(text, fromKey, toKey), fromKey, toKey), fromKey, toKey);

/** A `.sdp` with the paths of its instances rebased (they are stored relative to the `.sdp`, like a caller's subOVIs). */
function rebasePolymorphicText(file, text, fromKey, toKey) {
  let changed = false;
  for (const instance of file.instances ?? []) {
    if (typeof instance?.ovi !== "string") continue;
    const rebased = rebaseStoredPath(instance.ovi, fromKey, toKey);
    if (rebased === instance.ovi) continue;
    instance.ovi = rebased;
    changed = true;
  }
  return changed ? fileJsonText(file) : text;
}

/**
 * The paths a file (as an object) stores for what it calls: a polymorphic OVI (DT-074) its instances, each stored
 * relative to the `.sdp`; an OVI its subOVIs and the type definitions it follows (DT-096); a `.octl`, nothing.
 */
export function storedCalleePaths(key, file) {
  if (isPolymorphicPath(key)) return Array.isArray(file.instances) ? file.instances.map((instance) => instance?.ovi).filter((path) => typeof path === "string") : [];
  return [...subOVIPathsInFile(file), ...globalPathsInFile(file), ...typeDefinitionPathsInFile(file)];
}

/**
 * Reads an OVI and, one level after another, every subOVI it calls: `readText(key)`
 * gives the text of a file or `null`; `oviLibRoot` is where `<ovilib>` paths lead. Returns `{ texts, missing }`, with the
 * text of each file that was found by its key (the absolute path) and the keys
 * that could not be read. Whoever opens the hierarchy in the page passes the
 * result to `loadHierarchy`, which cannot read the disk (core/model/hierarchy.ts).
 */
export async function readHierarchyTexts(rootKey, rootText, readText, oviLibRoot = "") {
  const texts = {};
  const missing = [];
  const visited = new Set([rootKey]);
  const queue = [{ key: rootKey, text: rootText }];
  while (queue.length) {
    const { key, text } = queue.shift();
    let file;
    try {
      file = JSON.parse(text);
    } catch {
      continue;
    }
    const opened = openedPathsInFile(file);
    for (const stored of [...storedCalleePaths(key, file), ...opened]) {
      const calleeKey = resolveRelative(key, stored, oviLibRoot);
      if (visited.has(calleeKey)) continue;
      visited.add(calleeKey);
      const calleeText = await readText(calleeKey);
      if (calleeText === null) missing.push(...(opened.includes(stored) ? [] : [calleeKey]));
      else {
        texts[calleeKey] = calleeText;
        queue.push({ key: calleeKey, text: calleeText });
      }
    }
  }
  return { texts, missing };
}
