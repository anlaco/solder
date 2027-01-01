// The name a value carries along its wire, and the names the elements of its clusters take (DT-161), as LabVIEW 2026 Q3 has them
// (labview-captures/reports/2026-12-25-bundle-names.md). A name never decides whether a wire is whole: it is read by Bundle with
// nothing wired on top, whose elements take the names of what is wired to them.
//
// A value leaves a control, a constant, a local or a subOVI with a label, keeps it through tunnels, shift registers, Case
// tunnels and Select, and loses it in any other function.

import { rowOfPort } from "./cluster-node-ports.ts";
import { CREATE_USER_EVENT, isUserEventRefnum } from "./dynamic-events.ts";
import { linkedObject } from "./local-variable.ts";
import { valuePort, initialPort } from "./shift-register.ts";
import { esArray, esCluster } from "./types.ts";
import type { Catalog, Port } from "./catalog-shapes.ts";
import type { ConnectedWire, DiagramNode, Graph } from "./graph-shapes.ts";
import type { ClusterType, DataType, ElementType } from "./types.ts";

const NO_NAME = "";

const isConstant = (node: DiagramNode): boolean => node.tipo === "const" || /-(const|constant)$/.test(node.tipo);

/** The nodes that give one of their inputs: the names of all of them are merged. */
const MERGING_BLOCKS = new Set(["select", "case-tunnel-out", "build-array"]);

/** The inputs of a merging node that are its values, in the order in which the last one wins: Select's t and f, a Case tunnel's frames, Build Array's rows from the top. */
const mergedInputs = (inputs: Port[]): Port[] => inputs.filter((port) => port.name !== "s");

/** Of the names that meet, the last that is not empty (measured, whatever the order of wiring). */
const lastName = (names: string[]): string => names.findLast((name) => name !== NO_NAME) ?? NO_NAME;

/** The name of what comes out where values of these names go in together, as in Equal?: theirs when it is one (measured on Equal?; on the other functions, unverified). */
export const sharedName = (names: string[]): string => (names.every((name) => name === names[0]) ? names[0] ?? NO_NAME : NO_NAME);

const innermost = (type: DataType | undefined): DataType | undefined => (esArray(type) ? type.array : type);

/** `type` with its elements named after those of `sources`, element by element and at every depth: the last name that is not empty wins (measured). */
export function withMergedNames(type: DataType, sources: (DataType | undefined)[]): DataType {
  if (esArray(type)) return { ...type, array: withMergedNames(type.array, sources) as ElementType };
  if (!esCluster(type)) return type;
  const clusters = sources.map(innermost).filter(esCluster).filter(({ cluster }) => cluster.length === type.cluster.length);
  if (!clusters.length) return type;
  return {
    cluster: type.cluster.map((field, place) => ({
      name: lastName(clusters.map(({ cluster }) => cluster[place].name)),
      type: withMergedNames(field.type, clusters.map(({ cluster }) => cluster[place].type)),
    })),
  };
}

/** What the names of a diagram are read from: its nodes, the wire that ends on an input (`node.port`) and the types resolved so far. */
export interface NameSources {
  graph: Graph;
  catalog: Catalog;
  wireInto: ReadonlyMap<string, ConnectedWire>;
  outputTypes: ReadonlyMap<string, DataType | undefined>;
}

/** The names of the values of one diagram, looked for from where they are asked. */
export class ValueNames {
  readonly sources: NameSources;
  readonly nodes: Map<unknown, DiagramNode>;

  constructor(sources: NameSources) {
    this.sources = sources;
    this.nodes = new Map(sources.graph.nodos.map((node) => [node.id, node]));
  }

  /** The name of what the wire into `port` of `node` carries; none without a wire. `seen`: the inputs already asked, for a wire that closes a cycle. */
  into(node: DiagramNode, port: string, seen = new Set<string>()): string {
    const input = `${node.id}.${port}`;
    const wire = this.sources.wireInto.get(input);
    const source = wire && this.nodes.get(wire.de.nodo);
    if (!source || seen.has(input)) return NO_NAME;
    return this.leaving(source, wire.de.puerto!, new Set([...seen, input]));
  }

