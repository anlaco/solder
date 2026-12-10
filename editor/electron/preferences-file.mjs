// The application's preferences file (userData/preferences.json): one JSON object whose keys belong to different parts
// of Solder (the layout and the docked sizes of DT-101, the panel style of DT-058). It has one owner, so two parts never
// write the file over each other: each part reads its keys and hands back only those, and the rest is kept as it was,
// keys of a newer Solder included. Each part checks its own values; this file only stores them.

import path from "node:path";
import { readFile, writeFile } from "node:fs/promises";

/** The file in a userData folder. */
export const preferencesFileIn = (userDataFolder) => path.join(userDataFolder, "preferences.json");

/** The object a file's text holds: an empty one when there is no file yet, or it is broken or not an object. */
export function preferencesFromText(text) {
  try {
    const value = JSON.parse(text ?? "null");
    return value && typeof value === "object" && !Array.isArray(value) ? value : {};
  } catch {
    return {};
  }
}

/** The text written: the object, indented, with a final newline. */
export const preferencesToText = (preferences) => `${JSON.stringify(preferences, null, 2)}\n`;

/**
 * The preferences of `file`. `load()` reads it once at start-up; `values()` is what it holds; `update(keys)` merges
 * those keys and writes the file. Writes go one after another, so the last update is the one left on disk. A failed
 * write is not an error: a preference is a convenience, and Solder goes on with it in memory.
 */
export function createPreferencesFile(file, { read = readFile, write = writeFile } = {}) {
  let preferences = {};
  let writing = Promise.resolve();
  return {
    async load() {
      preferences = preferencesFromText(await read(file, "utf8").catch(() => null));
      return preferences;
    },
    values: () => preferences,
    update(keys) {
      preferences = { ...preferences, ...keys };
      const text = preferencesToText(preferences);
      writing = writing.then(() => write(file, text)).catch(() => {});
      return writing;
    },
  };
}
