// Projects (DT-099): a `.sdproj` is LabVIEW's `.lvproj` copied one to one in JSON. Read from LabVIEW 2026 Q3's own
// files (reports/2026-11-17-project-explorer-s1.md): one item tree under the target My Computer, the user's items
// written sorted by name, then always Dependencies and Build Specifications. Dependencies is never written with
// contents: it is computed from the items' callees when the project is open (DT-099 §4).
//
// An item is `{ name, kind, path?, autoPopulating?, items? }`: its name in the tree, its kind (LabVIEW's item types
// in Solder's words, DT-099 §2), the file or folder it stands for by a path relative to the `.sdproj`'s folder (DT-099
// §3), whether a folder mirrors a folder on disk, and the items a folder or a target holds. Pure: no files are read.
//
// The project, its window and each item may hold the user's `comment` (DT-100 §6): it is kept on its object, so it goes
// where the item goes when the tree is edited, and it is written first in the object, as file-comments.ts writes it.

import { applicationFromFile, applicationToFile } from "./build-specification.ts";
import { isPolymorphicPath } from "./polymorphic.ts";
import { OVI_EXTENSIONS } from "./ovi-lib.ts";
import { CONTROL_FILE_EXTENSION } from "./type-definition.ts";
import { validateOrThrow } from "./schema-errors.ts";
import validateSdproj from "./schema/sdproj.ts";
import type { ApplicationSpecification } from "./build-specification.ts";

export const PROJECT_EXTENSION = ".sdproj";

/** The version of the `.sdproj` format this Solder reads and writes; a newer one is refused. */
export const PROJECT_VERSION = 3;

/** LabVIEW's item types, as the `.sdproj` writes them (DT-099 §2). */
export const ITEM_KINDS = Object.freeze({ TARGET: "my-computer", OVI: "ovi", DOCUMENT: "document", FOLDER: "folder", DEPENDENCIES: "dependencies", BUILD: "build", EXE: "exe" } as const);

export type ItemKind = (typeof ITEM_KINDS)[keyof typeof ITEM_KINDS];

/** An item of the project's tree (see the head of this file). */
export interface ProjectItem {
  comment?: string;
  name: string;
  kind: ItemKind;
  path?: string;
  /** A new OVI not saved yet: the editor's open entry it names. */
  unsavedOvi?: string;
  unsavedControl?: true;
  autoPopulating?: true;
  /** What an item of kind `exe` builds (DT-145 step 9). */
  application?: ApplicationSpecification;
  items?: ProjectItem[];
}

