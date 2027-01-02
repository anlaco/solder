// The main process: serves the editor and opens the two windows of each OVI, the
// Front Panel and the Block Diagram, as LabVIEW does. Several VIs can be open at
// once (DT-045), each with its own windows, its own file and its own unsaved
// changes.
//
// The page is served over a protocol of its own, `solder://`, and not from
// file://: so ES modules and the inventory's `fetch` work as in a browser.

import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { app, BaseWindow, BrowserWindow, dialog, ipcMain, Menu, MessageChannelMain, net, protocol, screen, shell, utilityProcess, webContents } from "electron";
import { POLYMORPHIC_EXTENSION, isPolymorphicPath } from "../../core/model/polymorphic.ts";
import { CONTROL_FILE_EXTENSION, isControlPath, kindOfText } from "../../core/model/type-definition.ts";
import { isGlobalText } from "../../core/model/global-variable.ts";
import { OVI_EXTENSIONS, fileNameFrom, isOVIFile, isUntitledKey, pathKey, polymorphicSavePathFor, polymorphicSaveProposal, readHierarchyTexts, rebaseText, relinkUntitledFileText, saveAsProposal, savePathFor, untitledKey, withoutDoubledExtension } from "../src/common/ovi-paths.mjs";
import { closeAllDialogText, closeAllOrder, closeDialogText, waitsForRun } from "./close-flow.mjs";
import { ABORT_BUTTONS, abortRunningDialogText, confirmExit, exitDialogText } from "./exit-flow.mjs";
import { SAVE_ANSWERS, askAboutEach, saveQuestionBox, saveQuestionReply, SAVE_BUTTONS, SAVE_BUTTON_ANSWERS, leavingMemoryText } from "./save-questions.mjs";
import { moveOVIFile, rebaserFor } from "./ovi-file-rename.mjs";
import { createProjectManager } from "./project-manager.mjs";
import { PROJECT_EXTENSION, isProjectPath } from "../../core/model/project.ts";
import { newOVIBounds, otherWindowKind, tiledBounds } from "./window-layout.mjs";
import { CONTROL_EDITOR_WINDOW_SIZE, MADE_TYPE_DEFINITION_WINDOW_SIZE, NEW_CONTROL_WAYS, SELECT_CONTROL_DIALOG, controlEditorPosition, customizedControlEntry, followFirstObject, newControlEntry } from "./new-controls.mjs";
import { restoredBounds, savedWindows, windowRecord, withWindows } from "./saved-windows.mjs";
import { CHOSEN_THEME_ROUTE, THEMES, chosenThemeName } from "./theme.mjs";
import { CHOSEN_PANEL_STYLE_ROUTE, PANEL_STYLES } from "../src/front-panel/panel-style.mjs";
import { createPanelStyleManager } from "./panel-style-manager.mjs";
import { createContextHelpWindow } from "./context-help-window.ts";
import { createExplainErrorWindow } from "./explain-error-window.ts";
import { createOptionsDialog } from "./options-dialog.mjs";
import { createApplicationBuilds } from "./application-builds.ts";
import { createElectronBuildHost, runApplication } from "./electron-builds.ts";
import { createProjectBuilds } from "./project-builds.ts";
import { createSpecificationDialog } from "./specification-dialog.ts";
import { PROGRAMS_FOLDER } from "../../application/build/application-programs.ts";
import { emptyStartState, nextCarouselPage, parseStartState, rememberFile } from "../src/getting-started/start-state.mjs";
import { CONTROL_WINDOW_KIND, ENTRY_KINDS, OVI_FORMAT, POLYMORPHIC_WINDOW_KIND, WINDOW_KINDS, createRegistry, hasOviWindows, isDirty, primaryWindowKind, recordChange, recordSave, oviName, windowKindsOf, windowTitle } from "./ovi-registry.mjs";
import { changesWhatCallersSee, memoryFirstReader } from "./memory-first.mjs";
import { appliedTextOf, applyControl, editChangesCallers, publishSavedControl } from "./type-definition-publishing.mjs";
import { FOLLOW } from "../src/common/type-definition-publishing.mjs";
import { broadcast, createLayoutManager } from "./layout-manager.mjs";
import { createPreferencesFile, preferencesFileIn } from "./preferences-file.mjs";
import { dialogOwner, hostWindowOf } from "./page-window.mjs";
import { readWindowStyle, watchWindowStyle } from "./window-style.mjs";
import { createInstrumentIoProcess } from "./instrument-io-process.mjs";
import { createRunHolds } from "./run-holds.mjs";
import { createRunErrorDialogs, electronDialogHost } from "./run-error-dialogs.ts";
import { createGlobalMemory, keysInMemory } from "./global-memory.mjs";
import { chosenFileOf, chosenFilesOf, confirmationBoxFor, confirmedBy, fileDialogFor, folderAfter, systemDialogFor } from "./file-dialog-options.mjs";
import { UPDATE_BUTTONS, UPDATE_BUTTON_ANSWERS, checkForUpdatesAtStart, shouldCheckForUpdates } from "./update-check.mjs";
import { ADDON_LIBRARY_FOLDERS_VARIABLE, loadInstalledAddons } from "./installed-addons.mjs";
import { mergeAddonPalettes } from "../../core/model/palette.ts";
import { registerRunReservations } from "./run-reservations.mjs";
import { DEFER_ANSWERS, DEFER_BUTTONS, DEFER_BUTTON_ANSWERS, canDefer, heldInMemoryText, releasedBy, isCalledByAnother } from "./deferred-close.mjs";
import { UPDATE_KEYS } from "./update-keys.ts";
import { checkUpdateSignature } from "./update-signature.ts";
import { runEngineAskedFor } from "./run-engine.mjs";
import { guardEveryPage } from "./navigation-guard.mjs";
import { refuseEveryPermission } from "./page-permissions.ts";
import { closeDebuggingPort } from "./debugging-port.ts";
import { isTypeScript, javascriptOfTypeScriptFile } from "./typescript-source.mjs";
import { findForeignFormats, goesOnToSaveAs, isForeignFile, readForeignText, saveForeignQuestion } from "./foreign-documents.ts";
import { NEW_FILES_BUTTONS, createSaveGuard, createTextWaiters, saveUntitledDefinitionsFirst, untitledDefinitionsOf } from "./unsaved-files.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
// Solder's library of OVIs (DT-073): next to the repository's editor while developing, and among the application's
// resources (outside the archive, so that it can be written where the installation allows it) once installed.
const OVI_LIB_ROOT = pathKey(app.isPackaged ? path.join(process.resourcesPath, "ovi.lib") : path.join(HERE, "../../ovi.lib"));
// What `<ovilib>/…` paths are resolved with (DT-081): ovi.lib alone, or a locator over ovi.lib and the ovi.lib folder of
// every add-on installed. Read once at start-up, so a newly installed add-on appears after restarting Solder.
const INSTALLED_ADDONS = loadInstalledAddons({
  oviLibRoot: OVI_LIB_ROOT,
  nodePlatform: process.platform,
  architecture: process.arch,
  homeDirectory: os.homedir(),
  environment: process.env,
  solderVersion: app.getVersion(),
  normalizePath: pathKey,
});
for (const { folder, problem } of INSTALLED_ADDONS.problems) console.warn(`Add-on skipped (${folder}): ${problem}`);
const OVI_LIB = INSTALLED_ADDONS.oviLib;
const EDITOR = path.resolve(HERE, "..");
/** Solder's own icon (build/icon.svg, rasterized to build/icon.png); Windows takes it from the executable. */
const APP_ICON = path.resolve(EDITOR, "../build/icon.png");
/** LabVIEW's inventory (DT-035): the only source of what is done. */
const INVENTORY = path.resolve(EDITOR, "../docs/schema/inventario-labview.json");
/** The block catalog: the only source of terminals (spec/03, rule 3). */
const CATALOG = path.resolve(EDITOR, "../docs/schema/blocks.json");
/** The properties of the Property Node (DT-072). */
const PROPERTIES = path.resolve(EDITOR, "../docs/schema/properties.json");
const OUTSIDE = { "/inventario.json": INVENTORY, "/blocks.json": CATALOG, "/properties.json": PROPERTIES };
/** The core (DT-039): the page and the command line import it, so it lives outside the editor. */
const CORE = path.resolve(EDITOR, "../core");

const MEDIA_TYPES = {
  ".html": "text/html",
  ".mjs": "text/javascript",
  ".js": "text/javascript",
  // Served with its types deleted (DT-135 §3, servedBody).
  ".ts": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  // The fonts a panel style brings with it (panel-styles/gummy/).
  ".ttf": "font/ttf",
  ".woff2": "font/woff2",
};

const THEME = THEMES[chosenThemeName(process.env.SOLDER_THEME, app.isPackaged)];
const THEMES_DIRECTORY = path.join(EDITOR, "src", "themes");
const PANEL_STYLES_DIRECTORY = path.join(EDITOR, "src", "panel-styles");

// Every page and worker of the editor is cross-origin isolated: a Run's threads share one WebAssembly
// memory, and Chromium gives a SharedArrayBuffer only to an isolated page (DT-063 §3). The editor loads
// nothing from another origin, so nothing has to opt in.
const CROSS_ORIGIN_ISOLATION = { "cross-origin-opener-policy": "same-origin", "cross-origin-embedder-policy": "require-corp" };

/** A response of the solder:// scheme, with the isolation headers. */
const editorResponse = (body, { status = 200, type, headers = {} } = {}) =>
  new Response(body, { status, headers: { ...CROSS_ORIGIN_ISOLATION, ...(type && { "content-type": type }), ...headers } });

