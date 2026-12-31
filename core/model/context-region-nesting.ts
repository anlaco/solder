// How what belongs to a Context Region hangs from it in an `.ovi` (DT-164 §1, format version 22), as what is in a loop hangs from the loop: each scope may hold `regions`, each with its label, its nodes, its structures, its wires and
// its own regions. What is on the diagram is written from the corner of the region it is in, so moving a region changes one place of the file.
//
// Everywhere else the diagram is flat (DT-041): the writer and the reader (ovi-format.ts) and the graph know a member by the `region` it names, and places by the corner of the diagram. This module turns one form of the file into the
// other, and is also the migration from version 21, whose files are flat. A pure module over the file as an object.

import { shiftedBends } from "./graph.ts";

/** An object of the file. */
type FileObject = Record<string, unknown>;

interface Named {
  name: string;
}

/** A structure as far as this module reads it: its name, what is on its border and its scopes. */
interface Structure extends Named {
  tunnels?: Named[];
  "shift-registers"?: Named[];
  body?: Scope;
  frames?: { body?: Scope }[];
}

interface Wire {
  from: string | { loose: [number, number] };
  to: string | { loose: [number, number] };
}

interface Scope {
  nodes?: Named[];
  wires?: Wire[];
  structures?: Structure[];
  regions?: Region[];
}

/** A region as it hangs in its scope. */
interface Region extends Scope, Named {
  label?: string;
}

interface Place {
  x?: number;
  y?: number;
  region?: string;
}

/** A region of the flat form: where it is, and the structure, the frame and the region it is in. */
interface FlatRegion extends Named, Place {
  label?: string;
  inside?: string;
  frame?: number;
}

interface FreeLabel extends Place {
  inside?: string;
  frame?: number;
}

interface Layout {
  diagram?: Record<string, Place>;
  wires?: Record<string, { bends?: number[] }>;
  "context-regions"?: FlatRegion[] | Record<string, Place>;
  "free-labels"?: { diagram?: FreeLabel[]; panel?: unknown[] };
}

interface OviObject extends FileObject {
  "front-panel"?: Named[];
  "block-diagram"?: Scope;
  layout?: Layout;
}

/** A corner of the diagram: what the places of a region are counted from. */
interface Corner {
  x: number;
  y: number;
}

const DIAGRAM: Readonly<Corner> = Object.freeze({ x: 0, y: 0 });

/** What a terminal of a structure adds to its name in the layout. */
const TERMINALS = ["N", "i", "condition", "selector", "timeout"];

/** The object a wire's end names: what is before the dot; none for a loose end. */
const objectOf = (end: Wire["from"]): string | undefined => (typeof end === "string" ? end.split(".")[0] : undefined);

const withoutEmpty = <Holder extends object>(holder: Holder): Holder => Object.fromEntries(Object.entries(holder).filter(([, value]) => value !== undefined && !(Array.isArray(value) && value.length === 0))) as Holder;

// ——— From flat to nested ———

/** The file with what belongs to each region hung from it. A file with no region is given back as it is. */
export function nestRegions<File extends object>(flat: File): File {
  const file = flat as OviObject;
  const records = (file.layout?.["context-regions"] ?? []) as FlatRegion[];
  if (!records.length) return flat;
  const byName = new Map(records.map((record) => [record.name, record]));
  /** The regions around the region `name`, the outermost first. */
  const chainOf = (name: string | undefined): string[] => (name === undefined || !byName.has(name) ? [] : [...chainOf(byName.get(name)!.region), name]);

  function nested(scope: Scope, inside: string | undefined, frame: number | undefined): Scope {
    // A member and its region are of one scope; in a file written by hand that says otherwise, the member is of none, and nothing is lost.
    const isHere = (region: string | undefined): region is string => region !== undefined && byName.has(region) && chainOf(region).every((name) => byName.get(name)!.inside === inside && byName.get(name)!.frame === frame);
    const regionOf = (name: string): string | undefined => {
      const region = file.layout?.diagram?.[name]?.region;
      return isHere(region) ? region : undefined;
    };
    const chainOfEnd = (end: Wire["from"]): string[] | null => {
      const object = objectOf(end);
      return object === undefined ? null : chainOf(regionOf(object));
    };
    /** The innermost region that holds the two ends of a wire; a loose end is wherever the other is. */
    const regionOfWire = ({ from, to }: Wire): string | undefined => {
      const [one, other] = [chainOfEnd(from) ?? chainOfEnd(to), chainOfEnd(to) ?? chainOfEnd(from)];
      return one?.findLast((region, depth) => other![depth] === region);
    };
    const structures = (scope.structures ?? []).map((structure) => withNestedBodies(structure));
    const part = (region: string | undefined): Scope => ({
      nodes: (scope.nodes ?? []).filter(({ name }) => regionOf(name) === region),
      wires: (scope.wires ?? []).filter((wire) => regionOfWire(wire) === region),
      structures: structures.filter(({ name }) => regionOf(name) === region),
      regions: records.filter((record) => isHere(record.name) && (byName.has(record.region ?? "") ? record.region : undefined) === region).map((record) => withoutEmpty({ name: record.name, label: record.label ?? "", ...part(record.name) })),
    });
    // The diagram of an OVI says its nodes even when it has none, as it always has.
    const whole = part(undefined);
    return { ...withoutEmpty(whole), ...(scope.nodes && inside === undefined && { nodes: whole.nodes }) };
  }

  const withNestedBodies = (structure: Structure): Structure => ({
    ...structure,
    ...(structure.body && { body: nested(structure.body, structure.name, undefined) }),
    ...(structure.frames && { frames: structure.frames.map((frame, index) => ({ ...frame, ...(frame.body && { body: nested(frame.body, structure.name, index) }) })) }),
  });

  const diagram = nested(file["block-diagram"] ?? {}, undefined, undefined);
  const places = Object.fromEntries(records.map(({ name, label: _label, inside: _inside, frame: _frame, region: _region, ...place }) => [name, place]));
  const located = withPlaces({ ...file, "block-diagram": diagram, layout: { ...file.layout, "context-regions": places } }, "from the region");
  return located as unknown as File;
}

