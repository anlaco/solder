// A path taken apart and put together, as text: a root that nothing climbs out of, and the names below it. With `/` as the
// separator whatever the system, as ovi-paths.mjs explains. Pure.

export interface PathParts {
  /** `/`, `C:/`, `//server/share/` or, for a relative path, nothing. */
  root: string;
  segments: string[];
}

const WINDOWS_DRIVE = /^[A-Za-z]:\//;
/**
 * A folder shared by a server, Windows' `\\server\share`. `\\?\` and `\\.\` are not servers but other ways to write any
 * path, a share included (`\\?\UNC\server\share`), so they are not taken for one; nor is `..` a server or a share.
 */
const NETWORK_SHARE = /^\/\/(?!(?:\?|\.\.?)\/)([^/]+)\/(?!\.\.?(?:\/|$))[^/]+(?=\/|$)/;

export const withSlashes = (path: string): string => path.replaceAll("\\", "/");

/** Is it a path from the root of a disk, and not one relative to a folder? */
export const isAbsolutePath = (path: string): boolean => withSlashes(path).startsWith("/") || WINDOWS_DRIVE.test(withSlashes(path));

function rootOf(slashed: string): string {
  const share = slashed.match(NETWORK_SHARE)?.[0];
  if (share) return `${share}/`;
  if (slashed.startsWith("/")) return "/";
  return slashed.match(WINDOWS_DRIVE)?.[0] ?? "";
}

export function splitPath(path: string): PathParts {
  const slashed = withSlashes(path);
  const root = rootOf(slashed);
  return { root, segments: slashed.slice(root.length).split("/").filter((segment) => segment && segment !== ".") };
}

/** Resolves `..`; one at the root goes nowhere. */
export function collapse({ root, segments }: PathParts): PathParts {
  const kept: string[] = [];
  for (const segment of segments) {
    if (segment !== "..") kept.push(segment);
    else if (kept.length && kept.at(-1) !== "..") kept.pop();
    else if (!root) kept.push(segment);
  }
  return { root, segments: kept };
}

export const joinPath = ({ root, segments }: PathParts): string => root + segments.join("/");

/** The server a path is on, in lower case since Windows tells no case apart; none for a path of this computer. */
const serverOf = (path: string): string | undefined => withSlashes(path).match(NETWORK_SHARE)?.[1].toLowerCase();

/**
 * `path`, or what is left of it on this computer when it is on a server that `reader`, the file that names it, is not on.
 * On Windows only looking for a file on a server gives it the user's credentials (NTLM), so opening a file somebody else
 * made must not be enough for that (DT-045, amendment of 2026-12-26).
 */
export function withinReach(path: string, reader: string): string {
  const server = serverOf(path);
  return server === undefined || server === serverOf(reader) ? path : path.replace(/^\/+/, "/");
}