protocol.registerSchemesAsPrivileged([
  { scheme: "solder", privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

function serve() {
  protocol.handle("solder", async (request) => {
    const route = decodeURIComponent(new URL(request.url).pathname);
    if (route === CHOSEN_THEME_ROUTE) return chosenThemeStylesheet();
    if (route === CHOSEN_PANEL_STYLE_ROUTE) return chosenPanelStylesheet();
    const root = route.startsWith("/core/") ? path.dirname(CORE) : EDITOR;
    const file = OUTSIDE[route] ?? path.normalize(path.join(root, route === "/" ? "index.html" : route));
    if (!Object.values(OUTSIDE).includes(file) && !file.startsWith(EDITOR + path.sep) && !file.startsWith(CORE + path.sep)) {
      return editorResponse("outside the editor", { status: 403 });
    }
    let body;
    try {
      body = await servedBody(route, file);
    } catch (error) {
      // A .ts with syntax that cannot be deleted (DT-135 §1) says so, instead of passing for a missing file: Node's
      // stripping fails with an ERR_ code, reading a file with a system one (ENOENT, EISDIR...).
      if (!error.code?.startsWith("ERR_")) return editorResponse("not found", { status: 404 });
      return editorResponse(`${route}: ${error.message}`, { status: 500 });
    }
    return editorResponse(body, { type: MEDIA_TYPES[path.extname(file)] ?? "application/octet-stream" });
  });
}

/** What solder:// serves for `file`: the inventory with the add-ons' palettes, a .ts as JavaScript, else the file. */
async function servedBody(route, file) {
  if (route === "/inventario.json") return inventoryWithAddonPalettes();
  if (isTypeScript(file)) return javascriptOfTypeScriptFile(file);
  return readFile(file);
}

/**
 * The inventory with the palettes that add-ons bring (DT-086): the hole that names a palette file is filled when an
 * add-on provides it, so the page draws it with the code it already has. The file as it is when there are none.
 */
async function inventoryWithAddonPalettes() {
  const text = await readFile(INVENTORY, "utf8");
  if (Object.keys(INSTALLED_ADDONS.menuFiles).length === 0) return text;
  const { inventory, problems } = mergeAddonPalettes(JSON.parse(text), INSTALLED_ADDONS.menuFiles);
  for (const { file, problem } of problems) console.warn(`Add-on palette skipped (${file}): ${problem}`);
  return JSON.stringify(inventory);
}

/** The sheet of the chosen theme, served after old-school.css; Old School has none and gets an empty one. */
async function chosenThemeStylesheet() {
  const css = THEME.stylesheet ? await readFile(path.join(THEMES_DIRECTORY, THEME.stylesheet)) : "";
  return editorResponse(css, { type: MEDIA_TYPES[".css"] });
}

/** The sheet of the chosen panel style, served after plain.css; a style with no sheet of its own shows as Plain. */
async function chosenPanelStylesheet() {
  const { stylesheet } = PANEL_STYLES[panelStyles.current()];
  const css = stylesheet ? await readFile(path.join(PANEL_STYLES_DIRECTORY, stylesheet)) : "";
  // The same address serves another sheet once the style is changed in Options, so it is never cached.
  return editorResponse(css, { type: MEDIA_TYPES[".css"], headers: { "cache-control": "no-store" } });
}

// SOLDER_TAMANO=<width>x<height>: the size of the client area of the windows, to compare with the captures.
const CAPTURE_CLIENT_SIZE = process.env.SOLDER_TAMANO?.split("x").map(Number);

/** The windows of a new OVI: Front Panel in front, Block Diagram behind it (REPORT.md §4), the OVI opened as number `index`. */
function boundsForNewOVI(index) {
  const bounds = newOVIBounds(screen.getPrimaryDisplay().workArea, index);
  if (!CAPTURE_CLIENT_SIZE) return bounds;
  const [width, height] = CAPTURE_CLIENT_SIZE;
  return Object.fromEntries(Object.entries(bounds).map(([kind, place]) => [kind, { ...place, width, height }]));
}

/** A window of an OVI: a page that floats in its own window or sits in the docked one (DT-101). */
function createWindow(entry, kind, bounds) {
  return layouts.createPage({
    frame: { ...bounds, minWidth: 700, minHeight: 360, useContentSize: !!CAPTURE_CLIENT_SIZE, title: windowTitle(entry, kind) },
    url: `solder://editor/index.html?ventana=${kind}&vi=${entry.id}&panelStyle=${panelStyles.current()}`,
    kind,
    group: entry.id,
  });
}

/**
 * SOLDER_CAPTURAS=<directory>: saves the two windows of the first OVI as PNG and
 * quits. With SOLDER_PALETA=x,y, first opens the diagram's palette with a right
 * click at that point; with SOLDER_CLICS=<id> <id>…, then clicks those
 * inventory elements, for example a folder, to open its subpalette. It is what
 * the pixel-by-pixel comparisons with LabVIEW use.
 */
async function capture(windows, directory) {
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  await Promise.all(
    Object.values(windows).map(
      (window) => new Promise((resolve) => (window.webContents.isLoading() ? window.webContents.once("did-finish-load", resolve) : resolve())),
    ),
  );
  await wait(1000);
  if (process.env.SOLDER_PALETA) {
    const [x, y] = process.env.SOLDER_PALETA.split(",").map(Number);
    await windows["block-diagram"].webContents.executeJavaScript(
      `document.elementFromPoint(${x}, ${y}).dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: ${x}, clientY: ${y} }))`,
    );
    await wait(400);
  }
  for (const id of (process.env.SOLDER_CLICS ?? "").split(/\s+/).filter(Boolean)) {
    await windows["block-diagram"].webContents.executeJavaScript(
      `document.querySelector('[data-id="${id}"]')?.dispatchEvent(new MouseEvent("click", { bubbles: true }))`,
    );
    await wait(300);
  }
  await mkdir(directory, { recursive: true });
  for (const [kind, window] of Object.entries(windows)) {
    const image = await window.webContents.capturePage();
    await writeFile(path.join(directory, `${kind}.png`), image.toPNG());
  }
  app.quit();
}

// ——— The OVIs that are open ———
//
// The two windows of an OVI are the same OVI: here we remember where it is saved
// and how it was when it was saved. If what the windows report differs, there
// are unsaved changes: the title carries an asterisk, as in LabVIEW, and before
// losing them the editor asks (spec/05 rule 41). ovi-registry.mjs has the rules;
// this file has the windows.

const registry = createRegistry();
/** OVI texts as a caller reaches them: an open OVI's, with its unsaved edits, before the file's (issue #20). */
const readOVIText = memoryFirstReader(registry, readTextOrNull);

/**
 * Tells the other windows that an OVI's content changed in memory, so its callers redraw and run it as it is now. For a
 * type definition, `follow` (type-definition-publishing.mjs) says whether its instances apply what it says or only check
 * it. An untitled type definition, and an untitled global (DT-116), are linked by their untitled keys, so they are
 * announced too (tried in the editor: a deferred Global 1's new item never reached its node's Select Item).
 */
function announceEdit(entry, follow) {
  if (!entry.path && !LINKED_WHILE_UNTITLED.has(entry.kind)) return;
  for (const contents of webContents.getAllWebContents()) {
    if (!contents.isDestroyed() && oviOfContents.get(contents.id)?.entry.id !== entry.id) contents.send("ovi:edited", { id: entry.id, key: keyOf(entry), follow });
  }
}
/** The kinds of entry that callers link by their untitled key before they have a file. */
const LINKED_WHILE_UNTITLED = new Set([ENTRY_KINDS.CONTROL, ENTRY_KINDS.GLOBAL]);
/** Open OVI id → `{ entry, windows: { kind: PageWindow or BrowserWindow }, closing, calls }`; `calls`, the keys its hierarchy calls. */
const openOVIs = new Map();
/**
 * The OVIs closed with Defer Decision (deferred-close.mjs): their windows are gone, their entries stay in the registry
 * with their unsaved changes, which their callers go on using, until the last caller closes. Id → entry.
 */
const deferredEntries = new Map();
/** Saves that wait for an OVI's page to report its text again (unsaved-files.mjs). */
const textWaiters = createTextWaiters();
/** A save in progress of each entry (unsaved-files.mjs): a second one is not started while the first still asks. */
const saveGuard = createSaveGuard();
/** LabVIEW's floating windows or Solder's docked window (DT-101): the OVIs' and projects' pages come from here. */
/** The application's preferences (preferences-file.mjs): the docked view's and the panel style's. */
const preferences = createPreferencesFile(preferencesFileIn(app.getPath("userData")));
/** The panel style of the editor (DT-058), chosen in Tools ▸ Options. */
const panelStyles = createPanelStyleManager({
  preferences,
  isPackaged: app.isPackaged,
  environmentValue: process.env.SOLDER_PANEL_STYLE,
  broadcast: (channel, ...values) => broadcast(channel, ...values),
  warn: (message) => console.warn(message),
});
/** Tools ▸ Options (options-dialog.mjs). */
const optionsDialog = createOptionsDialog({ BrowserWindow, ipcMain, backgroundColor: THEME.windowBackground.color, icon: APP_ICON, preload: path.join(HERE, "preload.cjs") });
/** Building applications (DT-145 step 9): the Properties dialog of a build specification, the builds and their windows. */
const DIALOG_LOOK = { backgroundColor: THEME.windowBackground.color, icon: APP_ICON, preload: path.join(HERE, "preload.cjs") };
/** Help ▸ Show Context Help (DT-162). */
const contextHelp = createContextHelpWindow({ BrowserWindow, ipcMain, preferences, broadcast, screenAreaOf: (bounds) => screen.getDisplayMatching(bounds).workArea, ...DIALOG_LOOK });
/** Help ▸ Explain Error... (DT-163). */
const explainError = createExplainErrorWindow({ BrowserWindow, ipcMain, ...DIALOG_LOOK });
const specificationDialog = createSpecificationDialog({ BrowserWindow, dialog, ipcMain, ...DIALOG_LOOK });
const buildHost = createElectronBuildHost({ BrowserWindow, ipcMain, shell, fork: (modulePath) => utilityProcess.fork(modulePath, [], { serviceName: "Solder application build" }), ...DIALOG_LOOK });
/** Solder's programs for the applications: the installer leaves them among the resources (package.json `extraResources`). */
const APPLICATION_PROGRAMS = app.isPackaged ? path.join(process.resourcesPath, "application-programs") : PROGRAMS_FOLDER;
const projectBuilds = createProjectBuilds({
  builds: createApplicationBuilds(buildHost),
  editSpecification: specificationDialog.edit,
  oviTexts: async (key) => {
    const text = await readOVIText(key);
    return text === null ? {} : { [key]: text, ...(await readHierarchyTexts(key, text, readOVIText, OVI_LIB)).texts };
  },
  buildSettings: () => ({ programsFolder: APPLICATION_PROGRAMS, panelStyle: panelStyles.current(), solder: app.getVersion(), oviLibRoot: OVI_LIB_ROOT }),
  run: (program) => runApplication(program, (message) => dialog.showErrorBox("Run", `${program}: ${message}`)),
  explore: buildHost.explore,
  say: (owner, title, message) => dialog.showMessageBox(owner, { type: "info", title, message, buttons: ["OK"] }),
});
/** A Run's error dialogs, each a window of its own (run-error-dialogs.ts, DT-137). */
const runErrorDialogs = createRunErrorDialogs(
  electronDialogHost({ BrowserWindow, screen, hostOf: dialogOwner, icon: APP_ICON, backgroundColor: THEME.windowBackground.color, preload: path.join(HERE, "preload.cjs") }),
);
const layouts = createLayoutManager({
  preferences,
  backgroundColor: THEME.windowBackground.color,
  icon: APP_ICON,
  webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(HERE, "preload.cjs") },
  tabLabel: (id) => {
    const entry = openOVIs.get(id)?.entry;
    return entry ? `${oviName(entry)}${isDirty(entry) ? " *" : ""}` : "";
  },
  closeOVI: (id) => {
    const open = openOVIs.get(id);
    if (open) primaryWindow(open).close();
  },
  exit: () => exitApplication(),
});
/** Web contents id → the open OVI whose window it is. */
const oviOfContents = new Map();
/**
 * The Project Explorer windows and their dialogs (DT-099): project-manager.mjs has them; the main process lends what they
 * share with the OVIs: the theme, the windows that are open and the Getting Started window.
 */
const projects = createProjectManager({
  backgroundColor: THEME.windowBackground.color,
  appIcon: APP_ICON,
  preload: path.join(HERE, "preload.cjs"),
  quitting: () => quitting,
  captureMode: () => !!process.env.SOLDER_CAPTURAS,
  anyDocumentOpen: () => anyDocumentOpen(),
  openNewOVI: () => openNewOVI(),
  openOVIEntries: () => [...openOVIs.values()].map((open) => open.entry),
  oviWindowList: () => oviWindowList(),
  activateOVIWindow: (key) => activateOVIWindow(key),
  hideGettingStarted: () => gettingStarted?.hide(),
  createPage: (options) => layouts.createPage(options),
  afterLastProjectClosed: () => afterLastProjectClosed(),
  openNewOVIIn: (project) => openNewOVIIn(project),
  openNewTypeDefinitionIn: (project) => openNewControl({ way: NEW_CONTROL_WAYS.PROJECT_TYPE_DEFINITION, project }),
  openPathIn: (filePath, project, owner) => openPathIn(filePath, project, owner),
  focusOVI: (entryId) => {
    const open = openOVIs.get(entryId);
    if (open) focusPanel(open);
  },
  saveNewOVI: (entryId, owner) => saveNewOVI(entryId, owner),
  instanceChanged: (projectId, instance) => setInstanceOfProject(projectId, instance),
  projectClosed: (projectId) => setInstanceOfProject(projectId, null),
  projectOVIs: (projectId) => projectOVIs(projectId),
  renameOVIFile: (oldPath, newPath) => renameOVIFile(oldPath, newPath),
  windowActivated: (contentsId) => noteWindowActivated(contentsId),
  builds: projectBuilds,
  oviLib: OVI_LIB,
});
/** Whether any window of an OVI or a project is open: when none is, the Getting Started window comes back. */
const anyDocumentOpen = () => openOVIs.size > 0 || projects.count() > 0;
// Both extensions open (DT-051); the dialogs list the new one first.
const FILTERS = [{ name: "Solder OVI", extensions: OVI_EXTENSIONS.map((extension) => extension.slice(1)) }];
// Open and Select an OVI... also take a polymorphic OVI (DT-074), listed first so that the dialog shows both kinds.
// A type definition's `.octl` is chosen there too: it places a constant that follows it (DT-107).
const OVI_AND_POLYMORPHIC_FILTERS = [{ name: "Solder OVI and polymorphic OVI", extensions: [...OVI_EXTENSIONS, POLYMORPHIC_EXTENSION, CONTROL_FILE_EXTENSION].map((extension) => extension.slice(1)) }, ...FILTERS];
/** File ▸ Open... also opens a project (measured: s3 Q3, a `.lvproj` chosen there opens its Project Explorer), so its first filter lists every kind of file Solder opens. */
const OPEN_FILTERS = [{ name: "All Solder files", extensions: [...OVI_EXTENSIONS, POLYMORPHIC_EXTENSION, PROJECT_EXTENSION, CONTROL_FILE_EXTENSION].map((extension) => extension.slice(1)) }, ...FILTERS];
/** What Save As offers for a polymorphic OVI, which LabVIEW saves as a `.vi` and Solder as a file of its own (DT-074). */
const POLYMORPHIC_FILTERS = [{ name: "Solder polymorphic OVI", extensions: [POLYMORPHIC_EXTENSION.slice(1)] }];
/** The Call Library Function Node's browse dialog: shared libraries first (LabVIEW's "Shared Libraries (*.dll)"), then WebAssembly modules (DT-080 §3) and every file. */
const LIBRARY_FILTERS = [{ name: "Shared Libraries", extensions: ["dll", "so", "dylib"] }, { name: "WebAssembly modules", extensions: ["wasm"] }, { name: "All files", extensions: ["*"] }];
const ICON_FILTERS = [{ name: "SVG icon", extensions: ["svg"] }];
/** The size of the Polymorphic OVI window's page and of the New dialog's, in pixels (measured; spec rules 122 and 124). */
const POLYMORPHIC_WINDOW_SIZE = { width: 482, height: 391 - 33 };
const NEW_DIALOG_SIZE = { width: 802, height: 632 - 33 };
let quitting = false;
/** What was last copied in any OVI, as the text its window sent. */
let sharedClipboard = null;
/** The Error list's Show Warnings, for the whole session; it starts off, as LabVIEW's Options default (measured). */
let showWarnings = false;
/**
 * Where a Run's next file dialog opens: the folder of the last file chosen in any of them (measured: LabVIEW shares
 * it between functions, and a Cancel leaves it). Unverified: the first one, which LabVIEW was not measured for.
 */
let lastFileDialogFolder = os.homedir();

/** Whether `name` names a file or folder on the disk. */
const pathExists = (name) => stat(name).then(() => true, () => false);
/**
 * The folder a File Dialog opens in for its start path: the path when it is a folder, the folder it is in when it is a
 * file, and for a path that does not exist its nearest folder that does, or the Desktop when there is none (measured).
 */
async function folderOfStart(startPath) {
  for (let candidate = startPath; ; candidate = path.dirname(candidate)) {
    const info = await stat(candidate).catch(() => null);
    if (info) return info.isDirectory() ? candidate : path.dirname(candidate);
    if (path.dirname(candidate) === candidate) return app.getPath("desktop");
  }
}

const keyOf = (entry) => (entry.path ? pathKey(entry.path) : untitledKey(entry.id));

/** The title of one window of an open entry now: while its OVI runs it is not the same (ovi-registry.mjs). */
const titleOf = (entry, kind) => windowTitle(entry, kind, { running: runHolds.isRunning(entry.id) });

function setTitles(open) {
  for (const [kind, window] of Object.entries(open.windows)) {
    if (window.isDestroyed()) continue;
    window.setTitle(titleOf(open.entry, kind));
    // The project rows of its menus and its footer follow the project it is open in (project-menus.mjs), null for none.
    window.webContents.send("ovi:in-project", open.entry.instance ?? null);
  }
}

/** Sends the OVI's window style to its windows whenever its `.css` changes on disk (DT-058 §2). */
function watchStyleOf(open) {
  open.stopWatchingStyle = watchWindowStyle(open.entry.path, (text) => {
    for (const window of Object.values(open.windows)) if (!window.isDestroyed()) window.webContents.send("ovi:window-style", text);
  });
}

/** Opens the windows of an entry the registry has just created: an OVI's two, a polymorphic OVI's one, a control's one. */
function openWindows(entry) {
  if (entry.kind === ENTRY_KINDS.POLYMORPHIC) return openPolymorphicWindow(entry);
  if (entry.kind === ENTRY_KINDS.CONTROL) return openControlWindow(entry);
  const open = openOviWindows(entry);
  refreshGlobalMemory();
  return open;
}

/** The store of globals forgets each global that left memory (DT-116 §5, global-memory.mjs). */
const globalMemory = createGlobalMemory((keys) => instrumentIo.forgetGlobals(keys));
const refreshGlobalMemory = () => globalMemory.update(keysInMemory(registry.list().map(keyOf), [...openOVIs.values()].map((open) => open.calls ?? [])));

/** Where a new window of the polymorphic kind opens: cascaded as the OVIs' are, from the work area's corner. */
const polymorphicWindowPosition = (index) => {
  const { x, y } = screen.getPrimaryDisplay().workArea;
  return { x: x + 40 + 24 * (index % 8), y: y + 40 + 24 * (index % 8) };
};

/** Where a standalone window opens: a control editor in the control editors' cascade (new-controls.mjs), any other as the OVIs'. */
function standaloneWindowPosition(windowKind) {
  if (windowKind !== CONTROL_WINDOW_KIND) return polymorphicWindowPosition(openOVIs.size);
  const { x, y } = screen.getPrimaryDisplay().workArea;
  const openEditors = [...openOVIs.values()].filter((open) => open.entry.kind === ENTRY_KINDS.CONTROL).length;
  return controlEditorPosition({ x: x + 40, y: y + 40 }, openEditors);
}

/**
 * A standalone window that stands for its entry — the Polymorphic OVI window (DT-074 §5), the control editor's (DT-104
 * stage a1): one window of `size` with its title bar, cascaded as the OVIs' are. Closing it closes the entry, asking
 * first if it has unsaved changes, as the Front Panel does.
 */
function openStandaloneWindow(entry, windowKind, size, url) {
  const window = new BrowserWindow({
    ...standaloneWindowPosition(windowKind),
    ...size,
    useContentSize: true,
    title: windowTitle(entry, windowKind),
    backgroundColor: THEME.windowBackground.color,
    icon: APP_ICON,
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(HERE, "preload.cjs") },
  });
  window.on("page-title-updated", (event) => event.preventDefault());
  window.loadURL(url);
  // `activations`: the Window menu orders the windows by it (noteWindowActivated); the control editor's page asks for it.
  const open = { entry, windows: { [windowKind]: window }, closing: false, activations: {} };
  openOVIs.set(entry.id, open);
  oviOfContents.set(window.webContents.id, open);
  window.once("ready-to-show", () => {
    window.show();
    gettingStarted?.hide();
  });
  window.on("close", (event) => {
    if (open.closing || process.env.SOLDER_CAPTURAS) return;
    event.preventDefault();
    closeOVI(open);
  });
  window.on("closed", () => {
    leaveMemoryOrDefer(open);
    if (anyDocumentOpen()) return;
    if (quitting || process.env.SOLDER_CAPTURAS) app.quit();
    else showGettingStarted();
  });
  return open;
}

/** The Polymorphic OVI window (DT-074 §5): one window, 482 x 391 with its title bar. */
function openPolymorphicWindow(entry) {
  return openStandaloneWindow(entry, POLYMORPHIC_WINDOW_KIND, POLYMORPHIC_WINDOW_SIZE, `solder://editor/polymorphic.html?vi=${entry.id}`);
}

/** The control editor's window (DT-104 stage a1): the Front Panel page of the `.octl`'s objects, at its measured size (new-controls.mjs). */
function openControlWindow(entry) {
  return openStandaloneWindow(entry, CONTROL_WINDOW_KIND, entry.windowSize ?? CONTROL_EDITOR_WINDOW_SIZE, `solder://editor/index.html?ventana=${CONTROL_WINDOW_KIND}&vi=${entry.id}&panelStyle=${panelStyles.current()}`);
}

/**
 * Where the windows of an OVI open: where they were saved (DT-078), or, for a new OVI or one saved before, where a
 * new OVI's go. The captures for the comparisons always use the new OVI's places.
 */
function boundsForOvi(entry) {
  const newBounds = boundsForNewOVI(openOVIs.size);
  const saved = savedWindows(entry.initialText);
  if (!saved || CAPTURE_CLIENT_SIZE) return newBounds;
  const workAreas = screen.getAllDisplays().map((display) => display.workArea);
  return Object.fromEntries(WINDOW_KINDS.map((kind) => [kind, restoredBounds(saved[kind], workAreas, newBounds[kind])]));
}

/** What a Save writes of the windows: the bounds of each, hidden or not, unmaximized, and how far it is scrolled. */
const windowsToSave = (open) =>
  Object.fromEntries(WINDOW_KINDS.filter((kind) => open.windows[kind] && !open.windows[kind].isDestroyed()).map((kind) => [kind, windowRecord(open.windows[kind].getNormalBounds(), open.origins[kind])]));

function openOviWindows(entry) {
  const bounds = boundsForOvi(entry);
  const saved = savedWindows(entry.initialText);
  const origins = Object.fromEntries(WINDOW_KINDS.map((kind) => [kind, saved?.[kind]?.origin ?? null]));
  const open = { entry, windows: {}, origins, closing: false, activations: {} };
  openOVIs.set(entry.id, open);
  // In memory from now on, for the run service too (DT-134 stage c §1); before its windows attach to it.
  if (entry.kind === ENTRY_KINDS.OVI) runHolds.hold(entry.id);
  // The Block Diagram is created first so that the Front Panel is shown over it; a global has only its Front Panel (DT-116 §1).
  for (const kind of [...windowKindsOf(entry)].reverse()) {
    const window = createWindow(entry, kind, bounds[kind]);
    open.windows[kind] = window;
    open.activations[kind] = ++windowActivations;
    window.on("focus", () => (open.activations[kind] = ++windowActivations));
    oviOfContents.set(window.webContents.id, open);
  }
  watchStyleOf(open);
  const panel = open.windows["front-panel"];
  // Both are shown once loaded, the Front Panel last so that it is in front.
  const loaded = (window) => new Promise((resolve) => window.once("ready-to-show", resolve));
  Promise.all(Object.values(open.windows).map(loaded)).then(() => {
    open.windows["block-diagram"]?.showBehind();
    panel.show();
    gettingStarted?.hide();
  });
  // Closing the panel closes the OVI, asking first if it has unsaved changes.
  panel.on("close", (event) => {
    if (open.closing || process.env.SOLDER_CAPTURAS) return;
    event.preventDefault();
    closeOVI(open);
  });
  panel.on("closed", () => {
    open.stopWatchingStyle();
    leaveMemoryOrDefer(open);
    for (const window of Object.values(open.windows)) if (!window.isDestroyed()) window.destroy();
    // A Project Explorer still open keeps it away (unverified in LabVIEW, where DT-052 was measured with no project open).
    if (anyDocumentOpen()) return;
    // LabVIEW does not quit when its last VI closes: the Getting Started window comes back (DT-052).
    if (quitting || process.env.SOLDER_CAPTURAS) app.quit();
    else showGettingStarted();
  });
  // Closing the diagram only hides it, as in LabVIEW; Window ▸ Show Block Diagram (Ctrl+E) shows it again.
  open.windows["block-diagram"]?.on("close", (event) => {
    if (open.closing || quitting) return;
    event.preventDefault();
    open.windows["block-diagram"].hide();
  });
  return open;
}

/** An entry's windows are gone: it leaves memory, or, closed with Defer Decision, stays there for its callers. */
function leaveMemoryOrDefer(open) {
  openOVIs.delete(open.entry.id);
  if (open.deferring) return deferredEntries.set(open.entry.id, open.entry);
  registry.close(open.entry.id);
  runHolds.release(open.entry.id);
  // A new OVI of a project leaves it with its windows when it was never saved (measured: reports/2026-11-19-project-new-vi.md Q4).
  if (open.entry.project !== undefined && !open.entry.path) projects.newOVISettled(open.entry.project, open.entry.id, null);
  // Its callers go back to the file: closing without saving discards the edits they were showing.
  announceEdit(open.entry);
  refreshGlobalMemory();
}

/** A deferred entry leaves memory at last, and its callers go back to its file. */
function forgetDeferred(entry) {
  deferredEntries.delete(entry.id);
  registry.close(entry.id);
  runHolds.release(entry.id);
  announceEdit(entry);
  refreshGlobalMemory();
}

/** Saves a deferred entry, which has no windows: its text as its windows last reported it, where it is saved. */
async function saveDeferred(entry, owner) {
  // An untitled type definition, global or OVI made by Create SubOVI has no file yet: it asks where, as its window's Save does.
  if (!entry.path) return (await (entry.kind === ENTRY_KINDS.CONTROL ? writeControl : writeOVI)({ entry, windows: {} }, owner, entry.current, false)) !== null;
  // One of another format is not written (foreign-documents.ts): writeOVI says so and offers an `.ovi`.
  if (entry.format !== OVI_FORMAT) return (await writeOVI({ entry, windows: {} }, owner, entry.current, false)) !== null;
  const following = entry.kind === ENTRY_KINDS.OVI ? await saveDefinitionsItFollows({ entry, windows: {} }, owner, entry.current) : entry.current;
  if (following === null) return false;
  const text = rebaseText(following, keyOf(entry), pathKey(entry.path));
  try {
    await writeFile(entry.path, text);
  } catch (error) {
    dialog.showMessageBox(owner, { type: "error", message: "The OVI could not be saved.", detail: error.message });
    return false;
  }
  recordSave(entry, entry.path, text);
  broadcast("ovi:saved", { id: entry.id, key: keyOf(entry) });
  projects.filesChanged();
  return true;
}

/**
 * The deferred entries the closing of `closingId` (all, for `null`) leaves with no caller are about to leave memory:
 * each with unsaved changes is asked about with LabVIEW's Close dialog. Returns false when one was cancelled.
 */
async function releaseDeferred(closingId, owner) {
  for (const entry of releasedBy([...deferredEntries.values()], [...openOVIs.values()], keyOf, closingId)) {
    if (isDirty(entry)) {
      const answer = await askToClose(entry, owner);
      if (answer === SAVE_ANSWERS.cancel) return false;
      if (answer === SAVE_ANSWERS.save && !(await saveDeferred(entry, owner))) return false;
    }
    forgetDeferred(entry);
  }
  return true;
}

/** LabVIEW's Close dialog for `entry` (Save, Don't Save, Cancel): one of `SAVE_ANSWERS`. */
async function askToClose(entry, owner) {
  const text = closeDialogText(oviName(entry));
  return saveQuestionReply(text, await dialog.showMessageBox(owner, saveQuestionBox(text))).answer;
}

/** The window that stands for an open entry: the Front Panel of an OVI, the only window of a polymorphic OVI. */
const primaryWindow = (open) => open.windows[primaryWindowKind(open.entry)];

function focusPanel(open) {
  const panel = primaryWindow(open);
  if (panel.isMinimized()) panel.restore();
  panel.show();
  panel.focus();
}

function showWindow(window) {
  if (window.isMinimized()) window.restore();
  window.show();
  window.focus();
}

/** The OVI windows for the Window menu of a Project Explorer: the newest OVI first, its Front Panel before its Block Diagram. */
/** How many times an OVI window was brought to the front: the Window menu lists the most recent first (reports/2026-11-22-vi-window-menu.md). */
let windowActivations = 0;
const oviWindowList = () =>
  [...openOVIs.values()]
    .flatMap((open) => windowKindsOf(open.entry).map((kind) => ({ key: `ovi:${open.entry.id}:${kind}`, title: titleOf(open.entry, kind), activation: open.activations?.[kind] ?? 0 })))
    .sort((first, second) => second.activation - first.activation)
    .map(({ key, title }) => ({ key, title }));

/** The OVI window of the page `contentsId` is the active one now. */
function noteWindowActivated(contentsId) {
  const open = oviOfContents.get(contentsId);
  const kind = open && Object.keys(open.windows).find((windowKind) => !open.windows[windowKind].isDestroyed() && open.windows[windowKind].webContents.id === contentsId);
  if (kind) open.activations[kind] = ++windowActivations;
}

/** A row of that list was chosen: its window comes to the front. */
function activateOVIWindow(key) {
  const [, id, kind] = key.split(":");
  const window = openOVIs.get(id)?.windows[kind];
  if (window && !window.isDestroyed()) showWindow(window);
}

/** Window ▸ Tile Left and Right: the Front Panel and the Block Diagram of an OVI side by side, both shown. */
function tileWindows(open) {
  // Docked, Ctrl+T splits the middle in half, Front Panel left and Block Diagram right, or joins it (DT-101 §2).
  if (layouts.isDocked()) return layouts.toggleSplit();
  const bounds = tiledBounds(screen.getPrimaryDisplay().workArea);
  for (const kind of WINDOW_KINDS) {
    if (open.windows[kind].isMaximized()) open.windows[kind].unmaximize();
    open.windows[kind].setBounds(bounds[kind]);
    open.windows[kind].show();
  }
}

/** Whether File ▸ Exit is asking its questions now: a second Ctrl+Q meanwhile does nothing. */
let exitAsking = false;

/**
 * File ▸ Exit (Ctrl+Q): "Abort Running VIs" when OVIs run, then the save questions, and only once every one is answered
 * the application quits, which aborts every Run as the run process ends (exit-flow.mjs, DT-134 §4). A Cancel anywhere
 * leaves everything as it was, the Runs going on. No blank OVI is opened afterwards (editor-checks/REPORT.md §3).
 */
async function exitApplication() {
  if (exitAsking) return;
  exitAsking = true;
  try {
    const owner = BaseWindow.getFocusedWindow() ?? undefined;
    if (!(await confirmExit(exitState(owner), exitQuestions(owner)))) return;
  } finally {
    exitAsking = false;
  }
  quitting = true;
  for (const open of openOVIs.values()) open.closing = true;
  app.quit();
}

/**
 * What Exit asks about: the top-level OVIs that run, as the run service last said (run-holds.mjs), and what leaves
 * memory. The open OVIs come created last first, as Close All asks (Exit's order is consistent with the one measured,
 * Sub.vi before Loop.vi, but not measured on purpose), then the deferred subOVIs (DT-102), then the projects.
 */
function exitState(owner) {
  const runningNames = runHolds.running().map((id) => openOVIs.get(id)?.entry ?? deferredEntries.get(id)).filter(Boolean).map(oviName);
  const openItems = closeAllOrder(openOVIs.values(), (open) => Number(open.entry.id)).map((open) => ({
    name: oviName(open.entry),
    isDirty: () => isDirty(open.entry),
    save: async () => (await writeOVI(open, dialogOwner(primaryWindow(open)), open.entry.current, false)) !== null,
  }));
  const deferredItems = [...deferredEntries.values()].map((entry) => ({
    name: oviName(entry),
    isDirty: () => isDirty(entry),
    save: () => saveDeferred(entry, owner),
  }));
  return { runningNames, items: [...openItems, ...deferredItems, ...projects.exitItems()] };
}

/** The dialogs of Exit over `owner`, as `confirmExit` takes them. Quit as the default button is unverified. */
function exitQuestions(owner) {
  const show = (options) => (owner ? dialog.showMessageBox(owner, options) : dialog.showMessageBox(options));
  return {
    confirmAbort: async (runningNames) => {
      const options = { type: "warning", ...abortRunningDialogText(runningNames), buttons: ABORT_BUTTONS, defaultId: 0, cancelId: ABORT_BUTTONS.length - 1 };
      return (await show(options)).response === 0;
    },
    isDirty: (item) => item.isDirty(),
    nameOf: (item) => item.name,
    ask: async (item, affected) => {
      const text = exitDialogText(item.name, affected);
      return saveQuestionReply(text, await show(saveQuestionBox(text)));
    },
    save: (item) => item.save(),
  };
}

/**
 * What a file opens as: a `.sdp` is a polymorphic OVI, an `.octl` a control of a type definition (DT-104), an OVI whose
 * text says `"kind": "global"` a global (DT-116 §1), anything else an OVI.
 */
function kindOfFile(filePath, text) {
  if (isPolymorphicPath(filePath)) return ENTRY_KINDS.POLYMORPHIC;
  if (isControlPath(filePath)) return ENTRY_KINDS.CONTROL;
  return isGlobalText(text) ? ENTRY_KINDS.GLOBAL : ENTRY_KINDS.OVI;
}

/** Opens an OVI from disk in its own windows, or brings its windows forward if it is already open; a `.sdproj` opens its Project Explorer. */
async function openPath(filePath, owner) {
  if (isProjectPath(filePath)) return projects.openPath(filePath, owner);
  if (isUntitledKey(filePath)) return openUntitled(filePath);
  return openPathIn(filePath, null, owner);
}

/**
 * Open Type Def. on an object that follows an untitled type definition (DT-104): its control editor opens from memory,
 * as it was left, or comes forward if it is open (measured: reports/2026-11-22-control-editor-window.md).
 */
function openUntitled(key) {
  const entry = registry.list().find((candidate) => keyOf(candidate) === key);
  if (!entry) return;
  if (deferredEntries.delete(entry.id)) return openWindows(Object.assign(entry, { initialText: entry.current }));
  const open = openOVIs.get(entry.id);
  if (open) focusPanel(open);
}

/**
 * Make Type Def. (DT-104 stage a2): an untitled control entry, "Control N", holding the object's `.octl` text, kept in
 * memory with no window, as one closed with Defer Decision; the object follows it by its untitled key, which is returned.
 * Measured: no dialog and no window open (reports/2026-11-17-typedef-editor-entry.md Q2).
 */
function makeTypeDefinition(text) {
  const { entry } = registry.open({ kind: ENTRY_KINDS.CONTROL, initialText: text });
  noteControlKind(entry, text);
  entry.windowSize = MADE_TYPE_DEFINITION_WINDOW_SIZE;
  recordChange(entry, text);
  deferredEntries.set(entry.id, entry);
  return keyOf(entry);
}

/** The OVIs of Create SubOVI that left memory when it was undone, by their keys: Redo brings them back. */
const undoneSubOVIs = new Map();

/** Create SubOVI (DT-164 §3): an untitled OVI with `text`, in memory with no window nor dialog (measured), called by the key returned. `proposedName`: the one its first save offers, a Context Region's. */
function makeSubOVI(text, proposedName) {
  const { entry } = registry.open({ initialText: text });
  Object.assign(entry, { unsavedFromStart: true, isMadeFromSelection: true, proposedName });
  recordChange(entry, text);
  deferredEntries.set(entry.id, entry);
  return keyOf(entry);
}

/**
 * Create SubOVI was undone in the OVI `callerId`: the OVI it made, which nothing calls now, is about to leave memory, and is asked about (measured; LabVIEW greys Cancel, since the
 * code is already back in its place). Saved, it stays as any file. Whether it left memory.
 */
async function subOVIUndone(callerId, key, owner) {
  const made = inMemoryWithKey(key);
  if (!made || made.entry.path || isCalledByAnother(key, [...openOVIs.values()], callerId)) return false;
  const { message, detail } = leavingMemoryText(oviName(made.entry));
  const { response } = await dialog.showMessageBox(owner, { type: "question", title: "", message, detail, buttons: SAVE_BUTTONS.slice(0, 2), defaultId: 0, cancelId: 1, noLink: true });
  if (SAVE_BUTTON_ANSWERS[response] === SAVE_ANSWERS.save && (await writeOVI(made, owner, made.entry.current, false)) !== null) return false;
  undoneSubOVIs.set(key, made.entry);
  if (deferredEntries.has(made.entry.id)) forgetDeferred(made.entry);
  else await closeOVI(made, { force: true });
  return true;
}

/** Redo of Create SubOVI: the OVI `key` is in memory again, as it was when it left. */
function subOVIReturns(key) {
  const entry = undoneSubOVIs.get(key);
  if (!entry || !undoneSubOVIs.delete(key)) return;
  registry.bringBack(entry);
  deferredEntries.set(entry.id, entry);
}

/**
 * Opens the OVI at `filePath` in `project` (`{ id, instance, folder }`, or null for none), whose titles then say where it is:
 * "main1.vi Front Panel on P1.lvproj/My Computer" for a VI opened from the tree (measured: s2 Q4). An OVI already open comes
 * forward as it is; what LabVIEW does with one open outside the project was not measured.
 */
async function openPathIn(filePath, project, owner) {
  const existing = registry.findByPath(filePath);
  // An OVI closed with Defer Decision opens again as it is in memory, with its unsaved changes.
  if (existing && deferredEntries.delete(existing.id)) return openWindows(Object.assign(existing, { initialText: existing.current }));
  if (existing) return focusPanel(openOVIs.get(existing.id));
  let document;
  try {
    document = await readDocument(filePath);
  } catch (error) {
    dialog.showMessageBox(owner, cannotOpenBox(error));
    return;
  }
  const { text } = document;
  const { entry } = registry.open({ path: filePath, initialText: text, kind: kindOfFile(filePath, text), format: document.format });
  noteControlKind(entry, text);
  if (project) Object.assign(entry, { project: project.id, instance: project.instance, projectFolder: project.folder });
  rememberRecentFile(filePath);
  openWindows(entry);
}

const cannotOpenBox = (error) => ({ type: "error", message: "The OVI cannot be opened.", detail: error.message });

/** A file's document: the text of its model, which its windows take, and what format the file is. */
async function readDocument(filePath) {
  if (isForeignFile(filePath)) return readForeignText(filePath);
  return { text: await readFile(filePath, "utf8"), format: OVI_FORMAT };
}

async function openFirstFile(filePath) {
  const { text, format } = await readDocument(filePath);
  const { entry } = registry.open({ path: filePath, initialText: text, kind: kindOfFile(filePath, text), format });
  noteControlKind(entry, text);
  rememberRecentFile(filePath);
  return openWindows(entry);
}

/** A control's title carries the kind its `.octl` stores (measured: the title follows the ring only on reopening). */
function noteControlKind(entry, text) {
  if (entry.kind === ENTRY_KINDS.CONTROL) entry.controlKind = kindOfText(text) ?? "type-def";
}

function openNewOVI() {
  const { entry } = registry.open();
  return openWindows(entry);
}

/**
 * New ▸ OVI in a project (`{ id, instance, folder }`): an untitled OVI that belongs to it, whose titles say where it is
 * and whose first Save proposes the project's folder (measured: reports/2026-11-19-project-new-vi.md Q1, Q3).
 */
function openNewOVIIn(project) {
  const { entry } = registry.open();
  Object.assign(entry, { project: project.id, instance: project.instance, projectFolder: project.folder });
  openWindows(entry);
  return { id: entry.id, name: oviName(entry) };
}

/** Save Project saves a new OVI of the project first: its Save, asking where. The path it was saved at, or null. */
async function saveNewOVI(entryId, owner) {
  const open = openOVIs.get(entryId);
  if (!open) return null;
  return (await writeOVI(open, owner, open.entry.current, false)) === null ? null : open.entry.path;
}

/** The OVIs open in the project `projectId` say where they are in their titles; a closed project's OVIs (null) are in none. */
function setInstanceOfProject(projectId, instance) {
  for (const open of openOVIs.values()) {
    if (open.entry.project !== projectId) continue;
    if (instance) open.entry.instance = instance;
    else Object.assign(open.entry, { project: undefined, instance: undefined, projectFolder: undefined });
    setTitles(open);
  }
}

/** The OVIs open in the project `projectId`, created last first, as its Close Project asks about them and closes them. */
function projectOVIs(projectId) {
  const inProject = [...openOVIs.values()].filter((open) => open.entry.project === projectId);
  return closeAllOrder(inProject, (open) => Number(open.entry.id)).map((open) => ({
    name: oviName(open.entry),
    isDirty: () => isDirty(open.entry),
    save: async () => (await writeOVI(open, dialogOwner(primaryWindow(open)), open.entry.current, false)) !== null,
    close: () => closeAndWait(open),
  }));
}

/** Closes an OVI without asking, and resolves once its windows are gone, so that what closes after it finds it gone. */
function closeAndWait(open) {
  const gone = new Promise((resolve) => primaryWindow(open).once("closed", resolve));
  closeOVI(open, { force: true });
  return gone;
}

/**
 * Rename... of an OVI item of a project: its file moves to `newPath` at once (measured: reports/2026-11-18-project-explorer-s4.md
 * "Rename") with its subOVIs' relative paths rebased (ovi-file-rename.mjs), and an open OVI follows with its unsaved changes kept.
 * Unverified: whether LabVIEW points the callers at the new file; Solder's callers keep the old path.
 */
async function renameOVIFile(oldPath, newPath) {
  await moveOVIFile(oldPath, newPath);
  const rebase = rebaserFor(oldPath, newPath);
  const moved = registry.findByPath(oldPath);
  const open = moved && openOVIs.get(moved.id);
  if (moved) Object.assign(moved, { path: newPath, saved: rebase(moved.saved), current: rebase(moved.current) });
  if (open) {
    if (path.dirname(oldPath) !== path.dirname(newPath)) await restyle(open);
    setTitles(open);
  }
  // Its own windows rebase their subOVI paths to the new file, as after a Save As.
  if (moved) broadcast("ovi:saved", { id: moved.id, key: pathKey(newPath) });
  rememberRecentFile(newPath);
  projects.filesChanged();
}

/**
 * A new control editor (DT-107): empty, made the way `way` says (new-controls.mjs), or, for Customize Control..., the
 * unlinked copy `customized` holds. In `project` (`{ id, instance, folder }`) it says where in its title and is an item of
 * the project until it is saved or closed (measured: reports/2026-11-25-project-new-type-definition.md Q1, Q6).
 */
function openNewControl({ way = null, customized = null, project = null }) {
  const made = customized ?? newControlEntry(way);
  const { entry } = registry.open({ kind: ENTRY_KINDS.CONTROL, initialText: made.text });
  const { text: _text, ...behavior } = made;
  Object.assign(entry, behavior);
  if (project) Object.assign(entry, { project: project.id, instance: project.instance, projectFolder: project.folder });
  openWindows(entry);
  return { id: entry.id, name: oviName(entry) };
}

/** Customize Control... (DT-107): an unlinked copy of the panel object `object`, in the project of the OVI it is on. */
function openCustomizedControl(open, object) {
  const project = open.entry.project === undefined ? null : { id: open.entry.project, instance: open.entry.instance, folder: open.entry.projectFolder };
  const created = openNewControl({ customized: customizedControlEntry(object), project });
  if (project) projects.newItemAdded(project.id, created);
}

/** File ▸ New... ▸ Polymorphic OVI: an empty polymorphic OVI, numbered after every Untitled before it (measured). */
function openNewPolymorphic() {
  const { entry } = registry.open({ kind: ENTRY_KINDS.POLYMORPHIC });
  return openWindows(entry);
}

/**
 * A new untitled global, "Global N" (DT-116 §1): File ▸ New... ▸ Other Files ▸ Global Variable makes one that is unsaved
 * only once edited (window report Q4, Q5); Open Front Panel on a Global Variable with no global (`forNode`) one that is
 * unsaved from the start, which its node links by its key (Q6). A global made in a project is not put in it yet
 * (`_project`; LabVIEW's Add to project for a global is unmeasured).
 */
function openNewGlobal(_project, { forNode = false, text = null } = {}) {
  const { entry } = registry.open({ kind: ENTRY_KINDS.GLOBAL, initialText: text });
  // The node's caller reads the global at once, before its window reports (memory-first.mjs).
  if (text !== null) recordChange(entry, text);
  if (forNode) entry.unsavedFromStart = true;
  openWindows(entry);
  return keyOf(entry);
}

// ——— The New dialog (File ▸ New...) ———

/** What each creation of the New dialog opens. */
const NEW_DIALOG_CREATIONS = {
  "blank-ovi": openNewOVI,
  "polymorphic-ovi": openNewPolymorphic,
  "global-variable": openNewGlobal,
  "custom-control": (project) => openNewControl({ way: NEW_CONTROL_WAYS.CUSTOM_CONTROL, project }),
  "type-definition": (project) => openNewControl({ way: NEW_CONTROL_WAYS.TYPE_DEFINITION, project }),
};
let newDialogWindow = null;
/** The project (`placeInProject`, with its `name`) of the window the New dialog was opened from, or null. */
let newDialogProject = null;

/** The New dialog: a window of its own, modal over the one that asked, which gives its choice back through `new-dialog:accept`. */
function showNewDialog(owner) {
  if (newDialogWindow && !newDialogWindow.isDestroyed()) return newDialogWindow.focus();
  newDialogWindow = new BrowserWindow({
    ...NEW_DIALOG_SIZE,
    useContentSize: true,
    parent: owner ?? undefined,
    modal: !!owner,
    resizable: false,
    minimizable: false,
    title: "New",
    backgroundColor: THEME.windowBackground.color,
    icon: APP_ICON,
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(HERE, "preload.cjs") },
  });
  newDialogWindow.setMenuBarVisibility(false);
  newDialogWindow.on("page-title-updated", (event) => event.preventDefault());
  newDialogWindow.once("ready-to-show", () => newDialogWindow.show());
  newDialogWindow.on("closed", () => {
    newDialogWindow = null;
  });
  newDialogWindow.loadURL("solder://editor/new-dialog.html");
}

