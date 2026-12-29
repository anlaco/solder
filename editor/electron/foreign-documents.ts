// Documents of the editor that are not `.ovi` files (application/build/document-readers.ts). Their windows take the model, which
// reaches them as text, like that of every document; what the file is, its format, the registry keeps apart. Solder does not write
// those formats, so one that is open is never written over: its Save offers to save it as an `.ovi`.

import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { loadDocumentReaders, readForeignDocument, readerFor } from "../../application/build/document-readers.ts";
import { cargarCatalogo } from "../../core/model/graph.ts";
import { aTexto } from "../../core/model/ovi-format.ts";
import type { DocumentReader } from "../../application/build/document-readers.ts";

const SCHEMAS = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../docs/schema");
const readSchema = (name: string) => JSON.parse(readFileSync(path.join(SCHEMAS, name), "utf8"));

let readers: readonly DocumentReader[] = [];

/** Finds the readers installed, once, before any file is opened; the extensions they add to File ▸ Open, as its dialog takes them. */
export async function findForeignFormats(): Promise<string[]> {
  readers = await loadDocumentReaders();
  return readers.map(({ extension }) => extension.slice(1));
}

export const isForeignFile = (file: string): boolean => readerFor(readers, file) !== undefined;

/** The model of `file` as the text its windows take, and its format. Throws OviProblems when it cannot be opened whole. */
export function readForeignText(file: string): { text: string; format: string } {
  const reader = readerFor(readers, file)!, catalog = cargarCatalogo(readSchema("blocks.json"), readSchema("properties.json"));
  return { text: aTexto(readForeignDocument(reader, file, catalog), catalog), format: reader.extension.slice(1) };
}

const SAVE_AS_OVI = 0, CANCEL = 1;

/** What Save says of a document that is not an `.ovi`: its button number `SAVE_AS_OVI` goes on to Save As. */
export const saveForeignQuestion = (name: string) => ({
  type: "warning" as const,
  message: `Solder does not write files like "${name}".`,
  detail: "The file is not touched. The changes can be saved as an .ovi.",
  buttons: ["Save as .ovi...", "Cancel"],
  defaultId: SAVE_AS_OVI,
  cancelId: CANCEL,
  noLink: true,
});

export const goesOnToSaveAs = (response: number): boolean => response === SAVE_AS_OVI;