// ——— From nested to flat ———

const UNPLACED_REGION = Object.freeze({ x: 0, y: 0, width: 200, height: 150 });

/** The names of the regions of `scope`, at any depth. */
const regionNames = (scope: Scope | undefined): string[] => [
  ...(scope?.regions ?? []).flatMap((region) => [region.name, ...regionNames(region)]),
  ...(scope?.structures ?? []).flatMap(({ body, frames }) => [body, ...(frames ?? []).map((frame) => frame.body)].flatMap(regionNames)),
];

/** The file with every member of a region in its scope and naming its region, the form the reader takes. */
export function flattenRegions<File extends object>(nested: File): File {
  const file = nested as OviObject;
  const names = regionNames(file["block-diagram"]);
  if (!names.length) return { ...file, ...(file.layout && { layout: { ...file.layout, "context-regions": undefined } }) } as unknown as File;
  // A region written by hand without its place has one all the same.
  const placesOfRegions = { ...Object.fromEntries(names.map((name) => [name, UNPLACED_REGION])), ...(file.layout?.["context-regions"] as Record<string, Place>) };
  const located = withPlaces({ ...file, layout: { ...file.layout, "context-regions": placesOfRegions } }, "from the diagram");
  const layout = located.layout!;
  const diagram = { ...layout.diagram };
  const records: FlatRegion[] = [];

  function flat(scope: Scope, inside: string | undefined, frame: number | undefined): Scope {
    const whole: Required<Omit<Scope, "regions">> = { nodes: [], wires: [], structures: [] };
    const take = (part: Scope, region: string | undefined): void => {
      for (const { name } of [...(part.nodes ?? []), ...(part.structures ?? [])]) if (region !== undefined) diagram[name] = { ...diagram[name], region };
      whole.nodes.push(...(part.nodes ?? []));
      whole.wires.push(...(part.wires ?? []));
      whole.structures.push(...(part.structures ?? []).map(withFlatBodies));
      for (const { name, label, ...content } of part.regions ?? []) {
        records.push(withoutEmpty({ ...(layout["context-regions"] as Record<string, Place>)[name], name, label: label ?? "", inside, frame, region }));
        take(content, name);
      }
    };
    take(scope, undefined);
    return withoutEmpty(whole);
  }

  const withFlatBodies = (structure: Structure): Structure => ({
    ...structure,
    ...(structure.body && { body: flat(structure.body, structure.name, undefined) }),
    ...(structure.frames && { frames: structure.frames.map((frame, index) => ({ ...frame, ...(frame.body && { body: flat(frame.body, structure.name, index) }) })) }),
  });

  const whole = flat(located["block-diagram"] ?? {}, undefined, undefined);
  return { ...located, "block-diagram": whole, layout: { ...layout, diagram, "context-regions": records } } as unknown as File;
}

// ——— Places ———

/**
 * The nested file with its places counted from the corner of the region each thing is in, or from the diagram's. The layout and the panel are given in the order of the diagram, so that a file opened and saved again is the same text.
 */