function closeNewDialog() {
  if (newDialogWindow && !newDialogWindow.isDestroyed()) newDialogWindow.close();
}

/** The VI has unsaved changes: LabVIEW's Close dialog (Save, Don't Save, Cancel). Returns whether to go on. */
async function canDiscard(open, owner) {
  if (!isDirty(open.entry)) return true;
  if (canDefer(open, [...openOVIs.values()], keyOf)) return askToDefer(open, owner);
  const answer = await askToClose(open.entry, owner);
  if (answer === SAVE_ANSWERS.cancel) return false;
  if (answer === SAVE_ANSWERS.dontSave) return true;
  return (await writeOVI(open, owner, open.entry.current, false)) !== null;
}

/**
 * An OVI with unsaved changes that an open caller calls: LabVIEW's Save, Defer Decision, Cancel (deferred-close.mjs).
 * Defer Decision lets it close, keeping its changes in memory. Returns whether to go on.
 */
async function askToDefer(open, owner) {
  const { title, message, detail } = heldInMemoryText(oviName(open.entry));
  const { response } = await dialog.showMessageBox(owner, { type: "question", title, message, detail, buttons: DEFER_BUTTONS, defaultId: 0, cancelId: DEFER_BUTTONS.length - 1 });
  const answer = DEFER_BUTTON_ANSWERS[response] ?? DEFER_ANSWERS.cancel;
  if (answer === DEFER_ANSWERS.cancel) return false;
  if (answer === DEFER_ANSWERS.defer) return (open.deferring = true);
  return (await writeOVI(open, owner, open.entry.current, false)) !== null;
}

