// Files of other formats that Solder opens when a reader for them is installed. Solder itself brings none: a reader is a package,
// `solder-document-readers`, that a developer links in `node_modules`; an installed Solder loads code only from its own archive
// (DT-169), so it has none either, and does not offer them.
//
// A reader gives a diagram of Solder's model, whole or not at all. What is open is then a document whose format is not `.ovi`: it is
// edited and run like any other, and never written over, for Solder does not write that format.

import { readFileSync } from "node:fs";
import path from "node:path";

import { cambiarNodo, conectar, crearNodo, nuevo, tipos } from "../../core/model/graph.ts";
import { OviProblems } from "./ovi-files.ts";
import type { Catalog } from "../../core/model/catalog-shapes.ts";
import type { Graph } from "../../core/model/graph-shapes.ts";

/** What of Solder a reader builds its diagram with; given to it, so that it needs to know no path of Solder's. */
export interface ReaderTools {
  catalog: Catalog;
  graph: typeof GRAPH_TOOLS;
}

const GRAPH_TOOLS = { cambiarNodo, conectar, crearNodo, nuevo, tipos };

export interface DocumentReader {
  /** The extension of its files, with the dot and in lower case. */
  extension: string;
  /** The diagram of a file, and a line for each thing it has that Solder does not. Throws, with the reason for the user, when it cannot be read. */
  open(bytes: Uint8Array, tools: ReaderTools): { graph: Graph; missing: string[] };
}

// In a variable, so that the type check does not ask for a package that may not be there.
const READERS_PACKAGE: string = "solder-document-readers";

/** The readers installed; none, for most. */
export async function loadDocumentReaders(): Promise<readonly DocumentReader[]> {
  try {
    return ((await import(READERS_PACKAGE)) as { readers: readonly DocumentReader[] }).readers;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ERR_MODULE_NOT_FOUND" && (error as Error).message.includes(READERS_PACKAGE)) return [];
    throw error;
  }
}

/** The reader for `file`, by its extension; undefined for an `.ovi`, or when there is none. */
export const readerFor = (readers: readonly DocumentReader[], file: string): DocumentReader | undefined =>
  readers.find(({ extension }) => path.extname(file).toLowerCase() === extension);

/** The diagram of `file`. Throws OviProblems when it cannot be read, or when Solder does not have all that it holds: it would compute something else. */
export function readForeignDocument(reader: DocumentReader, file: string, catalog: Catalog): Graph {
  let opened: ReturnType<DocumentReader["open"]>;
  try {
    opened = reader.open(readFileSync(file), { catalog, graph: GRAPH_TOOLS });
  } catch (error) {
    throw new OviProblems([`${file}: ${(error as Error).message}`]);
  }
  if (opened.missing.length) throw new OviProblems([`${file}: Solder does not have all that this file holds yet:`, ...opened.missing.map((line) => `  ${line}`)]);
  return opened.graph;
}
