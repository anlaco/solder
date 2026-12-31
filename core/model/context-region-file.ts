// How Context Regions (DT-131) go between the graph and the flat form of an .ovi: `layout.context-regions` lists the regions, and each member says `region` with its region's name, in its `layout.diagram` entry or in its free label. In
// the file itself the members hang from their region: context-region-nesting.ts turns one form into the other. The compiler never reads them.

import { cambiarNodo, crearNodo } from "./graph.ts";
import { CONTEXT_REGION, SIZE_MODE, isContextRegion, sizeModeOf } from "./context-region.ts";
import type { Catalog } from "./catalog-shapes.ts";
import type { SizeMode } from "./context-region.ts";
import type { Graph, NodeId } from "./graph-shapes.ts";

/** A region as the flat form's `layout.context-regions` holds it. */
export interface RegionRecord {
  name: string;
  label: string;
  x: number;
  y: number;
  width: number;
  height: number;
  size?: SizeMode;
  inside?: string;
  frame?: number;
  region?: string;
}

/** An entry of `layout.diagram` as far as membership goes: the region of a member, by name. */
interface LayoutPlace {
  region?: string;
}

/** Throws the reader's error with `message`. */
type Fail = (message: string) => never;

/** Drops the keys whose value is undefined, so that the file says nothing it does not need. */
const withoutUndefined = (object: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));

/** A size mode as the file says it: `{ mode: "fixed" }`, or nothing for free, the default. */
const sizeToFile = (size: SizeMode): SizeMode | undefined => (size.mode === SIZE_MODE.FREE ? undefined : { mode: size.mode });

const sizeFromFile = (size: Partial<SizeMode> | undefined): SizeMode => ({ mode: size?.mode ?? SIZE_MODE.FREE });

/** The file's records of the regions of `g`, or undefined when it has none. `nameOf(id)` is a node's name in the file. */
export function regionsToFile(g: Graph, nameOf: (id: NodeId) => string | undefined): RegionRecord[] | undefined {
  const records = g.nodos.filter(isContextRegion).map((region) =>
    withoutUndefined({
      name: region.name,
      label: region.label?.text ?? "",
      x: region.x,
      y: region.y,
      width: region.tam!.ancho,
      height: region.tam!.alto,
      size: sizeToFile(sizeModeOf(region)),
      inside: region.dentro === undefined ? undefined : nameOf(region.dentro),
      frame: region.marco,
      region: region.region === undefined ? undefined : nameOf(region.region),
    }) as unknown as RegionRecord,
  );
  return records.length ? records : undefined;
}

/** `layout.diagram` with `region` in the entry of each named member of a region. */
export function withMembershipInLayout(g: Graph, diagram: Record<string, Record<string, unknown>>, nameOf: (id: NodeId) => string | undefined): Record<string, Record<string, unknown>> {
  for (const node of g.nodos) {
    if (node.region && diagram[node.name!]) diagram[node.name!] = { ...diagram[node.name!], region: nameOf(node.region) };
  }
  return diagram;
}

/**
 * Creates the regions of `records` in `g`: `structureId(name)` is the id of a structure read from the file, and
 * `fail(message)` throws the reader's error. Returns the graph and the regions' ids by their names, for the members.
 */
export function regionsFromFile(g: Graph, cat: Catalog, records: RegionRecord[] | undefined, structureId: (name: string) => NodeId | undefined, fail: Fail): { g: Graph; idByName: Map<string, NodeId> } {
  let read = g;
  const idByName = new Map<string, NodeId>();
  for (const record of records ?? []) {
    const inside = record.inside === undefined ? undefined : structureId(record.inside);
    if (record.inside !== undefined && inside === undefined) fail(`the Context Region "${record.name}" is inside "${record.inside}", which is not in the diagram`);
    const created = crearNodo(read, cat, CONTEXT_REGION, record.x, record.y);
    const place = withoutUndefined({ name: record.name, dentro: inside, marco: record.frame });
    const config = { size: sizeFromFile(record.size) };
    read = cambiarNodo(created.g, created.id, (node) => ({ ...node, ...place, tam: { ancho: record.width, alto: record.height }, label: { text: record.label }, config }));
    idByName.set(record.name, created.id);
  }
  for (const record of records ?? []) {
    if (record.region !== undefined) read = joinedTo(read, idByName, idByName.get(record.name)!, record.region, fail);
  }
  return { g: read, idByName };
}

/** The node `id` made a member of the region named `regionName`, which must be in the file. */
export function joinedTo(g: Graph, idByName: Map<string, NodeId>, id: NodeId, regionName: string, fail: Fail): Graph {
  const region = idByName.get(regionName);
  if (region === undefined) fail(`a member of the Context Region "${regionName}", which is not in the diagram`);
  return cambiarNodo(g, id, (node) => ({ ...node, region }));
}

/** Each node whose `layout.diagram` entry names a region, made its member. */
export function membershipFromLayout(g: Graph, diagram: Record<string, LayoutPlace> | undefined, idByName: Map<string, NodeId>, fail: Fail): Graph {
  let read = g;
  for (const node of g.nodos) {
    const regionName = diagram?.[node.name!]?.region;
    if (regionName !== undefined) read = joinedTo(read, idByName, node.id, regionName, fail);
  }
  return read;
}