/**
 * Closes an OVI and its windows, after asking its Run, if it handles that (`isAllowed`: it has answered already), and then
 * about unsaved changes, unless `force`. Returns whether it closed.
 */
async function closeOVI(open, { force = false, isAllowed = false } = {}) {
  const page = primaryWindow(open).webContents;
  if (!force && waitsForRun({ isRunning: runHolds.isRunning(open.entry.id), asks: open.asksBeforeClosing, isAllowed, isPageAlive: !page.isCrashed() })) {
    page.send("ovi:close-asked");
    return false;
  }
  const owner = dialogOwner(primaryWindow(open));
  if (!force && !(await canDiscard(open, owner))) return false;
  // What it called and nothing else calls, closed with Defer Decision, is about to leave memory now (measured).
  if (!force && !(await releaseDeferred(open.entry.id, owner))) {
    open.deferring = false;
    return false;
  }
  open.closing = true;
  for (const window of Object.values(open.windows)) if (!window.isDestroyed()) window.close();
  return true;
}

/**
 * File ▸ Close All: one question for the OVI created last, which can answer for
 * the rest, and then every OVI leaves, those without changes too.
 */
async function closeAllOVIs(owner) {
  const ask = async (open, affected) => {
    const text = closeAllDialogText(oviName(open.entry), affected);
    return saveQuestionReply(text, await dialog.showMessageBox(owner, saveQuestionBox(text)));
  };
  const save = async (open) => (await writeOVI(open, dialogOwner(primaryWindow(open)), open.entry.current, false)) !== null;
  const order = closeAllOrder(openOVIs.values(), (open) => Number(open.entry.id));
  if (!(await askAboutEach(order, { isDirty: (open) => isDirty(open.entry), nameOf: (open) => oviName(open.entry), ask, save }))) return;
  if (!(await releaseDeferred(null, owner))) return;
  for (const open of order) await closeOVI(open, { force: true });
}