/** Where the project's window was: its place and size, in pixels. */
export interface ProjectWindow {
  comment?: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A project as the editor holds it. */
export interface Project {
  comment?: string;
  items: ProjectItem[];
  window?: ProjectWindow;
}

/** The names LabVIEW gives the fixed items (measured), which a project file always holds. */
export const MY_COMPUTER = "My Computer";
export const DEPENDENCIES = "Dependencies";
export const BUILD_SPECIFICATIONS = "Build Specifications";

/** The items LabVIEW keeps last under a target, in this order, whatever the user adds (measured). */
const FIXED_KINDS: ItemKind[] = [ITEM_KINDS.DEPENDENCIES, ITEM_KINDS.BUILD];

export class ProjectFileError extends Error {}

/** Does a path name a project? */
export const isProjectPath = (path: unknown): boolean => typeof path === "string" && path.toLowerCase().endsWith(PROJECT_EXTENSION);

/** The extension of a control file (DT-093 §5), which LabVIEW lists as a VI item (measured: a `.ctl` is written `Type="VI"`). */
const CONTROL_EXTENSION = CONTROL_FILE_EXTENSION;

/** The kind of item a file becomes when it is added: an OVI (a polymorphic OVI and a control too, as LabVIEW's are VIs), or a document. */
export function itemKindOf(path: string): ItemKind {
  const lower = path.toLowerCase();
  const isOVI = OVI_EXTENSIONS.some((extension) => lower.endsWith(extension)) || isPolymorphicPath(path) || lower.endsWith(CONTROL_EXTENSION);
  return isOVI ? ITEM_KINDS.OVI : ITEM_KINDS.DOCUMENT;
}

/** A file's name, the last part of its path, as the tree names the item. */
export const fileNameOf = (path: string): string => path.replaceAll("\\", "/").split("/").pop()!;

/** A new blank project, as File ▸ Create Project... ▸ Blank Project makes it: My Computer with its two fixed items. */
export const blankProject = (): Project => ({
  items: [{ name: MY_COMPUTER, kind: ITEM_KINDS.TARGET, items: [{ name: DEPENDENCIES, kind: ITEM_KINDS.DEPENDENCIES }, { name: BUILD_SPECIFICATIONS, kind: ITEM_KINDS.BUILD }] }],
});

/** Two names in LabVIEW's order: by name, whatever the case ("EnumTD.ctl" before "q3.vi", measured). */
const byName = (first: string, second: string): number => first.localeCompare(second, "en", { sensitivity: "base" });

/**
 * The items of a target or folder as LabVIEW writes and shows them (measured, Arrange By ▸ Name): folders first, then
 * the other items, each group by name; the fixed items last in their order.
 */
export function inFileOrder(items: ProjectItem[]): ProjectItem[] {
  const fixed = FIXED_KINDS.map((kind) => items.find((item) => item.kind === kind)).filter((item) => item !== undefined);
  const own = items.filter((item) => !FIXED_KINDS.includes(item.kind));
  const sorted = (group: ProjectItem[]) => group.sort((first, second) => byName(first.name, second.name));
  return [...sorted(own.filter((item) => item.kind === ITEM_KINDS.FOLDER)), ...sorted(own.filter((item) => item.kind !== ITEM_KINDS.FOLDER)), ...fixed];
}

/**
 * An OVI made in the project and never saved (My Computer ▸ New ▸ OVI, project-new-ovis.ts) has no path: it names the
 * editor's open entry instead. It lives only in the text the editor compares to tell whether the project changed; no
 * saved file holds it, since Save Project saves every new OVI first, as LabVIEW does (measured:
 * reports/2026-11-19-project-new-vi.md Q5).
 */
const UNSAVED_OVI_KEY = "unsaved-ovi";
/** Marks a new, unsaved OVI as a control (My Computer ▸ New ▸ Type Definition, DT-107), so its row shows the type definition icon. */
const UNSAVED_CONTROL_KEY = "unsaved-control";

/** The `comment` of an object read from the file (DT-100 §6), as the keys to spread into what is read. The object is any JSON. */
const commentOf = (object: any): { comment?: string } => (typeof object?.comment === "string" ? { comment: object.comment } : {});

/** An item as the file holds it; Dependencies is written with no contents, whatever the tree shows (measured). */
function itemToFile(item: ProjectItem): Record<string, unknown> {
  const file: Record<string, unknown> = { ...commentOf(item), name: item.name, kind: item.kind };
  if (item.path !== undefined) file.path = item.path;
  if (item.unsavedOvi !== undefined) file[UNSAVED_OVI_KEY] = item.unsavedOvi;
  if (item.unsavedControl) file[UNSAVED_CONTROL_KEY] = true;
  if (item.autoPopulating) file["auto-populating"] = true;
  if (item.application) file.application = applicationToFile(item.application);
  // Dependencies and an auto-populating folder are written with no contents: both are read again from the disk (measured).
  if (item.items && item.kind !== ITEM_KINDS.DEPENDENCIES && !item.autoPopulating) file.items = inFileOrder(item.items).map(itemToFile);
  return file;
}

/** The text of a project: JSON indented by two spaces; saving an unchanged project gives the same text (measured in LabVIEW). */
export function writeProject(project: Project): string {
  const window = project.window && { ...commentOf(project.window), ...project.window };
  const file = { ...commentOf(project), "solder-project": PROJECT_VERSION, items: project.items.map(itemToFile), ...(window && { window }) };
  return `${JSON.stringify(file, null, 2)}\n`;
}

/** Where the project's window was, as the `.sdproj` keeps it (DT-099 §4): its place and size, in pixels. */
const WINDOW_KEYS = ["x", "y", "width", "height"];
// The window as the file holds it: any JSON, checked here.
const windowFromFile = (window: any): ProjectWindow | undefined => (window && WINDOW_KEYS.every((key) => Number.isFinite(window[key])) ? ({ ...commentOf(window), ...Object.fromEntries(WINDOW_KEYS.map((key) => [key, window[key]])) } as ProjectWindow) : undefined);

/** The project without its window's place: what the editor compares to tell whether it changed (DT-099 §4). */
export const withoutWindow = ({ window: _place, ...project }: Project): Project => project;

/** An item read from the file, checked as far as the core needs. */
// The item as the file holds it: any JSON, checked here.
function itemFromFile(file: any, where: string): ProjectItem {
  if (typeof file?.name !== "string" || !Object.values(ITEM_KINDS).includes(file.kind)) throw new ProjectFileError(`${where}: an item has a name and one of the kinds ${Object.values(ITEM_KINDS).join(", ")}`);
  const item: ProjectItem = { ...commentOf(file), name: file.name, kind: file.kind };
  if (typeof file.path === "string") item.path = file.path;
  if (typeof file[UNSAVED_OVI_KEY] === "string") item.unsavedOvi = file[UNSAVED_OVI_KEY];
  if (file[UNSAVED_CONTROL_KEY] === true) item.unsavedControl = true;
  if (file["auto-populating"] === true) item.autoPopulating = true;
  if (file.application !== undefined) item.application = applicationFromFile(file.application);
  if (Array.isArray(file.items)) item.items = inFileOrder(file.items.map((inner: unknown) => itemFromFile(inner, `${where}/${file.name}`)));
  return item;
}

/** A project read from its text or object. Throws `ProjectFileError` when it is not a `.sdproj` this Solder reads. */
export function readProject(text: unknown): Project {
  // Any JSON at all until it is checked against the schema below.
  let file: any;
  try {
    file = typeof text === "string" ? JSON.parse(text) : text;
  } catch (error) {
    throw new ProjectFileError(`not a project: ${(error as Error).message}`);
  }
  const version = file?.["solder-project"];
  if (!Number.isInteger(version) || version < 1 || version > PROJECT_VERSION) throw new ProjectFileError(`project format version ${version}: this Solder reads versions 1 to ${PROJECT_VERSION}`);
  // Validated against its schema once the version is known to be readable (DT-132).
  validateOrThrow(file, validateSdproj, ProjectFileError);
  if (!Array.isArray(file.items) || !file.items.some((item: { kind?: unknown } | null) => item?.kind === ITEM_KINDS.TARGET)) throw new ProjectFileError("a project holds the target My Computer");
  const window = windowFromFile(file.window);
  return { ...commentOf(file), items: file.items.map((item: unknown) => itemFromFile(item, "")), ...(window && { window }) };
}

/** The target My Computer of a project. */
export const myComputer = (project: Project): ProjectItem | undefined => project.items.find((item) => item.kind === ITEM_KINDS.TARGET);

/** Every item of the tree with a path on disk, at any depth, Dependencies excluded. */
export function itemsWithPaths(project: Project): ProjectItem[] {
  const found: ProjectItem[] = [];
  const walk = (items: ProjectItem[]) => {
    for (const item of items) {
      if (item.kind === ITEM_KINDS.DEPENDENCIES) continue;
      if (item.path !== undefined && item.kind !== ITEM_KINDS.FOLDER) found.push(item);
      if (item.items) walk(item.items);
    }
  };
  walk(project.items);
  return found;
}

/** LabVIEW's reason for a file that is already an item (measured: "Unable to Add Items", 0xDAC2). */
export const ALREADY_IN_PROJECT = "An item with this path already exists in the project.";

/** The project with `added` appended to the target's items. */
// The tree is kept in LabVIEW's order (Arrange By ▸ Name, the default), so the window draws it as it is and the file
// is written the same.
const withTargetItem = (project: Project, added: ProjectItem): Project => ({ ...project, items: project.items.map((item) => (item.kind === ITEM_KINDS.TARGET ? { ...item, items: inFileOrder([...item.items!, added]) } : item)) });

/** A file item for `storedPath`. */
export const fileItem = (storedPath: string): ProjectItem => ({ name: fileNameOf(storedPath), kind: itemKindOf(storedPath), path: storedPath });

/**
 * The project with the files at `storedPaths` added under the target (Add ▸ File...), or, given `folderName`, inside a
 * new folder of that name (Add ▸ Folder (Snapshot)..., stored as a virtual folder with its files, measured). A file
 * already in the project is skipped and returned in `refused`, as LabVIEW reports it in "Unable to Add Items".
 */
export function addFiles(project: Project, storedPaths: string[], folderName?: string): { project: Project; refused: string[] } {
  const present = new Set(itemsWithPaths(project).map((item) => item.path));
  const refused = storedPaths.filter((path) => present.has(path));
  const files = storedPaths.filter((path) => !present.has(path)).map(fileItem);
  if (!files.length && folderName === undefined) return { project, refused };
  const added: ProjectItem[] = folderName === undefined ? files : [{ name: folderName, kind: ITEM_KINDS.FOLDER, items: inFileOrder(files) }];
  return { project: added.reduce(withTargetItem, project), refused };
}

/** The name LabVIEW gives a new virtual folder (measured). */
export const NEW_FOLDER_NAME = "New Folder";

/** The project with a new empty virtual folder under the target (My Computer ▸ New ▸ Virtual Folder). */
export const addVirtualFolder = (project: Project, name = NEW_FOLDER_NAME): Project => withTargetItem(project, { name, kind: ITEM_KINDS.FOLDER, items: [] });

/** The project with an auto-populating folder that mirrors the folder at `storedPath` (Add ▸ Folder (Auto-populating)...). */
export const addAutoPopulatingFolder = (project: Project, storedPath: string): Project => withTargetItem(project, { name: fileNameOf(storedPath), kind: ITEM_KINDS.FOLDER, path: storedPath, autoPopulating: true, items: [] });

/** The folder item LabVIEW's Dependencies groups `vi.lib` under (measured); Solder's library, `ovi.lib`, goes there. */
export const LIBRARY_FOLDER = "ovi.lib";

/**
 * What the tree shows under Dependencies (measured: reports/2026-11-17-project-explorer-s1.md Q4): every file the
 * items call, at any depth (subOVIs and type definitions), that is not an item itself. Those of Solder's library go
 * into one folder item, `ovi.lib`, first; the rest follow; each list sorted by file name. `itemKeys` are the absolute
 * keys of the items, `calleesOf(key)` the absolute keys a file calls directly, `isLibraryKey(key)` whether a key is in
 * Solder's library. Returns `{ library, others }`, lists of keys.
 */
export function dependencyKeys(itemKeys: string[], calleesOf: (key: string) => Iterable<string> | null | undefined, isLibraryKey: (key: string) => boolean): { library: string[]; others: string[] } {
  const items = new Set(itemKeys);
  const reached = new Set<string>();
  const pending = [...itemKeys];
  while (pending.length) {
    for (const callee of calleesOf(pending.pop()!) ?? []) {
      if (reached.has(callee)) continue;
      reached.add(callee);
      pending.push(callee);
    }
  }
  const dependencies = [...reached].filter((key) => !items.has(key)).sort((first, second) => byName(fileNameOf(first), fileNameOf(second)));
  return { library: dependencies.filter(isLibraryKey), others: dependencies.filter((key) => !isLibraryKey(key)) };
}
