// The page every application shows (DT-145 §4), as files of its `panel` folder: application-page.ts and every module it
// imports, with their types deleted, since a web engine runs no TypeScript; and the styles, the panel's chosen one among
// them. The files keep their names and their places in the repository, so what is delivered can be compared with it.

import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { PANEL_STYLES, isPanelStyle } from "../../editor/src/front-panel/panel-style.mjs";
import type { ApplicationFiles } from "./application-files.ts";

const REPOSITORY = fileURLToPath(new URL("../..", import.meta.url));
const PAGE = "application/panel/application-page.ts";
const EDITOR_SOURCES = path.join(REPOSITORY, "editor/src");
/** The theme of the page around the panel: the editor's own by default. */
const THEME = "old-school.css";

/** The class of the canvas that every panel style dresses (DT-058). */
const PANEL_CLASS = "sd-panel";

/** An import or an export from another file; one of types alone is deleted with the types. */
const IMPORT = /^(?:import|export)\s(?!type\b)[^;]*?from\s+"(\.[^"]+)"|^import\s+"(\.[^"]+)"/gms;

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);
const slashes = (file: string): string => file.replaceAll(path.sep, "/");

/** The page's modules, from its own on: each file's path in the repository and its JavaScript. */
function modules(): Map<string, string> {
  const found = new Map<string, string>();
  const waiting = [PAGE];
  for (let file = waiting.pop(); file !== undefined; file = waiting.pop()) {
    if (found.has(file)) continue;
    const source = readFileSync(path.join(REPOSITORY, file), "utf8");
    const code = file.endsWith(".ts") ? stripTypeScriptTypes(source) : source;
    found.set(file, code);
    for (const [, from, alone] of code.matchAll(IMPORT)) waiting.push(slashes(path.join(path.dirname(file), from ?? alone)));
  }
  return found;
}

/** A sheet another imports, or a drawing or a font it names. */
const REFERENCE = /url\("([^":]+)"\)/g;

/** The styles: the editor's sheet, the theme and the panel's sheets, `panelStyle`'s as the chosen one, with all they name. */
function styles(panelStyle: keyof typeof PANEL_STYLES): ApplicationFiles {
  const { stylesheet } = PANEL_STYLES[panelStyle];
  const files: ApplicationFiles = new Map([
    ["application.css", new Uint8Array(readFileSync(path.join(REPOSITORY, "application/panel/application.css")))],
    ["themes/chosen.css", bytes("")],
    ["panel-styles/chosen.css", bytes(stylesheet ? `@import url("${stylesheet}");\n` : "")],
  ]);
  const waiting = ["styles.css", `themes/${THEME}`, "panel-styles/plain.css", ...(stylesheet ? [`panel-styles/${stylesheet}`] : [])];
  for (let file = waiting.pop(); file !== undefined; file = waiting.pop()) {
    if (files.has(file)) continue;
    const content = readFileSync(path.join(EDITOR_SOURCES, file));
    files.set(file, new Uint8Array(content));
    if (!file.endsWith(".css")) continue;
    for (const [, named] of content.toString("utf8").matchAll(REFERENCE)) waiting.push(slashes(path.join(path.dirname(file), named)));
  }
  return files;
}

/** The files of the `panel` folder but the panel's document, with the panel drawn in `panelStyle`. */
export function pageFiles(panelStyle: string): ApplicationFiles {
  if (!isPanelStyle(panelStyle)) throw new Error(`"${panelStyle}" is not a panel style.`);
  const page = readFileSync(path.join(REPOSITORY, "application/panel/index.html"), "utf8");
  // The canvas says its style, as the editor's does (window-view.mjs).
  const files: ApplicationFiles = new Map([["panel/index.html", bytes(page.replace(PANEL_CLASS, `${PANEL_CLASS} sd-style-${panelStyle}`))]]);
  for (const [file, code] of modules()) files.set(`panel/${file}`, bytes(code));
  for (const [file, content] of styles(panelStyle as keyof typeof PANEL_STYLES)) files.set(`panel/styles/${file}`, content);
  return files;
}