/**
 * Writes the OVI. Without a path, or with Save As, it asks where. The paths of
 * its subOVIs are stored relative to the file, so they are rebased to where it
 * is written now (spec/05 rule 69). Returns the text written, or `null` if the
 * user cancelled.
 */
function writeOVI(open, owner, text, saveAs) {
  return saveGuard.runOnce(open.entry, () => askAndWriteOVI(open, owner, text, saveAs));
}

async function askAndWriteOVI(open, owner, text, saveAs) {
  const { entry } = open;
  if (entry.kind === ENTRY_KINDS.CONTROL) return writeControl(open, owner, text, saveAs);
  if (entry.format !== OVI_FORMAT && !saveAs) {
    const { response } = await dialog.showMessageBox(owner, saveForeignQuestion(oviName(entry)));
    if (!goesOnToSaveAs(response)) return null;
    saveAs = true;
  }
  const polymorphic = entry.kind === ENTRY_KINDS.POLYMORPHIC;
  if (!polymorphic) {
    const following = await saveDefinitionsItFollows(open, owner, text);
    if (following === null) return null;
    text = following;
  }
  let target = entry.path;
  if (!target || saveAs) {
    const proposal = polymorphic ? polymorphicSaveProposal(target, oviName(entry)) : saveAsProposal(entry.format === OVI_FORMAT ? target : withoutExtension(target), fileNameFrom(entry.proposedName ?? "") || oviName(entry));
    // A new OVI of a saved project is first saved in the project's folder (measured: reports/2026-11-19-project-new-vi.md Q3).
    const defaultPath = !target && entry.projectFolder ? path.join(entry.projectFolder, proposal) : proposal;
    const result = await dialog.showSaveDialog(owner, { title: oviSaveTitle(entry, target), defaultPath, filters: polymorphic ? POLYMORPHIC_FILTERS : FILTERS });
    if (result.canceled || !result.filePath) return null;
    target = polymorphic ? polymorphicSavePathFor(result.filePath) : savePathFor(result.filePath);
  }
  const rebased = rebaseText(polymorphic ? text : withWindows(text, windowsToSave(open)), keyOf(entry), pathKey(target));
  await writeFile(target, rebased);
  const moved = target !== entry.path;
  // The nodes that linked an untitled global (DT-116 §8), or called an OVI made by Create SubOVI, by its key follow its file, as a type definition's objects do.
  const untitledFileKey = entry.path ? undefined : keyOf(entry);
  const wasNewInProject = entry.project !== undefined && !entry.path;
  recordSave(entry, target, rebased);
  if (wasNewInProject) projects.newOVISettled(entry.project, entry.id, target);
  // Saved somewhere else, the OVI takes the style that is next to its new file.
  if (moved && !polymorphic) await restyle(open);
  rememberRecentFile(target);
  setTitles(open);
  // The callers of this OVI that are open must see its new connector.
  broadcast("ovi:saved", { id: entry.id, key: pathKey(target), ...(untitledFileKey && { from: untitledFileKey }) });
  projects.filesChanged();
  return rebased;
}

