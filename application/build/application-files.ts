// The files of a built application that are its own (DT-145 §6): its module, its panel's document and the manifest that
// says what is in the folder and what the Run starts from, read by native/solder-runtime/src/application.rs. The page, the
// libraries and the programs come from whoever builds it, and the manifest says them too.

import { createHash } from "node:crypto";

import { compilar } from "../../core/compiler/compiler.ts";
import { HOST_CONTRACT_VERSION } from "../../core/compiler/host-imports.ts";
import { MAXIMUM_PAGES } from "../../core/compiler/runtime-functions.ts";
import { defaultValue } from "../../core/model/control-values.ts";
import { createRunStart } from "../../core/runtime/run-start.ts";
import { emptyRunState, runStartState } from "../../editor/src/front-panel/panel-properties.mjs";
import { panelDocument } from "./panel-document.ts";
import type { CompileError } from "../../core/compiler/compiler-shapes.ts";
import type { CompiledModule } from "../../core/compiler/compiler.ts";
import type { Catalog } from "../../core/model/catalog-shapes.ts";
import type { Graph, NodeId } from "../../core/model/graph-shapes.ts";
import type { StartWord } from "../../core/runtime/run-start.ts";

/** The version of the folder's form: `FORMAT` in application.rs. */
const FORMAT = 1;
export const MANIFEST = "application.json";

/** Files by their path in the folder. */
export type ApplicationFiles = Map<string, Uint8Array>;

export interface ApplicationSource {
  /** The top-level OVI, and the catalog with the OVIs it calls. */
  graph: Graph;
  catalog: Catalog;
  /** The OVI's file name, which its errors give. */
  oviName: string;
  title: string;
}

const text = (content: unknown): Uint8Array => new TextEncoder().encode(`${JSON.stringify(content, bigIntAsText)}\n`);
/** An I64's value is kept as its decimal text, which every reader of a value takes (DT-122). */
const bigIntAsText = (_key: string, value: unknown) => (typeof value === "bigint" ? value.toString() : value);
const hexadecimal = (bytes: Uint8Array): string => Buffer.from(bytes).toString("hex");
const words = (list: StartWord[]) => list.map(([address, value]) => [address, value | 0]);

/** An application is compiled without the debugger's hooks, which it has no use for and take long to load (DT-145 §5). */
export const withoutDebugging = (graph: Graph): Graph => ({ ...graph, vi: { ...graph.vi, execution: { ...graph.vi?.execution, "allow-debugging": false } } });

/** What the Run starts from: every control and indicator with the value saved in the OVI, its default. */
function manifestStart(compiled: CompiledModule, graph: Graph) {
  const objects = [...compiled.controles, ...compiled.indicadores];
  const nodeOf = (id: NodeId) => graph.nodos.find((node) => node.id === id)!;
  const values = Object.fromEntries(objects.map(({ nodo }) => [nodo, defaultValue(nodeOf(nodo))]));
  const panel = runStartState(graph, emptyRunState(), compiled.panelObjects.map(({ nodo }) => nodo));
  const start = createRunStart(compiled, values, { panel, panelOpen: true });
  return {
    memoryPages: compiled.memoryPages, maximumPages: MAXIMUM_PAGES, outboxCell: compiled.panelOutbox.cell, inboxCell: compiled.panelInbox.cell,
    wordsBefore: words(start.wordsBefore), controlValues: hexadecimal(start.controlValues), indicatorValues: hexadecimal(start.indicatorValues),
    wordsAfter: words(start.wordsAfter), strings: start.strings.map(([cell, bytes]) => [cell, hexadecimal(bytes)]),
    globals: compiled.globalItems.map(({ globalKey, signature, slotCell }) => ({ global: globalKey, signature, slotCell })),
    clumpCounts: [compiled.clumps.length, ...compiled.planes.map((plan) => plan.length)],
  };
}

/** The SHA-256 of each file, by its name and in the names' order, so that the same application gives the same manifest. */
function hashesOf(files: ApplicationFiles): Record<string, string> {
  const hashes = [...files].map(([name, bytes]) => [name, createHash("sha256").update(bytes).digest("hex")]);
  return Object.fromEntries(hashes.sort(([one], [other]) => (one < other ? -1 : 1)));
}

/** What an application is built with besides its OVI. */
export interface ApplicationParts {
  /** The page and the libraries: the program that runs the application checks them, as its own files. */
  shared?: ApplicationFiles;
  /**
   * Solder's programs, as they were when it was built. They are only written down, not checked: an old application is
   * patched by replacing its programs (DT-145 §5).
   */
  programs?: ApplicationFiles;
  /** The version of Solder that builds it. */
  solder?: string;
  /** The application's own version (its build specification's). */
  version?: string;
  /** The libraries the system has to have. */
  systemLibraries?: string[];
}

/**
 * The files of the application of `source`, `parts.shared` among them, with its manifest; or the errors that keep the OVI
 * from compiling.
 */
export function applicationFiles({ graph, catalog, oviName, title }: ApplicationSource, { shared = new Map(), programs = new Map(), solder, version, systemLibraries = [] }: ApplicationParts = {}): { files: ApplicationFiles } | { errors: CompileError[] } {
  const compiled = compilar(withoutDebugging(graph), catalog, { name: oviName });
  if ("errores" in compiled) return { errors: compiled.errores };
  const files: ApplicationFiles = new Map(shared);
  files.set("application.wasm", compiled.bytes);
  files.set("panel/panel.json", text(panelDocument({ graph, catalog, compiled, title })));
  files.set(MANIFEST, text({
    format: FORMAT, hostContract: HOST_CONTRACT_VERSION, title, version, solder, systemLibraries: [...systemLibraries].sort(),
    files: hashesOf(files), programs: hashesOf(programs), start: manifestStart(compiled, graph),
  }));
  return { files };
}
