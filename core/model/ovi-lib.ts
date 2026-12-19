// ovi.lib, Solder's own library of OVIs (DT-073): a folder shipped with Solder whose OVIs a caller names by a
// symbolic path, `<ovilib>/Instr/VISA Configure Serial Port (Instr).ovi`, resolved against the ovi.lib of the
// Solder that opens it, as LabVIEW stores `<vilib>\Utility\error.llb\Clear Errors.vi` (measured,
// labview-captures/reports/2026-11-05-vilib-and-type-polymorphic.md §A). Pure: it works on strings with `/` as the
// separator, so the command line, the main process and the page share it.

/** The root token of a stored path into ovi.lib, as LabVIEW's `<vilib>`. */
export const OVI_LIB_TOKEN = "<ovilib>";

/**
 * The extensions of an OVI file, the one written first (DT-094); the others are DT-051's `.sdg` and the first `.qvi`,
 * which still open.
 */
export const OVI_EXTENSIONS = [".ovi", ".sdg", ".qvi"];

/** What the hierarchy and a subOVI's description add after an OVI of ovi.lib, as LabVIEW adds "(vi.lib)". */
export const OVI_LIB_MARK = "(ovi.lib)";

/** Where `<ovilib>` paths resolve: the folders, ovi.lib's first, and the position of the folder that holds each file. */
export interface OviLibLocator {
  roots: string[];
  files: Record<string, number>;
}

/** What `<ovilib>` paths are resolved against: one folder, a locator, or nothing known. */
export type OviLib = string | OviLibLocator | null | undefined;

const withSlashes = (path: string): string => path.replaceAll("\\", "/");
const withoutTrailingSlash = (path: string): string => path.replace(/\/+$/, "");

/** Does a stored path name an OVI of ovi.lib? */
export const isOviLibPath = (storedPath: string): boolean => withSlashes(storedPath).startsWith(`${OVI_LIB_TOKEN}/`);

/**
 * What `<ovilib>` paths are resolved against: either one folder (a string), or a locator when add-ons bring their
 * own `ovi.lib/` folders (DT-081 §4). A locator is plain data, `{ roots, files }`: `roots` lists the folders, ovi.lib's
 * first, and `files` says for each relative path the position of the root that holds it. The page cannot ask the disk
 * which folder has a file, so the main process builds it once at start-up and the resolving stays pure.
 */
export function buildOviLibLocator(roots: string[], listRelativeFiles: (root: string) => Iterable<string>): OviLibLocator {
  const files: Record<string, number> = {};
  roots.forEach((root, rootPosition) => {
    for (const relativePath of listRelativeFiles(root)) {
      const key = withSlashes(relativePath);
      if (!Object.hasOwn(files, key)) files[key] = rootPosition; // an earlier root hides a later one's copy
    }
  });
  return { roots: roots.map(withSlashes), files };
}

const isLocator = (oviLib: unknown): oviLib is OviLibLocator => typeof oviLib === "object" && oviLib !== null && Array.isArray((oviLib as Partial<OviLibLocator>).roots);
const rootsOf = (oviLib: OviLib): string[] => (isLocator(oviLib) ? oviLib.roots : oviLib ? [oviLib] : []);

/** The folder that holds the file `relativePath` of ovi.lib: the first one if no folder is known to have it. */
function rootHolding(relativePath: string, oviLib: string | OviLibLocator): string {
  if (!isLocator(oviLib)) return oviLib;
  const rootPosition = Object.hasOwn(oviLib.files, relativePath) ? oviLib.files[relativePath]! : 0;
  return oviLib.roots[rootPosition]!;
}

const extensionOf = (relativePath: string): string | undefined => OVI_EXTENSIONS.find((extension) => relativePath.toLowerCase().endsWith(extension));

/**
 * The relative path of the file a stored path names. Solder renamed what it ships from `.ovi` to `.ovi` (DT-094 §3),
 * so a caller saved before still names `<ovilib>/…/X.sdg`: when the locator does not know that file but knows the same
 * name with another OVI extension, that one is it.
 */
function fileNamed(relativePath: string, oviLib: string | OviLibLocator): string {
  const extension = extensionOf(relativePath);
  if (!isLocator(oviLib) || Object.hasOwn(oviLib.files, relativePath) || !extension) return relativePath;
  const stem = relativePath.slice(0, -extension.length);
  const renamed = OVI_EXTENSIONS.map((other) => `${stem}${other}`).find((candidate) => Object.hasOwn(oviLib.files, candidate));
  return renamed ?? relativePath;
}

/**
 * The absolute path of a stored `<ovilib>/…` path, against `oviLib` (a folder or a locator). With nothing known (a
 * caller that does not know where ovi.lib is) the stored path is returned as it is, so that it is reported as not found.
 */
export function resolveOviLibPath(storedPath: string, oviLib: OviLib): string {
  if (!oviLib) return storedPath;
  const relativePath = fileNamed(withSlashes(storedPath).slice(OVI_LIB_TOKEN.length + 1), oviLib);
  return `${withoutTrailingSlash(withSlashes(rootHolding(relativePath, oviLib)))}/${relativePath}`;
}

const rootContaining = (absolutePath: string, oviLib: OviLib): string | undefined =>
  rootsOf(oviLib).find((root) => withSlashes(absolutePath).startsWith(`${withoutTrailingSlash(withSlashes(root))}/`));

/** Does an absolute path lie inside ovi.lib or, with a locator, inside any add-on's ovi.lib folder? */
export function isInOviLib(absolutePath: string, oviLib: OviLib): boolean {
  return rootContaining(absolutePath, oviLib) !== undefined;
}

/**
 * The symbolic path a caller stores for an OVI of ovi.lib chosen at `absolutePath`, or null if it is elsewhere, or if
 * that symbolic path would lead to another file (ovi.lib's own copy of the same relative path, or a file the locator
 * does not know).
 */
export function oviLibPathFor(absolutePath: string, oviLib: OviLib): string | null {
  const root = rootContaining(absolutePath, oviLib);
  if (root === undefined) return null;
  const symbolic = `${OVI_LIB_TOKEN}/${withSlashes(absolutePath).slice(withoutTrailingSlash(withSlashes(root)).length + 1)}`;
  return resolveOviLibPath(symbolic, oviLib) === withSlashes(absolutePath) ? symbolic : null;
}

/** How the hierarchy names an OVI: its file name, with "(ovi.lib)" after it when it is one of ovi.lib's. */
export function hierarchyName(absolutePath: string, oviLib: OviLib): string {
  const fileName = withSlashes(absolutePath).split("/").pop()!;
  return isInOviLib(absolutePath, oviLib) ? `${fileName} ${OVI_LIB_MARK}` : fileName;
}