/** `file` with its extension taken off, whatever it is: a document of another format is offered as an `.ovi` beside it. */
const withoutExtension = (file) => path.join(path.dirname(file), path.parse(file).name);

/** The title of an OVI's save dialog: LabVIEW's "Name the VI (Global 1)" for an untitled global (behavior report Q1) and for an OVI made by Create SubOVI, else Save As. */
const oviSaveTitle = (entry, target) => ((entry.kind === ENTRY_KINDS.GLOBAL || entry.isMadeFromSelection) && !target ? `Name the OVI (${oviName(entry)})` : "Save As");

/** How long an OVI's page may take to follow the type definitions just saved: one edit, reported at once. */
const FOLLOW_SAVED_TIMEOUT_MS = 5000;

/** The open entry, or the one closed with Defer Decision, whose key is `key`; null when none is in memory. */
function inMemoryWithKey(key) {
  for (const open of openOVIs.values()) if (keyOf(open.entry) === key) return open;
  for (const entry of deferredEntries.values()) if (keyOf(entry) === key) return { entry, windows: {} };
  return null;
}

/** Does this entry have a page, which follows a saved type definition itself (editor-window.mjs)? */
const hasPage = (open) => Object.values(open.windows).some((window) => !window.isDestroyed());

/**
 * The OVI's text once the untitled type definitions it follows have files, asked first as LabVIEW does
 * (unsaved-files.mjs). Its page follows each save as an edit, which is waited for; an OVI with no page (closed with
 * Defer Decision) is relinked here. Null when the question or a save was cancelled, or the page did not follow.
 */
function saveDefinitionsItFollows(open, owner, text) {
  const ask = async ({ title, message, detail }) =>
    (await dialog.showMessageBox(owner, { type: "question", title, message, detail, buttons: NEW_FILES_BUTTONS, defaultId: 0, cancelId: NEW_FILES_BUTTONS.length - 1 })).response === 0;
  const saveDefinition = async (key) => {
    const definition = inMemoryWithKey(key);
    if (!definition) return null;
    const write = definition.entry.kind === ENTRY_KINDS.CONTROL ? writeControl : writeOVI;
    return (await write(definition, owner, definition.entry.current, false)) === null ? null : keyOf(definition.entry);
  };
  const followedByPage = async () => {
    const followed = await textWaiters.until(open.entry, (current) => untitledDefinitionsOf(current).length === 0, FOLLOW_SAVED_TIMEOUT_MS);
    if (followed) return open.entry.current;
    dialog.showMessageBox(owner, { type: "error", message: "The OVI could not be saved.", detail: "It did not follow the type definitions just saved." });
    return null;
  };
  const followSaved = (followed, moves) =>
    hasPage(open) ? followedByPage() : moves.reduce((relinked, [from, to]) => relinkUntitledFileText(relinked, from, to), followed);
  return saveUntitledDefinitionsFirst(text, { ownerName: oviName(open.entry), ask, saveDefinition, followSaved });
}

/** What Save As offers for a type definition: LabVIEW's "Controls (*.ctl;*.ctt)" (measured). */
const CONTROL_FILTERS = [{ name: "Controls", extensions: [CONTROL_FILE_EXTENSION.slice(1)] }];

/** The `.octl` a save dialog's name becomes: the extension added once, never doubled (as `savePathFor` does for OVIs). */
const controlSavePathFor = (chosen) => {
  const without = withoutDoubledExtension(chosen, [CONTROL_FILE_EXTENSION]);
  return without.toLowerCase().endsWith(CONTROL_FILE_EXTENSION) ? without : without + CONTROL_FILE_EXTENSION;
};

/** What Save As proposes for a type definition: the file it is saved at, or «Control N.octl» for an untitled one ("Name the Control (Control N)", measured). */
const controlSaveProposal = (currentPath, name) => currentPath ?? `${name}${CONTROL_FILE_EXTENSION}`;

/** The title of a type definition's save dialog: LabVIEW's "Name the Control (Control N)" for an untitled one (measured). */
const controlSaveTitle = (entry) => (entry.path ? "Save As" : `Name the Control (${oviName(entry)})`);

/**
 * Writes a type definition's `.octl` (DT-104 stages a1 and a3): an untitled one is named first, and the objects that
 * followed its untitled key follow its file. The text the page reports is already the file's, so it is written as it is.
 */
async function writeControl(open, owner, text, saveAs) {
  const { entry } = open;
  let target = entry.path;
  if (!target || saveAs) {
    const result = await dialog.showSaveDialog(owner, { title: controlSaveTitle(entry), defaultPath: controlSaveProposal(target, oviName(entry)), filters: CONTROL_FILTERS });
    if (result.canceled || !result.filePath) return null;
    target = controlSavePathFor(result.filePath);
  }
  const from = keyOf(entry);
  const wasNewInProject = entry.project !== undefined && !entry.path;
  await writeFile(target, text);
  recordSave(entry, target, text);
  // A new control of a project: its item becomes the file (measured: reports/2026-11-25-project-new-type-definition.md Q3).
  if (wasNewInProject) projects.newOVISettled(entry.project, entry.id, target);
  publishSavedControl(entry, text);
  rememberRecentFile(target);
  setTitles(open);
  // `from`: the objects that followed it by its untitled key follow its file now (measured, Q5 of the editor-entry report).
  // `follow`: Save does not apply, the instances recheck and the ones that differ break until Apply (Q6).
  broadcast("ovi:saved", { id: entry.id, key: pathKey(target), from, follow: FOLLOW.check });
  projects.filesChanged();
  return text;
}

/** Points the window style at the OVI's current file and sends what is there. */
async function restyle(open) {
  // An entry with no windows (a global or a type definition closed with Defer Decision, saved from its caller) watches no style.
  if (!open.stopWatchingStyle) return;
  open.stopWatchingStyle();
  watchStyleOf(open);
  const text = await readWindowStyle(open.entry.path);
  for (const window of Object.values(open.windows)) if (!window.isDestroyed()) window.webContents.send("ovi:window-style", text);
}

// ——— The Getting Started window (DT-052) ———
//
// LabVIEW starts with it, hides it behind the first VI and shows it again when
// the last OVI closes; closing it with no OVI open quits. It remembers the recent
// files and moves its carousel on one page each time it is shown
// (labview-captures/reports/2026-10-15-getting-started.md).

/** Its client area, measured on a 1920 × 1080 screen: 837 × 506 under the menu bar, which the page draws itself (20 px). */
const GETTING_STARTED_MENU_BAR_HEIGHT = 20;
const GETTING_STARTED_SIZE = { width: 837, height: 506 + GETTING_STARTED_MENU_BAR_HEIGHT };
let gettingStarted = null;
let startState = emptyStartState();
const startStateFile = () => path.join(app.getPath("userData"), "getting-started.json");

async function loadStartState() {
  startState = parseStartState(await readTextOrNull(startStateFile()));
}

function changeStartState(newState) {
  startState = newState;
  writeFile(startStateFile(), JSON.stringify(startState)).catch(() => {});
  if (gettingStarted && !gettingStarted.isDestroyed()) gettingStarted.webContents.send("start:state", startState);
}

const rememberRecentFile = (filePath) => changeStartState(rememberFile(startState, filePath));

function createGettingStarted() {
  const window = new BrowserWindow({
    ...GETTING_STARTED_SIZE,
    useContentSize: true,
    center: true,
    title: "Solder",
    backgroundColor: THEME.gettingStartedBackground.color,
    icon: APP_ICON,
    show: false,
    webPreferences: { contextIsolation: true, sandbox: true, preload: path.join(HERE, "preload.cjs") },
  });
  window.on("page-title-updated", (event) => event.preventDefault());
  // With no VI open, closing it quits; with VIs open it only hides (unverified in LabVIEW).
  window.on("close", (event) => {
    if (quitting || !anyDocumentOpen()) return;
    event.preventDefault();
    window.hide();
  });
  window.on("closed", () => {
    gettingStarted = null;
    if (!anyDocumentOpen()) app.quit();
  });
  window.loadURL("solder://editor/getting-started.html");
  return window;
}

