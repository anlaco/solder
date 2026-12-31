// An OVI read from its file with every OVI it calls, for whoever is outside the editor's windows: the command line and the
// process that builds an application (DT-145 step 9). What cannot be read or does not compile is said in lines of text.

import { readFileSync } from "node:fs";
import path from "node:path";

import { loadHierarchy } from "../../core/model/hierarchy.ts";
import { leer } from "../../core/model/ovi-format.ts";
import { isOviLibPath, resolveOviLibPath } from "../../core/model/ovi-lib.ts";
import { readPolymorphic } from "../../core/model/polymorphic.ts";
import { readTypeDefinition } from "../../core/model/type-definition.ts";
import type { CompileError } from "../../core/compiler/compiler-shapes.ts";
import type { Catalog, LoadedOvi } from "../../core/model/catalog-shapes.ts";
import type { Graph } from "../../core/model/graph-shapes.ts";

/** Why an OVI cannot be loaded or built, a line for each reason. */
export class OviProblems extends Error {
  readonly lines: string[];

  constructor(lines: string[]) {
    super(lines.join("\n"));
    this.lines = lines;
  }
}

export interface OviFiles {
  catalog: Catalog;
  /** What `<ovilib>/…` paths are resolved with (installed-addons.mjs). */
  oviLib: Parameters<typeof resolveOviLibPath>[1];
  /** The text of a file; an error with the code ENOENT when it is not there. */
  readText?: (file: string) => string;
  /** What is done to each OVI's graph as it is read. */
  prepare?: (graph: Graph, file: string) => Graph;
}

const readFromDisk = (file: string): string => readFileSync(file, "utf8");

/** The OVI of `file`, with its catalog, which knows the OVIs it calls. */
export function loadOviFiles(file: string, { catalog, oviLib, readText = readFromDisk, prepare = (graph) => graph }: OviFiles): { graph: Graph; catalog: Catalog } {
  /** What `read` makes of a file; null for one that is not there, which the hierarchy reports at its caller. */
  const readOrNull = <Read>(key: string, read: (text: string) => Read): Read | null => {
    try {
      return read(readText(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return null;
      throw new OviProblems([`${key}: ${(error as Error).message}`]);
    }
  };
  const hierarchy = loadHierarchy(path.resolve(file), catalog, {
    // Each OVI is at the path its caller stores relative to itself (DT-045), or in ovi.lib for a `<ovilib>/…` path (DT-073).
    resolvePath: (caller, stored) => (isOviLibPath(stored) ? path.resolve(resolveOviLibPath(stored, oviLib)) : path.resolve(path.dirname(caller), stored)),
    loadOVI: (key, oviCatalog) => readOrNull(key, (text) => prepare(leer(text, oviCatalog), key)),
    loadPolymorphic: (key) => readOrNull(key, readPolymorphic),
    // A type definition that is missing or cannot be read breaks the OVI that follows it, as LabVIEW's does (DT-096 §3).
    loadTypeDefinition: (key) => {
      try {
        return readTypeDefinition(readText(key), catalog);
      } catch {
        return null;
      }
    },
  });
  if (hierarchy.errors.length) throw new OviProblems(hierarchy.errors.map(({ vi, motivo }) => `${vi ?? file}: ${motivo}`));
  const { g, cat } = hierarchy.ovis.get(hierarchy.root) as LoadedOvi;
  return { graph: g, catalog: cat };
}

/** The errors that keep `graph`, the OVI of `file`, from compiling: each says the wire's two ends or the node it is about (issue #5). */
export function compileErrorLines(errors: CompileError[], graph: Graph, file: string): string[] {
  const nodes = new Map(graph.nodos.map((node) => [node.id, node]));
  type WireEnd = (typeof graph.cables)[number]["de"];
  const endText = (end: WireEnd): string => ("suelto" in end && end.suelto ? "a loose end" : `${nodes.get(end.nodo!)?.name ?? end.nodo}.${end.puerto}`);
  const subjectOf = ({ cable, nodo }: CompileError): string | null => {
    if (cable !== undefined) {
      const wire = graph.cables.find((candidate) => candidate.id === cable);
      return wire ? `the wire ${endText(wire.de)} → ${endText(wire.a)}` : `the wire ${cable}`;
    }
    if (nodo === undefined) return null;
    const node = nodes.get(nodo);
    return `the node "${node?.label?.text ?? node?.name ?? nodo}"`;
  };
  return errors.map((error) => {
    const subject = subjectOf(error);
    return `${file}: ${subject ? `${subject}: ` : ""}${error.motivo}`;
  });
}
