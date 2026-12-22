// The libraries a built application brings (DT-145 §6): those its OVIs name by a path, and those of the add-ons, go to its
// `libraries` folder, where the library host looks first; one the system has is only named, for whoever installs the
// application. A path of this computer means nothing on another, so in the application the node names the file alone.

import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";

import { CALL_LIBRARY, callLibraryConfig } from "../../core/model/call-library.ts";
import type { DiagramNode, Graph } from "../../core/model/graph-shapes.ts";
import type { ApplicationFiles } from "./application-files.ts";

/** Where the application keeps them: `LIBRARIES_FOLDER` in native/solder-runtime/src/main.rs. */
export const LIBRARIES_FOLDER = "libraries";

/** The extension `.*` stands for, and what the system's libraries begin with, as native/solder-io/src/library.rs has them. */
const EXTENSION: Partial<Record<NodeJS.Platform, string>> = { win32: ".dll", darwin: ".dylib" };
const LINUX_EXTENSION = ".so";
const ANY_EXTENSION = ".*";

const isPath = (name: string): boolean => /[/\\]/.test(name);
const isFile = (file: string): boolean => existsSync(file) && statSync(file).isFile();

/** The file of this system a node's library name stands for. */
function platformName(name: string): string {
  return name.endsWith(ANY_EXTENSION) ? name.slice(0, -ANY_EXTENSION.length) + (EXTENSION[process.platform] ?? LINUX_EXTENSION) : name;
}

/** The file of the library `name`, given with no folder, in the first of `folders` that has it. */
function findInFolders(name: string, folders: string[]): string | undefined {
  const file = platformName(name);
  const fileNames = process.platform === "win32" ? [file] : [file, `lib${file}`];
  return folders.flatMap((folder) => fileNames.map((fileName) => path.join(folder, fileName))).find(isFile);
}

/** Gathers the libraries of an application as its OVIs are read. */
export class ApplicationLibraries {
  /** The names of the libraries the system has to have. */
  readonly ofTheSystem = new Set<string>();
  /** Why the application cannot be built: a library that is not there, or two with one name. */
  readonly problems: string[] = [];
  /** Whether an OVI takes a library's path from its diagram, which is known only as it runs. */
  pathsFromDiagram = false;
  /** Whether any OVI calls a library at all. */
  used = false;
  readonly #addonFolders: string[];
  /** Each library brought: its file name in the application and the file it comes from. */
  readonly #brought = new Map<string, string>();

  constructor(addonFolders: string[]) {
    this.#addonFolders = addonFolders;
  }

  /** The OVI `graph`, of the file `ovi`, with its nodes naming the libraries as the application has them. */
  prepare(graph: Graph, ovi: string): Graph {
    return { ...graph, nodos: graph.nodos.map((node) => (node.tipo === CALL_LIBRARY ? this.#prepareNode(node, ovi) : node)) };
  }

  /** The files of the `libraries` folder. */
  files(): ApplicationFiles {
    return new Map([...this.#brought].map(([name, file]) => [`${LIBRARIES_FOLDER}/${name}`, new Uint8Array(readFileSync(file))]));
  }

  #prepareNode(node: DiagramNode, ovi: string): DiagramNode {
    this.used = true;
    const { library, ...config } = callLibraryConfig(node.config);
    this.pathsFromDiagram ||= config["specify-path-on-diagram"];
    // An empty name calls nothing, and one wired on the diagram is not the node's.
    if (!library || config["specify-path-on-diagram"]) return node;
    if (!isPath(library)) {
      const found = findInFolders(library, this.#addonFolders);
      if (found) this.#bring(found, ovi);
      else this.ofTheSystem.add(platformName(library));
      return node;
    }
    const file = path.resolve(platformName(library));
    if (isFile(file)) this.#bring(file, ovi);
    else this.problems.push(`${ovi}: the library "${library}" cannot be found.`);
    return { ...node, config: { ...node.config, library: path.basename(file) } } as DiagramNode;
  }

  #bring(file: string, ovi: string): void {
    const name = path.basename(file);
    const other = this.#brought.get(name);
    if (other !== undefined && other !== file) this.problems.push(`${ovi}: the application would have two libraries named ${name}: ${other} and ${file}.`);
    this.#brought.set(name, file);
  }
}