/** Shows the Getting Started window, on the next carousel page. */
function showGettingStarted() {
  gettingStarted ??= createGettingStarted();
  changeStartState(nextCarouselPage(startState));
  const window = gettingStarted;
  if (window.webContents.isLoading()) window.once("ready-to-show", () => showWindow(window));
  else showWindow(window);
}

/**
 * After the last project closes LabVIEW shows no window: the Getting Started window is minimized, not shown, and does not
 * come back by itself (measured: s3 Q4; whether it is minimized or hidden is unverified). The last OVI closing still shows it (DT-052).
 */
function afterLastProjectClosed() {
  if (quitting || process.env.SOLDER_CAPTURAS) return app.quit();
  gettingStarted ??= createGettingStarted();
  const window = gettingStarted;
  if (window.webContents.isLoading()) window.once("ready-to-show", () => window.minimize());
  else window.minimize();
}

/** What a page learns about its OVI when it starts. */
const describe = (entry) => ({ id: entry.id, kind: entry.kind, text: entry.initialText, ...(entry.kind === ENTRY_KINDS.CONTROL && { applied: appliedTextOf(entry) }), key: keyOf(entry), name: oviName(entry), untitledNumber: entry.untitledNumber, instance: entry.instance ?? null });

async function readTextOrNull(key) {
  try {
    return await readFile(key, "utf8");
  } catch {
    return null;
  }
}

function handleRequests() {
  const openOf = (event) => oviOfContents.get(event.sender.id);
  // A page's owner is the window it is in now, its own or the docked one (DT-101).
  const ownerOf = (event) => hostWindowOf(event.sender) ?? BrowserWindow.fromWebContents(event.sender);

  projects.registerRequests();
  optionsDialog.registerRequests(ownerOf);
  contextHelp.registerRequests();
  explainError.registerRequests();
  specificationDialog.registerRequests();
  buildHost.registerRequests();
  ipcMain.handle("ovi:init", async (event) => {
    const { entry } = openOf(event);
    return { ...describe(entry), windowStyle: await readWindowStyle(entry.path), oviLibRoot: OVI_LIB };
  });
  registerRunReservations({ ipcMain, webContents });
  // What an OVI's hierarchy calls, as its page sees it: an open caller keeps a subOVI closed with Defer Decision in memory.
  ipcMain.on("ovi:callees", (event, keys) => {
    const open = openOf(event);
    if (open) open.calls = keys;
    refreshGlobalMemory();
  });
  // Scrolling is saved with the OVI and never marks it modified (DT-078).
  ipcMain.on("ovi:scrolled", (event, origin) => {
    const open = openOf(event);
    const kind = WINDOW_KINDS.find((candidate) => open.windows[candidate]?.webContents.id === event.sender.id);
    if (kind) open.origins[kind] = origin;
  });
  ipcMain.on("ovi:cambio", (event, text) => {
    const open = openOf(event);
    const previous = open.entry.current;
    recordChange(open.entry, text);
    followFirstObject(open.entry, text);
    textWaiters.changed(open.entry);
    setTitles(open);
    // A type definition's edits reach its instances when it is applied or saved, not as they are made (published text).
    if (editChangesCallers(open.entry) && changesWhatCallersSee(previous, text)) announceEdit(open.entry);
  });
  ipcMain.handle("ovi:guardar", async (event, text, saveAs) => {
    const open = openOf(event);
    const written = await writeOVI(open, ownerOf(event), text, saveAs);
    return written === null ? null : { ruta: keyOf(open.entry), nombre: oviName(open.entry), texto: written };
  });
  // File ▸ Open: another OVI, in its own windows.
  ipcMain.handle("ovi:abrir", async (event) => {
    const owner = ownerOf(event);
    const result = await dialog.showOpenDialog(owner, { title: "Open", properties: ["openFile"], filters: OPEN_FILTERS });
    if (!result.canceled && result.filePaths.length) await openPath(result.filePaths[0], owner);
  });
  // A subOVI opened by double click or Open Front Panel; `key` is its absolute path.
  // Nothing goes back: what openPath returns may hold windows, which cannot cross to the page.
  ipcMain.handle("ovi:open-path", async (event, key) => {
    await openPath(key, ownerOf(event));
  });
  // Make Type Def.: the object's .octl text in, the untitled key its object follows out (DT-104 stage a2).
  ipcMain.handle("typedef:make", (_event, text) => makeTypeDefinition(text));
  // Open Front Panel on a Global Variable with no global: a new "Global N" with the empty global's text, linked by its key.
  ipcMain.handle("global:new-for-node", (_event, text) => {
    const key = openNewGlobal(null, { forNode: true, text });
    return { key, name: oviName(registry.list().find((entry) => keyOf(entry) === key)) };
  });
  // Create SubOVI (DT-164): the new OVI's text in, the untitled key it is called by out; and what its Undo and Redo do to it.
  ipcMain.handle("subovi:make", (_event, text, proposedName) => makeSubOVI(text, proposedName));
  ipcMain.handle("subovi:undone", (event, key) => subOVIUndone(openOf(event).entry.id, key, ownerOf(event)));
  ipcMain.handle("subovi:returns", (_event, key) => subOVIReturns(key));
  // The OVI made apart, when its code would wait for itself: its windows open (measured).
  ipcMain.on("subovi:open-apart", (_event, text) => {
    const { entry } = registry.open({ initialText: text });
    entry.unsavedFromStart = true;
    recordChange(entry, text);
    openWindows(entry);
  });
  // File ▸ Apply Changes of the control editor: its text is published and its instances apply it (DT-104 stage b).
  ipcMain.on("typedef:apply", (event, text) => {
    const { entry } = openOf(event);
    applyControl(entry, text);
    announceEdit(entry, FOLLOW.apply);
  });
  // The name of the type definition at `key`, as a question about it says it (Disconnect from Type Def.): "Control N" for an untitled one.
  ipcMain.handle("typedef:name", (_event, key) => {
    const definition = inMemoryWithKey(key);
    return definition ? oviName(definition.entry) : null;
  });
  // Select an OVI...: the file dialog; returns the absolute path or nothing.
  ipcMain.handle("ovi:choose-subovi", async (event) => {
    const result = await dialog.showOpenDialog(ownerOf(event), { title: "Select an OVI", properties: ["openFile"], filters: OVI_AND_POLYMORPHIC_FILTERS });
    return result.canceled || !result.filePaths.length ? null : pathKey(result.filePaths[0]);
  });
  // The browse button of a File Path Control: the file dialog (Browse Options are not offered yet: one existing file); returns the absolute path or nothing.
  ipcMain.handle("path:choose", async (event) => {
    const result = await dialog.showOpenDialog(ownerOf(event), { title: "Select a file", properties: ["openFile"] });
    return result.canceled || !result.filePaths.length ? null : result.filePaths[0];
  });
  // The browse button of the Call Library Function Node (DT-080): shared libraries first, as LabVIEW's filter; returns the absolute path or nothing.
  ipcMain.handle("library:choose", async (event) => {
    const result = await dialog.showOpenDialog(ownerOf(event), { title: "Select a library", properties: ["openFile"], filters: LIBRARY_FILTERS });
    return result.canceled || !result.filePaths.length ? null : result.filePaths[0];
  });
  // A Run's file dialog (DT-067, amendment of 2026-10-29): the system's own, in the folder of the last file chosen;
  // returns the system's name of the file chosen, or nothing for Cancel.
  ipcMain.handle("run:choose-file", async (event, request) => {
    const { kind, options } = systemDialogFor(request, lastFileDialogFolder);
    const owner = ownerOf(event);
    const result = kind === "open" ? await dialog.showOpenDialog(owner, options) : await dialog.showSaveDialog(owner, options);
    const chosen = chosenFileOf(kind, result);
    if (chosen !== null) lastFileDialogFolder = folderAfter(chosen);
    return chosen;
  });
  // File Dialog (DT-069): the system's dialog for its request; returns `{ paths, exists }`, or nothing for Cancel. A
  // start path that is a folder opens there, a file opens its folder (measured, the name box empty); unwired, the
  // last folder. `exists` is whether everything chosen exists (measured: false for a new name).
  ipcMain.handle("run:file-dialog", async (event, request) => {
    const startFolder = request.startPath ? await folderOfStart(request.startPath) : lastFileDialogFolder;
    const { kind, options } = fileDialogFor(request, startFolder, request.defaultName);
    const owner = ownerOf(event);
    const result = kind === "open" ? await dialog.showOpenDialog(owner, options) : await dialog.showSaveDialog(owner, options);
    const paths = chosenFilesOf(kind, result);
    if (paths === null) return null;
    lastFileDialogFolder = folderAfter(paths[0]);
    const exists = (await Promise.all(paths.map(pathExists))).every(Boolean);
    return { paths, exists };
  });
  // A Run's confirmation (op 5, Delete with confirm): whether OK was pressed.
  ipcMain.handle("run:confirm", async (event, question) => confirmedBy(await dialog.showMessageBox(ownerOf(event), confirmationBoxFor(question))));
  // A Run's error dialog (DT-043, DT-137): a window of its own over the OVI's windows; the button pressed, or nothing.
  ipcMain.handle("run:error-dialog", (event, question) => {
    const open = openOf(event);
    if (!open) return null;
    const windows = { panel: open.windows["front-panel"], diagram: open.windows["block-diagram"] };
    return runErrorDialogs.ask(open.entry.id, question, windows);
  });
  ipcMain.on("run:close-error-dialog", (event, id) => {
    const open = openOf(event);
    if (open) runErrorDialogs.takeBack(open.entry.id, id);
  });
  ipcMain.handle("error-dialog:question", (event) => runErrorDialogs.questionOf(event.sender.id));
  ipcMain.on("error-dialog:shown", (event, size) => runErrorDialogs.shown(event.sender.id, size));
  ipcMain.on("error-dialog:answer", (event, value) => runErrorDialogs.answer(event.sender.id, value));
  // The text of every OVI that an OVI reaches, as it is in memory: an open subOVI with its unsaved edits (issue #20).
  ipcMain.handle("ovi:subovi-texts", (event, text) => {
    const entry = openOf(event).entry;
    return readHierarchyTexts(keyOf(entry), text, readOVIText, OVI_LIB);
  });
  // The same for an OVI that is about to be placed as a subOVI: its own text and that of its subOVIs.
  ipcMain.handle("ovi:subovi-texts-of", async (_event, key) => {
    const text = await readOVIText(key);
    if (text === null) return { texts: {}, missing: [key] };
    const { texts, missing } = await readHierarchyTexts(key, text, readOVIText, OVI_LIB);
    return { texts: { [key]: text, ...texts }, missing };
  });
  // One clipboard for all the open OVIs, kept as text: what a window copies reaches every window (spec/05 rule 73).
  ipcMain.handle("clipboard:read", () => sharedClipboard);
  ipcMain.on("clipboard:write", (_event, text) => {
    sharedClipboard = text;
    broadcast("clipboard:changed", text);
  });
  ipcMain.handle("error-list:show-warnings", () => showWarnings);
  ipcMain.on("error-list:set-show-warnings", (_event, on) => {
    showWarnings = !!on;
    broadcast("error-list:show-warnings-changed", showWarnings);
  });
  ipcMain.on("ovi:error", (event, message) => {
    dialog.showMessageBox(ownerOf(event), { type: "error", message: "The OVI cannot be opened.", detail: message });
  });
  ipcMain.on("ovi:avisar", (event, message, detail) => {
    dialog.showMessageBox(ownerOf(event), { type: "warning", message, detail });
  });
  // The Getting Started window: what it remembers, a recent file clicked, and View ▸ Getting Started Window....
  ipcMain.handle("start:init", () => ({ ...startState, version: app.getVersion() }));
  ipcMain.handle("start:open-recent", (event, filePath) => openPath(filePath, ownerOf(event)));
  ipcMain.on("start:show", () => showGettingStarted());
  // File ▸ New OVI (Ctrl+N): a blank OVI, numbered after every Untitled before it.
  ipcMain.on("ovi:new", () => openNewOVI());
  // File ▸ Close (Ctrl+W): on the Front Panel the whole OVI leaves memory; on the Block Diagram only that window hides.
  ipcMain.on("ovi:close-window", (event) => {
    const open = openOf(event);
    if (open.windows["block-diagram"]?.webContents.id === event.sender.id) return open.windows["block-diagram"].hide();
    closeOVI(open);
  });
  // An OVI that runs may answer for its window (DT-146): its page says that it has to be asked, and later that it may close.
  ipcMain.on("ovi:asks-before-closing", (event, asks) => (openOf(event).asksBeforeClosing = asks === true));
  ipcMain.on("ovi:may-close", (event) => closeOVI(openOf(event), { isAllowed: true }));
  // File ▸ New...: the New dialog; its OK opens what was chosen and Cancel only closes it.
  // The New dialog remembers the project it was opened from, which Add to project adds to (measured: new-custom-control.md Q2).
  ipcMain.on("ovi:new-dialog", (event) => {
    newDialogProject = projects.placeOfPage(event.sender.id);
    showNewDialog(ownerOf(event));
  });
  ipcMain.handle("new-dialog:init", () => ({ projectName: newDialogProject?.name ?? null }));
  ipcMain.on("new-dialog:accept", (_event, creation, addToProject) => {
    closeNewDialog();
    const project = addToProject ? newDialogProject : null;
    const created = NEW_DIALOG_CREATIONS[creation]?.(project);
    if (project && created?.id) projects.newItemAdded(project.id, created);
  });
  // Select a Control...: the file dialog, then the `.octl` at the path chosen, as `{ path, text }`; nothing for Cancel (DT-107).
  ipcMain.handle("control:choose", async (event) => {
    const result = await dialog.showOpenDialog(ownerOf(event), SELECT_CONTROL_DIALOG);
    if (result.canceled || !result.filePaths.length) return null;
    return { path: pathKey(result.filePaths[0]), text: await readFile(result.filePaths[0], "utf8") };
  });
  // Customize Control... and Advanced ▸ Customize...: the one panel object's `.octl` object, copied unlinked (DT-107).
  ipcMain.on("control:customize", (event, object) => openCustomizedControl(openOf(event), object));
  ipcMain.on("new-dialog:cancel", () => closeNewDialog());
  // The Polymorphic OVI window's Add...: LabVIEW's dialog is titled "Select the VI to Open" (measured); ours says OVI.
  ipcMain.handle("polymorphic:choose-instance", async (event) => {
    const result = await dialog.showOpenDialog(ownerOf(event), { title: "Select the OVI to Open", properties: ["openFile"], filters: FILTERS });
    return result.canceled || !result.filePaths.length ? null : pathKey(result.filePaths[0]);
  });
  // Its Edit Icon...: until Solder has an icon editor, an SVG file is the icon (a deviation from LabVIEW, spec rule 123).
  ipcMain.handle("polymorphic:choose-icon", async (event) => {
    const result = await dialog.showOpenDialog(ownerOf(event), { title: "Select an SVG icon", properties: ["openFile"], filters: ICON_FILTERS });
    return result.canceled || !result.filePaths.length ? null : readTextOrNull(result.filePaths[0]);
  });
  // File ▸ Close All.
  ipcMain.on("ovi:close-all", (event) => closeAllOVIs(ownerOf(event)));
  // Window ▸ Show Project and the File and Project menus' Save Project and Close Project act on the OVI's project.
  ipcMain.on("ovi:project-command", (event, command) => {
    const projectId = openOf(event)?.entry.project;
    if (projectId !== undefined) projects.runForProject(projectId, command, ownerOf(event));
  });
  // An OVI that could not be read closes without asking: there is nothing to save.
  ipcMain.on("ovi:close", (event) => closeOVI(openOf(event), { force: true }));
  // File ▸ Exit: asks about each OVI with unsaved changes, then quits (REPORT.md §3).
  ipcMain.on("ovi:salir", exitApplication);
  // Ctrl+E: the other window of the OVI, from either (REPORT.md §7). A control's one window has no other: it does nothing (measured).
  ipcMain.on("ovi:toggle-window", (event) => {
    const open = openOf(event);
    if (!hasOviWindows(open.entry)) return;
    const kind = WINDOW_KINDS.find((candidate) => open.windows[candidate].webContents.id === event.sender.id);
    showWindow(open.windows[otherWindowKind(kind)]);
  });
  ipcMain.on("ovi:reveal-diagram", (event) => {
    const diagram = openOf(event)?.windows["block-diagram"];
    if (diagram && !diagram.isShown()) showWindow(diagram);
  });
  // Ctrl+T: Window ▸ Tile Left and Right (REPORT.md §4). A control's one window is not tiled: it does nothing (measured).
  ipcMain.on("ovi:tile", (event) => {
    const open = openOf(event);
    if (hasOviWindows(open.entry)) tileWindows(open);
  });
  // A Run that talks to instruments gets its own port to the I/O process (DT-065 §3).
  ipcMain.on("io:connect", (event) => event.sender.postMessage("io:port", null, [instrumentIo.connect()]));
  // A window attaches to the Run of its own OVI in the run service as a viewer (DT-134 stage c); it never names the OVI.
  ipcMain.on("run:attach", (event) => {
    const open = openOf(event);
    if (open?.entry.kind === ENTRY_KINDS.OVI) event.sender.postMessage("run:port", null, [instrumentIo.holdInRunService(open.entry.id)]);
  });
}

