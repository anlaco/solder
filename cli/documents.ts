// A document of the command line, whatever its format: it is opened into Solder's model, and it is the model that is saved, always as
// an `.ovi`. There is no path from one format to the other that does not go through the model.

import { writeFileSync } from "node:fs";
import path from "node:path";

import { loadDocumentReaders, readForeignDocument, readerFor } from "../application/build/document-readers.ts";
import { OviProblems, loadOviFiles } from "../application/build/ovi-files.ts";
import { aTexto } from "../core/model/ovi-format.ts";
import type { OviFiles } from "../application/build/ovi-files.ts";
import type { Catalog } from "../core/model/catalog-shapes.ts";
import type { Graph } from "../core/model/graph-shapes.ts";

export interface OpenDocument {
  /** Is it of a format that Solder does not write? */
  isForeign: boolean;
  graph: Graph;
  /** The catalog the graph is read with, which knows the OVIs it calls. */
  catalog: Catalog;
}

/** Opens `file`, an `.ovi` or one of a format there is a reader for. Throws OviProblems when it cannot be. */
export async function openDocument(file: string, files: OviFiles): Promise<OpenDocument> {
  const reader = readerFor(await loadDocumentReaders(), file);
  if (!reader) return { isForeign: false, ...loadOviFiles(file, files) };
  return { isForeign: true, graph: readForeignDocument(reader, file, files.catalog), catalog: files.catalog };
}

/** Where Save As puts `file` when nobody says: beside it, with its name. */
export const besideAsOvi = (file: string): string => path.join(path.dirname(file), `${path.parse(file).name}.ovi`);

/** Saves the document as the `.ovi` `target`. A file that is there is only replaced when `replace` says so. */
export function saveAsOvi({ graph, catalog }: OpenDocument, target: string, { replace = false } = {}): void {
  try {
    writeFileSync(target, aTexto(graph, catalog), { flag: replace ? "w" : "wx" });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new OviProblems([`${target} is already there: say --replace to write over it, or --output for another place.`]);
    throw error;
  }
}