  /** The name of the value that leaves `node` by `port`. */
  leaving(node: DiagramNode, port: string, seen = new Set<string>()): string {
    const { graph, catalog } = this.sources;
    if (catalog.bloque(node.tipo).panel || isConstant(node)) return node.label?.text ?? NO_NAME;
    switch (node.tipo) {
      // A control reference is called as its control (measured, reports/2027-01-01-dynamic-events-dialog.md Q1).
      case "control-reference": case "local-variable": return linkedObject(graph, node)?.label?.text ?? NO_NAME;
      // Unverified: only a local was measured.
      case "global-variable": return (node.config?.item as string | null | undefined) ?? NO_NAME;
      case "subvi": return catalog.puertos(node).out.find((output) => output.name === port)?.label ?? NO_NAME;
      case "unbundle": return this.clusterInto(node, "value")?.cluster[rowOfPort(port)]?.name ?? NO_NAME;
      case "unbundle-by-name": return catalog.puertos(node).out.find((output) => output.name === port)?.label ?? NO_NAME;
      // An indexing tunnel's value is an array with no name, or an element, whose own label Solder does not keep.
      case "tunnel-in": case "tunnel-out": return node.config?.indexado || node.config?.concatenating ? NO_NAME : this.into(node, "x", seen);
      // A shift register's value has the name of its initial value, at each turn and at the end.
      case "shift-register-left": return this.into(node, initialPort(0), seen);
      case "shift-register-right": return this.ofRegister(node, seen);
    }
    if (!MERGING_BLOCKS.has(node.tipo) || node.tipo === "build-array") return NO_NAME;
    return lastName(mergedInputs(catalog.puertos(node).in).map((input) => this.into(node, input.name, seen)));
  }

  private ofRegister(right: DiagramNode, seen: Set<string>): string {
    const left = this.nodes.get(right.config?.par);
    return left ? this.leaving(left, valuePort(0), seen) : NO_NAME;
  }

  private typeInto(node: DiagramNode, port: string): DataType | undefined {
    const wire = this.sources.wireInto.get(`${node.id}.${port}`);
    return wire && this.sources.outputTypes.get(`${wire.de.nodo}.${wire.de.puerto}`);
  }

  private clusterInto(node: DiagramNode, port: string): ClusterType | undefined {
    const type = this.typeInto(node, port);
    return esCluster(type) ? type : undefined;
  }

  /** Whether what leaves `node` takes its elements' names here, and not with its type. */
  renames(node: DiagramNode): boolean {
    return (node.tipo === "bundle" && !node.config?.type) || node.tipo === CREATE_USER_EVENT || MERGING_BLOCKS.has(node.tipo);
  }

  /** `type`, which leaves `node`, with the names LabVIEW gives its elements, for a node of `renames`: a Bundle's own with nothing on top, and those merged where clusters meet. */
  named(node: DiagramNode, type: DataType | undefined): DataType | undefined {
    if (node.tipo === "bundle" && esCluster(type)) {
      const inputs = this.sources.catalog.puertos(node).in.filter((port) => rowOfPort(port.name) >= 0);
      return { cluster: type.cluster.map((field, row) => ({ ...field, name: this.into(node, inputs[row].name) })) };
    }
    // A user event is called as its data (measured, DT-185).
    if (isUserEventRefnum(type) && node.tipo === CREATE_USER_EVENT) return { ...type, name: this.into(node, "user-event-datatype") };
    if (type === undefined || !esCluster(innermost(type))) return type;
    return withMergedNames(type, mergedInputs(this.sources.catalog.puertos(node).in).map((port) => this.typeInto(node, port.name)));
  }
}

/** The element of `type` that a row of a By Name node names. */
export function elementNamed<Field extends { name?: string; nombre?: string }>(fields: Field[], name: string): Field | undefined {
  const found = fields.find((field) => (field.name ?? field.nombre) === name);
  // Until 0.26 a Bundle's elements had no names, and a By Name node wired to it named its first one "": an OVI saved then still reads it.
  return found ?? (name === NO_NAME ? fields[0] : undefined);
}