function withPlaces(file: OviObject, counted: "from the region" | "from the diagram"): OviObject {
  const layout = file.layout ?? {};
  const sign = counted === "from the region" ? -1 : 1;
  const moved = <Holder extends Place>(place: Holder, { x, y }: Corner): Holder => (place.x === undefined || place.y === undefined ? place : { ...place, x: place.x + sign * x, y: place.y + sign * y });
  const movedEnd = (end: Wire["from"], { x, y }: Corner): Wire["from"] => (typeof end === "string" ? end : { ...end, loose: [end.loose[0] + sign * x, end.loose[1] + sign * y] });
  const [diagram, wires, regions]: [Record<string, Place>, NonNullable<Layout["wires"]>, Record<string, Place>] = [{}, {}, {}];
  /** The corner things are counted from in each structure and each region, for the free labels, which only name them. */
  const cornerIn = new Map<string, Corner>();

  const place = (key: string, corner: Corner): void => {
    const from = layout.diagram?.[key];
    if (!from) return;
    const { region: _region, ...own } = moved(from, corner);
    diagram[key] = own;
  };

  function visit(scope: Scope, corner: Corner, frame?: number): Scope {
    for (const { name } of scope.nodes ?? []) place(name, corner);
    const structures = scope.structures?.map((structure) => visitStructure(structure, corner));
    const ownWires = scope.wires?.map((wire) => {
      for (const key of typeof wire.to === "string" ? [wire.to, `${wire.to}@${frame ?? 0}`] : []) {
        const way = layout.wires?.[key];
        if (way && !(key in wires)) wires[key] = way.bends ? { ...way, bends: shiftedBends(way.bends, sign * corner.x, sign * corner.y) } : way;
      }
      return { ...wire, from: movedEnd(wire.from, corner), to: movedEnd(wire.to, corner) };
    });
    const ownRegions = scope.regions?.map((region) => {
      const at = (layout["context-regions"] as Record<string, Place>)[region.name] ?? {};
      regions[region.name] = moved(at, corner);
      // Its own corner on the diagram: as it is written when places are the diagram's, and as it comes out when they become so.
      const own = counted === "from the region" ? at : regions[region.name];
      cornerIn.set(region.name, { x: own.x ?? 0, y: own.y ?? 0 });
      return { ...region, ...visit(region, cornerIn.get(region.name)!, frame) };
    });
    return { ...scope, ...(structures && { structures }), ...(ownWires && { wires: ownWires }), ...(ownRegions && { regions: ownRegions }) };
  }

  function visitStructure(structure: Structure, corner: Corner): Structure {
    cornerIn.set(structure.name, corner);
    const onBorder = [structure.name, ...TERMINALS.map((terminal) => `${structure.name}.${terminal}`), ...(structure.tunnels ?? []).map(({ name }) => name), ...(structure["shift-registers"] ?? []).flatMap(({ name }) => [name, `${name}.right`])];
    for (const key of onBorder) place(key, corner);
    return {
      ...structure,
      ...(structure.body && { body: visit(structure.body, corner) }),
      ...(structure.frames && { frames: structure.frames.map((frame, index) => ({ ...frame, ...(frame.body && { body: visit(frame.body, corner, index) }) })) }),
    };
  }

  const visited = visit(file["block-diagram"] ?? {}, DIAGRAM);
  const labels = layout["free-labels"]?.diagram?.map((label) => moved(label, cornerIn.get(label.region ?? label.inside ?? "") ?? DIAGRAM));
  // What the diagram names is in its order, and what it does not, as it was.
  const order = new Map(Object.keys(diagram).map((name, index) => [name, index]));
  const panel = file["front-panel"]?.toSorted((one, other) => (order.get(one.name) ?? order.size) - (order.get(other.name) ?? order.size));
  return {
    ...file,
    ...(panel && { "front-panel": panel }),
    "block-diagram": visited,
    layout: {
      ...layout,
      diagram: { ...diagram, ...leftOut(layout.diagram, diagram) },
      ...(layout.wires && { wires: { ...wires, ...leftOut(layout.wires, wires) } }),
      "context-regions": regions,
      ...(labels && { "free-labels": { ...layout["free-labels"], diagram: labels } }),
    },
  };
}

/** What of `all` is not in `taken`: a file written by hand may place what it has not. */
const leftOut = <Value>(all: Record<string, Value> | undefined, taken: Record<string, Value>): Record<string, Value> => Object.fromEntries(Object.entries(all ?? {}).filter(([key]) => !(key in taken)));