const RUN_ENGINE = runEngineAskedFor(process.argv, process.env);

// Solder's VISA runs in a process of its own, so that a fault of its native code does not end the editor.
// When it ends, every window is told: a Run waiting for an instrument fails instead of hanging.
const instrumentIo = createInstrumentIoProcess({
  fork: () =>
    utilityProcess.fork(path.join(HERE, "io-process.mjs"), [], {
      serviceName: "Solder instrument I/O",
      // The run service there runs OVIs on the engine this editor was started with (DT-134, run-engine.mjs).
      env: { ...process.env, SOLDER_ENGINE: RUN_ENGINE, [ADDON_LIBRARY_FOLDERS_VARIABLE]: JSON.stringify(INSTALLED_ADDONS.libraryFolders) },
    }),
  createChannel: () => new MessageChannelMain(),
  onExit: () => {
    if (quitting) return;
    // The OVIs in memory are held in a new run process, then the windows attach to it again (DT-134 stage c §1).
    runHolds.holdAgain();
    broadcast("io:exited");
  },
});

/**
 * The main process's hold on every OVI in memory in the run service (DT-134 stage c §1); the service says over it when
 * each starts or stops running, which its titles follow.
 */
const runHolds = createRunHolds({
  hold: (key, onMessage) => {
    const port = instrumentIo.holdInRunService(key, { view: false });
    port.on("message", ({ data }) => onMessage(data));
    port.start();
    return port;
  },
  onRunningChanged: (key) => {
    const open = openOVIs.get(key);
    if (open) setTitles(open);
    // A Run that ended or was aborted asks nothing any more (DT-137).
    if (!runHolds.isRunning(key)) runErrorDialogs.closeFor(key);
  },
});

/** The OVI (or project) file named on the command line: a double click on a file in the system's file manager starts Solder with it. */
const oviFileInArguments = (argv) => argv.slice(1).find((argument) => (isOVIFile(argument) || isForeignFile(argument) || isPolymorphicPath(argument) || isProjectPath(argument)) && !argument.startsWith("-"));

// Every window stays on Solder's own pages (DT-133 §4); set before the first window is created.
closeDebuggingPort(app);
guardEveryPage(app);
refuseEveryPermission(app);

// One Solder at a time: opening an OVI file while it runs opens it in the running one.
if (!app.requestSingleInstanceLock()) app.quit();
app.on("second-instance", (_event, argv) => {
  const file = oviFileInArguments(argv);
  if (file) openPath(path.resolve(file));
});

/** A message box over the window in front, or on its own when none is. */
const showMessageBoxInFront = (options) => {
  const owner = BaseWindow.getFocusedWindow();
  return owner ? dialog.showMessageBox(owner, options) : dialog.showMessageBox(options);
};

/** How long a small file of a release may take. */
const RELEASE_FILE_TIMEOUT_MS = 30_000;
async function fetchReleaseFile(address) {
  const response = await net.fetch(address, { signal: AbortSignal.timeout(RELEASE_FILE_TIMEOUT_MS) });
  if (!response.ok) throw new Error(`${address} answered ${response.status}`);
  return new Uint8Array(await response.arrayBuffer());
}

/** The beta's update at start-up (DT-082). electron-updater is loaded only when it is used. */
async function offerUpdate() {
  if (!shouldCheckForUpdates({ isPackaged: app.isPackaged, env: process.env, keys: UPDATE_KEYS })) return;
  const { autoUpdater } = (await import("electron-updater")).default;
  await checkForUpdatesAtStart(autoUpdater, {
    currentVersion: app.getVersion(),
    checkSignature: (updateInfo) => checkUpdateSignature(updateInfo, { keys: UPDATE_KEYS, fetchFile: fetchReleaseFile }),
    ask: async ({ title, message, detail }) => {
      const { response } = await showMessageBoxInFront({ type: "info", title, message, detail, buttons: UPDATE_BUTTONS, defaultId: 0, cancelId: UPDATE_BUTTONS.length - 1 });
      return UPDATE_BUTTON_ANSWERS[response];
    },
    tell: ({ title, message, detail }) => showMessageBoxInFront({ type: "info", title, message, detail }),
    log: (message) => console.warn(message),
  });
}

app.whenReady().then(async () => {
  // The menu bar is LabVIEW's, painted in the page.
  Menu.setApplicationMenu(null);
  // The preferences first: the panel style decides the sheet served to the first page.
  await preferences.load();
  layouts.load();
  panelStyles.load();
  serve();
  handleRequests();
  layouts.registerRequests();
  panelStyles.registerRequests(ipcMain);
  // SOLDER_ABRIR=<file.ovi>: starts with that OVI open instead of a new one (for the comparisons of capturing-labview.md §5).
  await loadStartState();
  OPEN_FILTERS[0].extensions.push(...(await findForeignFormats()));
  app.on("before-quit", () => {
    quitting = true;
    instrumentIo.stop();
  });
  // LabVIEW starts on its Getting Started window; started with a VI file it opens only that VI (REPORT.md §3).
  // The captures for the comparisons start on a new OVI.
  const fileToOpen = process.env.SOLDER_ABRIR ?? oviFileInArguments(process.argv);
  if (fileToOpen && isProjectPath(fileToOpen)) await projects.openPath(path.resolve(fileToOpen));
  else if (fileToOpen) {
    const first = await openFirstFile(path.resolve(fileToOpen)).catch(async (error) => {
      await dialog.showMessageBox(cannotOpenBox(error));
      return null;
    });
    if (!first) showGettingStarted();
    else if (process.env.SOLDER_CAPTURAS) capture(first.windows, process.env.SOLDER_CAPTURAS);
  } else if (process.env.SOLDER_CAPTURAS) capture(openNewOVI().windows, process.env.SOLDER_CAPTURAS);
  else showGettingStarted();
  offerUpdate();
});

app.on("window-all-closed", () => app.quit());

/** A page's window goes a tick after its contents (page-window.mjs); this is long enough for it, and too short to be noticed. */
const WINDOW_GONE_MS = 50;

/** Which of Solder's pages has the keyboard, to know when the application loses it. */
app.on("web-contents-created", (_event, contents) => {
  contents.on("focus", () => contextHelp.applicationHasFocus(true));
  // The focus of the next page of Solder's, if it goes to one, comes after this.
  contents.on("blur", () => setTimeout(() => contextHelp.applicationHasFocus(webContents.getAllWebContents().some((other) => !other.isDestroyed() && other.isFocused())), 0));
  contents.once("destroyed", () => setTimeout(() => contextHelp.closeWithTheLast(BaseWindow.getAllWindows().filter((open) => open !== contextHelp.window()).length), WINDOW_GONE_MS));
});
