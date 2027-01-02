// Reading and writing an OVI in its .ovi file (spec/02-syntax.md,
// schema/qvi.schema.json).
//
// The .ovi separates the program from its presentation: `front-panel` and
// `block-diagram` are what gets compiled; `layout` is where everything sits on
// each canvas, the labels and the wire bends, which the compiler does not read.
// The editor's graph keeps all of it in each node; here it is split on writing
// and joined again on reading.
//
// Criterion: write, read and write again gives the same text, and what is read
// looks the same as what was saved. Graph ids are not saved: on reading they are
// numbered again, in file order. A pure module, like graph.ts.
//
// Structures (DT-041): the graph is flat, with `dentro`; the file nests each
// body inside its structure (spec/02 §5). What sits on the border is not a node
// in the file but a reference: `bucle.túnel` from both sides, `registro.left`
// and `registro.right` inside and `bucle.registro` outside, and `bucle.i`,
// `bucle.condition` and `bucle.N` for the loop's terminals.

import { CONDITION_PORT, isConditionalTunnel } from "./loop-tunnels.ts";
import { EVENT_REGISTRATION_TERMINAL, REGISTRATION_PORT } from "./dynamic-events.ts";
import { withRegistrationTerminal } from "./event-structure-edits.ts";
import { EVENT_STRUCTURE, EVENT_TIMEOUT_TERMINAL, handledEvents } from "./event-structure.ts";
import { ambitoDe, crearEstructura, crearNodo, esSuelto, hasExclusiveFrames, marcoDe, nuevo, setConditionalTerminal } from "./graph.ts";
import { CONDITIONAL_DISABLE, DIAGRAM_DISABLE } from "./disable-structure.ts";
import { isFormulaNode } from "./formula/formula-node.ts";
import { elementOfPort, initialPort, registerElements, valuePort, withRegisterElements } from "./shift-register.ts";
import { DEFAULT_PATTERN } from "./connector-patterns.ts";
import { FREE_LABEL, isFreeLabel } from "./free-label.ts";
import { contentsOfPages, isTab, pagesOf, withPage, withPageContents } from "./tab-control.ts";
import { isContextRegion } from "./context-region.ts";
import { flattenRegions, nestRegions } from "./context-region-nesting.ts";
import { joinedTo, membershipFromLayout, regionsFromFile, regionsToFile, withMembershipInLayout } from "./context-region-file.ts";
import { storedClusterConfig, withDerivedCluster } from "./user-cluster.ts";
import { putOviComments, separateOviComments, withOviComments } from "./ovi-comments.ts";
import { checkScalarValue, valueFromFile, valueToFile } from "./constant-values.ts";
import { esArray, esCluster } from "./types.ts";
import { fileJsonText, parseFileJson } from "./file-json.ts";
import { validateOrThrow } from "./schema-errors.ts";
import validateOvi from "./schema/ovi.ts";
import { listClassOf } from "./list-controls.ts";
import { treeItemsFromFile, treeItemsToFile } from "./tree-items.ts";
import type { Catalog, Port } from "./catalog-shapes.ts";
import type { RegionRecord } from "./context-region-file.ts";
import type { ClusterElement, ConnectorDescription, ConnectorEntry, DiagramNode, Direction, Frame, FrameValue, Graph, HandledEvent, NodeConfig, NodeId, OviHeader, PanelPlace, Point, Size, SymbolCondition, TerminalEnd, TypedefLink, Value, Wire, WireEnd } from "./graph-shapes.ts";
import type { DataType } from "./types.ts";

/** An object of the file, as it reads before the code that knows what it is looks at it. */
type FileObject = Record<string, unknown>;

/** A left and a right shift register's ids. */
interface ShiftRegister {
  izq: NodeId;
  der: NodeId;
}

/** A wire's end in the file: `name.port`, or the point where a loose end was (DT-046). */
type FileWireEnd = string | { loose: Point };

/** A wire in the file. */
interface FileWire {
  from: FileWireEnd;
  to: FileWireEnd;
}

/** A node in the file: its name, its block and its configuration (`default` for the graph's `value`). */
interface FileNode {
  name: string;
  type: string;
  config?: FileObject;
}

/** A tunnel of a structure in the file. */
interface FileTunnel {
  name: string;
  dir: Direction;
  indexed?: boolean;
  concatenating?: boolean;
  conditional?: boolean;
  "use-default"?: boolean;
}

/** A frame of a Case or a sequence in the file. */
interface FileFrame {
  /** The enabled frame of a Diagram Disable Structure. */
  enabled?: true;
  /** What a frame of a Conditional Disable Structure asks for. */
  conditions?: SymbolCondition[];
  match?: FrameValue[];
  default?: boolean;
  events?: HandledEvent[];
  body?: FileScope;
}

/** A structure in the file, its body or its frames nested inside it (spec/02 §5). */
interface FileStructure {
  name: string;
  kind: string;
  conditional?: boolean;
  "dynamic-events"?: boolean;
  "condition-mode"?: string;
  "case-insensitive"?: boolean;
  tunnels?: FileTunnel[];
  "shift-registers"?: { name: string; elements?: number }[];
  body?: FileScope;
  frames?: FileFrame[];
}

/** A scope of the file: the OVI's diagram, a structure's body or a frame's. */
interface FileScope {
  nodes?: FileNode[];
  wires?: FileWire[];
  structures?: FileStructure[];
}

/** The page of a Tab Control an object of the panel is on (DT-188): the Tab Control's name and which page, from 0. */
interface FilePage {
  tab: string;
  index: number;
}

/** Where an object sits on a canvas, in `layout`. */
interface FilePlace {
  x?: number;
  y?: number;
  w?: number;
  h?: number;
  label?: { text: string; visible?: boolean };
  "label-offset"?: Point;
  "show-terminals"?: boolean;
  "view-as-icon"?: boolean;
  rows?: number;
  "active-frame"?: number;
  "auto-grow"?: false;
  widens?: "left";
  page?: FilePage;
  "frame-widths"?: number[];
  region?: string;
}

/** A free label in the file. */
interface FileFreeLabel {
  x: number;
  y: number;
  text: string;
  inside?: string;
  frame?: number;
  width?: number;
  height?: number;
  region?: string;
  page?: FilePage;
}

/** The file's `layout`: where everything sits, the wires' bends, the regions, the free labels and the windows. */
interface FileLayout {
  diagram?: Record<string, FilePlace>;
  panel?: Record<string, FilePlace>;
  wires?: Record<string, { bends?: number[] }>;
  "context-regions"?: RegionRecord[];
  "free-labels"?: { diagram?: FileFreeLabel[]; panel?: FileFreeLabel[] };
  windows?: unknown;
}

/** A control's or an indicator's item of `front-panel`. */
interface FilePanelItem {
  name: string;
  role?: "control" | "indicator";
  type?: DataType;
  default?: unknown;
  elements?: FileElement[];
  style?: string;
  "ring-items"?: unknown[];
  "allow-undefined"?: boolean;
  "visible-elements"?: unknown;
  /** What a list, a table or a Tree shows besides its value (DT-186). */
  list?: FileObject;
  index?: unknown;
  "mechanical-action"?: string;
  display?: string;
  "show-type"?: boolean;
  "show-data"?: boolean;
  graph?: FileObject;
  typedef?: TypedefLink;
}

/** A user cluster's element in the file (DT-095). */
export interface FileElement {
  kind: string;
  label?: string;
  x?: number;
  y?: number;
  [key: string]: unknown;
}

/** An `.ovi` file as JSON, of the current version once migrated (qvi.schema.json). */
export interface OviFile {
  solder: number;
  kind?: string;
  meta?: Record<string, unknown>;
  capabilities?: Record<string, unknown>;
  connector?: ConnectorDescription;
  execution?: Record<string, unknown>;
  "front-panel"?: FilePanelItem[];
  "block-diagram"?: FileScope;
  layout?: FileLayout;
  [key: string]: unknown;
}

/** A free label in the file: where it is, its text, its structure and frame, and its size once it was resized. */
const freeLabelToFile = (n: DiagramNode, place: { x?: number; y?: number }, inside?: string, frame?: number, region?: string): FileObject => limpio({ x: place.x, y: place.y, text: n.label?.text ?? "", inside, frame, width: n.tam?.ancho, height: n.tam?.alto, region });
const freeLabelSize = (label: FileFreeLabel): Size | undefined => (label.width === undefined ? undefined : (limpio({ ancho: label.width, alto: label.height }) as unknown as Size));

export const VERSION = 24;

/** Solder's own numbering of 4-2-2-4's cells in version 1: 0–3 the left column down, 4–7 the middle, 8–11 the right column down. */
const VERSION_1_PATTERN = "4-2-2-4";
const LAST_CELL_OF_4_2_2_4 = 11;

/**
 * Version 1 → 2 (DT-075): the connector names LabVIEW's pattern number and numbers its cells by LabVIEW's connector
 * index. Version 1 had only 4-2-2-4 (4815), whose LabVIEW index runs from the bottom right up each column, right to
 * left (measured): the cell Solder numbered n is LabVIEW's 11 − n.
 */
function connectorWithLabVIEWIndices(vi: OviFile): OviFile {
  if (!vi.connector) return { ...vi, solder: 2 };
  const { pattern = VERSION_1_PATTERN, inputs = [], outputs = [] } = vi.connector;
  if (pattern !== VERSION_1_PATTERN) throw new ErrorOvi(`format version 1 knows no connector pattern "${pattern}"`);
  const renumbered = (entry: ConnectorEntry): ConnectorEntry => (typeof entry === "string" || entry.cell === undefined ? entry : { ...entry, cell: LAST_CELL_OF_4_2_2_4 - entry.cell });
  return { ...vi, solder: 2, connector: { pattern: DEFAULT_PATTERN, inputs: inputs.map(renumbered), outputs: outputs.map(renumbered) } };
}

/**
 * Version 2 → 3 (DT-078): `layout.windows` may hold where each window of the OVI was and how far it was scrolled.
 * It is optional, so a version 2 file only changes its number.
 */
const withWindowsVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 3 });

/** Version 3 → 4 (DT-085): `layout.free-labels` may hold the free labels of the panel and the diagram. Optional too. */
const withFreeLabelsVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 4 });

/** A ring constant of version 4 or older: its items were texts whose values were their positions. */
const RING_CONSTANT = "ring-const";

/** Every node object of the file, at any depth (structures hold their frames' nodes inside them). */
function withEachNode(value: unknown, change: (node: FileObject) => FileObject): unknown {
  if (Array.isArray(value)) return value.map((element) => withEachNode(element, change));
  if (!value || typeof value !== "object") return value;
  const walked: FileObject = Object.fromEntries(Object.entries(value).map(([key, element]) => [key, withEachNode(element, change)]));
  return typeof walked.type === "string" && walked.name !== undefined ? change(walked) : walked;
}

/**
 * Version 4 → 5 (DT-091): a ring's items are pairs `{ text, value }`, since a ring's values are free. A ring constant of
 * version 4 had texts, sequential by position, and was a U16 (the only representation it had), so its value stays.
 */
function withRingPairsVersion(vi: OviFile): OviFile {
  const toPairs = (node: FileObject): FileObject => {
    const config = node.config as { items?: unknown } | undefined;
    if (node.type !== RING_CONSTANT || !Array.isArray(config?.items)) return node;
    const items = config.items.map((item, index) => (typeof item === "string" ? { text: item, value: index } : item));
    return { ...node, config: { ...config, items } };
  };
  return { ...(withEachNode(vi, toPairs) as OviFile), solder: 5 };
}

/** Version 5 → 6 (DT-095): a cluster panel object or a cluster constant may hold `elements`. Optional: nothing to change. */
const withUserClustersVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 6 });

/** Version 6 → 7 (DT-096): a panel object or a constant may follow a type definition, `typedef`. Optional: nothing to change. */
const withTypeDefinitionsVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 7 });

/** Version 7 → 8 (DT-100 §6): any object may hold a `comment`. Optional: nothing to change. */
const withCommentsVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 8 });

/**
 * Version 8 → 9 (DT-104 stage b): a type definition link may say `"auto-update": false`, Auto-Update from Type Def.
 * unticked; without it the box is ticked, as LabVIEW's default. Optional: nothing to change.
 */
const withAutoUpdateVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 9 });

/**
 * Version 9 → 10 (DT-107): an `.octl` holds a list of `objects` instead of its one `object`
 * (core/model/type-definition.ts reads both); an `.ovi` has nothing to change.
 */
const withControlObjectsVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 10 });

/** Version 10 → 11 (DT-110): a string object may say `"display": "codes"`, '\\' Codes Display. Optional: nothing to change. */
const withDisplayStylesVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 11 });

/** Version 11 → 12 (DT-116): an `.ovi` may say `"kind": "global"`, a global. Optional: nothing to change. */
const withGlobalsVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 12 });

/**
 * Version 12 → 13 (DT-118, DT-119): a For Loop may say `"conditional": true`, its conditional terminal, and a loop's
 * output tunnel `"concatenating": true` or `"conditional": true`. Optional: nothing to change.
 */
const withConditionalForLoopsVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 13 });

/** Version 13 → 14 (DT-131): `layout.context-regions` and a member's `region` may name Context Regions. Optional too. */
const withContextRegionsVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 14 });

/** Version 14 → 15 (DT-146): the Event Structure is new, so a version 14 file has none and changes nothing. */
const withEventStructuresVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 15 });

const isDisableKind = (kind: string): boolean => kind === DIAGRAM_DISABLE || kind === CONDITIONAL_DISABLE;
/** The structures that run one of their frames, whose output tunnels have a wire from each. */
const isExclusiveKind = (kind: string): boolean => kind === "case-structure" || kind === EVENT_STRUCTURE || isDisableKind(kind);

/** The name of a structure's output tunnel as its frames wire it, `structure.tunnel`, for each wire into it from frame `frame`. */
function eachFrameTunnelWire(scope: FileScope, visit: (tunnel: string, frame: number) => void): void {
  for (const structure of scope.structures ?? []) {
    const tunnels = new Set((structure.tunnels ?? []).filter((tunnel) => tunnel.dir === "out").map((tunnel) => `${structure.name}.${tunnel.name}`));
    const isExclusive = isExclusiveKind(structure.kind);
    (structure.frames ?? []).forEach(({ body = {} }, frame) => {
      if (isExclusive) for (const { to } of body.wires ?? []) if (typeof to === "string" && tunnels.has(to)) visit(to, frame);
      eachFrameTunnelWire(body, visit);
    });
    if (structure.body) eachFrameTunnelWire(structure.body, visit);
  }
}

/**
 * Version 15 → 16 (DT-149, issue #18): the bends of a wire into a Case's output tunnel are kept by the tunnel and the
 * frame (`case_1.out@0`), since each frame has its own wire into it. Before, all of them had the one set that was kept,
 * and so they do now, each under its own key. A left shift register's `elements` and the Disable structures (DT-150) are new, and optional.
 */
function withBendsByFrame(vi: OviFile): OviFile {
  const wires = vi.layout?.wires;
  if (!wires || !vi["block-diagram"]) return { ...vi, solder: 16 };
  const byFrame = { ...wires };
  eachFrameTunnelWire(vi["block-diagram"], (tunnel, frame) => {
    if (!wires[tunnel]) return;
    byFrame[wireKeyOfFrame(tunnel, frame)] = wires[tunnel];
    delete byFrame[tunnel];
  });
  return { ...vi, solder: 16, layout: { ...vi.layout, wires: byFrame } };
}

/** Version 16 → 17 (DT-152): the Formula Node is new, so a version 16 file has none and changes nothing. */
const withFormulaNodesVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 17 });

/** Version 17 → 18 (DT-154): the rest of the Array palette, with `outputs` and `cluster-size` in a node's configuration, is new: a version 17 file has none. */
const withArrayPaletteVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 18 });

/** Version 18 → 19 (DT-156, DT-157): the rest of the String palette, with `submatches` in a node's configuration, is new: a version 18 file has none. */
const withStringPaletteVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 19 });

/** Version 19 → 20 (DT-097, DT-158): the time stamp, its control, its constant and its functions, are new: a version 19 file has none. */
const withTimeStampsVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 20 });

/** Version 20 → 21 (DT-159): the Error Ring, with `warning` and `call-chain` in its configuration, and `automatic-errors` in OVI Properties are new: a version 20 file has neither. */
const withErrorRingVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 21 });

/** Version 21 → 22 (DT-164 §1): what belongs to a Context Region hangs from it, with its places counted from its corner. A structure's `auto-grow` (DT-166) and a constant's `widens` are new, and optional. */
const withNestedRegionsVersion = (vi: OviFile): OviFile => ({ ...nestRegions(vi), solder: 22 });

/** Version 22 → 23 (DT-179): the types of a map and of a set, with their functions, constants and controls, are new: a version 22 file has none. */
const withCollectionsVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 23 });

/** Version 23 → 24 (DT-185): user events, registrations and the cases that handle them are new: a version 23 file has none. */
const withDynamicEventsVersion = (vi: OviFile): OviFile => ({ ...vi, solder: 24 });

/** The key in `layout.wires` of the wire that enters an output tunnel from one of the frames of a Case. */
const wireKeyOfFrame = (tunnel: string, frame: number): string => `${tunnel}@${frame}`;

/** The key of any wire: its destination `to`, and also the frame it comes from when `target` is a Case's output tunnel. */
const layoutKeyOfWire = (to: string, target: DiagramNode | undefined, frame: number | undefined): string => (target?.tipo === "case-tunnel-out" ? wireKeyOfFrame(to, frame ?? 0) : to);

/** What names a stacked element after the first in a reference, by the turns ago its value is from: `register.left.2`. */
const elementSuffix = (element: number): string => (element === 0 ? "" : `.${element + 1}`);

/**
 * The format is frozen from 0.4.0-beta on (DT-055, spec/02 §4.1): a change to it raises VERSION and adds here the
 * function that turns a file of the version before into one of the new version, so every file a released Solder
 * saved still opens. `MIGRATIONS[n - 1]` migrates version n to n + 1.
 */
export const MIGRATIONS: ((vi: OviFile) => OviFile)[] = [connectorWithLabVIEWIndices, withWindowsVersion, withFreeLabelsVersion, withRingPairsVersion, withUserClustersVersion, withTypeDefinitionsVersion, withCommentsVersion, withAutoUpdateVersion, withControlObjectsVersion, withDisplayStylesVersion, withGlobalsVersion, withConditionalForLoopsVersion, withContextRegionsVersion, withEventStructuresVersion, withBendsByFrame, withFormulaNodesVersion, withArrayPaletteVersion, withStringPaletteVersion, withTimeStampsVersion, withErrorRingVersion, withNestedRegionsVersion, withCollectionsVersion, withDynamicEventsVersion];

/** A file of an older version brought up to `version`, one migration after another. */
export function migrar(vi: OviFile, migrations = MIGRATIONS, version = VERSION): OviFile {
  let migrated = vi;
  while (migrated.solder < version) migrated = { ...migrations[migrated.solder - 1](migrated) };
  return migrated;
}

/** El `default` del fichero es el `value` del grafo; el resto de la configuración se llama igual. */
const aFichero = (config: NodeConfig | undefined): FileObject | undefined => {
  if (!config) return undefined;
  const r: FileObject = {};
  for (const [k, v] of Object.entries(config)) {
    if (v === undefined) continue;
    r[k === "value" ? "default" : k] = k === "value" ? valueToFile(v as Value, config.type) : v;
  }
  return Object.keys(r).length ? r : undefined;
};
const aGrafo = (config: FileObject | undefined): NodeConfig | undefined => {
  if (!config) return undefined;
  const r: NodeConfig = {};
  for (const [k, v] of Object.entries(config)) r[k === "default" ? "value" : k] = v;
  return r;
};

/** A user cluster's element in the file (DT-095): its block as `kind`, its label, its configuration and its place. */
export const elementToFile = (element: ClusterElement): FileObject => limpio({ kind: element.tipo, label: element.label?.text, ...configToFile(element.config), x: element.x, y: element.y });

/** An element of the file, as the graph holds it. */
export function elementFromFile(item: FileElement, cat: Catalog): ClusterElement {
  const { kind, label, x, y, ...config } = item;
  if (!cat.tiene(kind)) throw new ErrorOvi(`the block "${kind}" of a cluster element is not in the catalog`);
  const read = aGrafo(config)!;
  typeFromFile(read.type, label ?? kind);
  if (read.value !== undefined) read.value = storedValue(label ?? kind, read.type ?? cat.bloque(kind).config?.default?.type, read.value);
  // An element that is itself a user's cluster holds its own elements (DT-095), its type and value derived from them.
  if (Array.isArray(read.elements)) read.elements = (read.elements as unknown as FileElement[]).map((inner) => elementFromFile(inner, cat));
  const element = limpio({ tipo: kind, label: label !== undefined ? { text: label } : undefined, config: Object.keys(read).length ? read : undefined, x: x ?? 0, y: y ?? 0 }) as unknown as ClusterElement;
  return withDerivedCluster(cat, element);
}

/** A node's configuration in the file: a user cluster's elements written as elements, its derived type and value left out. */
const configToFile = (config: NodeConfig | undefined): FileObject | undefined => {
  const stored = storedClusterConfig(config);
  // The elements go into the file as the file writes them, no longer as the graph holds them.
  return aFichero(stored?.elements ? ({ ...stored, elements: stored.elements.map(elementToFile) } as unknown as NodeConfig) : stored);
};

/**
 * The settings of a Waveform Chart, Waveform Graph or XY Graph that are saved with its panel item, as `graph`
 * (presentation: autoscale, Loose Fit, the range kept when an axis does not autoscale, the history length of a
 * chart and the items hidden by Visible Items). The history of a chart is not saved: it belongs to the window.
 */
const GRAPH_SETTINGS: Record<string, string> = { autoscaleX: "autoscale-x", autoscaleY: "autoscale-y", looseFitX: "loose-fit-x", looseFitY: "loose-fit-y", scaleX: "scale-x", scaleY: "scale-y", historyLength: "history-length", hidden: "hidden" };
/** `config.list` as the file holds it: a Tree's items (DT-187) by the names of their fields, the rest as it is. */
const listToFile = (blockType: string, list: FileObject | undefined): FileObject | undefined =>
  listClassOf(blockType) === "TreeControl" && list?.items ? { ...list, items: treeItemsToFile(list.items as Value) } : list;
const listFromFile = (blockType: string, list: FileObject | undefined): FileObject | undefined =>
  listClassOf(blockType) === "TreeControl" && list?.items ? { ...list, items: treeItemsFromFile(list.items as Parameters<typeof treeItemsFromFile>[0]) } : list;

const graphToFile = (config: NodeConfig | undefined): FileObject | undefined => {
  const settings: FileObject = {};
  for (const [key, fileKey] of Object.entries(GRAPH_SETTINGS)) if (config?.[key] !== undefined && !(key === "hidden" && !(config[key] as unknown[]).length)) settings[fileKey] = config[key];
  return Object.keys(settings).length ? settings : undefined;
};
const graphFromFile = (graph: FileObject | undefined): NodeConfig => Object.fromEntries(Object.entries(GRAPH_SETTINGS).filter(([, fileKey]) => graph?.[fileKey] !== undefined).map(([key, fileKey]) => [key, graph![fileKey]]));

/** A value of the file for an object named `name` of `type`, checked (issue #22) and read back (DT-108). */
function storedValue(name: string, type: DataType | undefined, value: unknown): Value {
  checkScalarValue({ name, type, value, ErrorType: ErrorOvi });
  // What a file holds is JSON, with BigInts for its wide integers: a Value.
  return valueFromFile(value, type) as Value;
}

/**
 * A type of the file, checked: an array's element is never an array, not even inside a cluster's field
 * (spec/03 §3.3 — LabVIEW has no arrays of arrays, and wherever one would appear a multidimensional array
 * appears instead). Before, such a type reached the compiler, which treats it as an array of references
 * and gives wrong results (issue #12), so it is refused here, naming the object, as issue #5's messages do.
 */
function typeFromFile(type: DataType | undefined, name: string): DataType | undefined {
  if (esArray(type)) {
    if (esArray(type.array)) throw new ErrorOvi(`the type of "${name}" is an array of arrays: an array's element is never an array (spec/03 §3.3)`);
    typeFromFile(type.array, name);
  } else if (esCluster(type)) {
    for (const field of type.cluster) typeFromFile(field.type, name);
  }
  return type;
}

/** Quita las claves sin valor, para que el fichero no lleve `undefined` ni objetos vacíos. */
function limpio(o: FileObject): FileObject {
  const r: FileObject = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) r[k] = v;
  return r;
}

/** The names of a structure's own terminals, by their block, as the file refers to them: `structure.selector`. */
const TERMINAL_MEMBERS: Record<string, string> = { "loop-iteration": "i", "loop-condition": "condition", "loop-count": "N", "case-selector": "selector", [EVENT_TIMEOUT_TERMINAL]: "timeout", [EVENT_REGISTRATION_TERMINAL]: REGISTRATION_PORT };

/** An event of a case in the file (DT-146): what is not set is left out. */
const eventToFile = ({ event, source, lock, limit }: HandledEvent): FileObject => limpio({ source, event, lock: lock || undefined, limit });

/** `g` with each of `pages`' objects on the page its file says. A page that is not there is an error of the file. */
function onTheirPages(g: Graph, pages: ReadonlyMap<NodeId, FilePage>, byName: ReadonlyMap<string, DiagramNode>): Graph {
  if (!pages.size) return g;
  const placed = (node: DiagramNode): DiagramNode => {
    const page = pages.get(node.id);
    if (!page) return node;
    const tab = byName.get(page.tab);
    if (!tab || !isTab(tab)) throw new ErrorOvi(`an object of the panel is on a page of "${page.tab}", which is not a Tab Control of the OVI`);
    if (page.index >= pagesOf(tab).length) throw new ErrorOvi(`an object of the panel is on page ${page.index} of "${page.tab}", which has ${pagesOf(tab).length}`);
    return withPage(node, { tab: tab.id, index: page.index });
  };
  const all = { ...g, nodos: g.nodos.map(placed) };
  if (all.nodos.some((node) => isTab(node) && withPageContents(all, contentsOfPages(all, node.id)).has(node.id))) throw new ErrorOvi("a Tab Control is on a page of its own");
  return all;
}

/**
 * The OVI as an object conforming to qvi.schema.json. `cat` is the block
 * catalog (graph.ts): it tells whether a panel item is a control or an
 * indicator.
 */
export function escribir(g: Graph, cat: Catalog): FileObject {
  const porId = new Map(g.nodos.map((n) => [n.id, n]));
  const panel: FileObject[] = [];
  const diagram: Record<string, FileObject> = {};
  const placPanel: Record<string, FileObject> = {};
  const BORDE = new Set(["tunnel-in", "tunnel-out", "case-tunnel-out", "shift-register-left", "shift-register-right", "loop-iteration", "loop-condition", "loop-count", "case-selector", EVENT_TIMEOUT_TERMINAL, EVENT_REGISTRATION_TERMINAL]);
  // Un ámbito por estructura (por marco, en un Case) y otro para el diagrama del OVI (clave "").
  const ambitos = new Map<string, FileScope>([["", { nodes: [], wires: [], structures: [] }]]);
  const ambito = (id: NodeId | undefined, marco?: number): FileScope => {
    const clave = id === undefined ? "" : marco === undefined ? id : `${id}#${marco}`;
    if (!ambitos.has(clave)) ambitos.set(clave, { nodes: [], wires: [], structures: [] });
    return ambitos.get(clave)!;
  };
  const TERMINAL: Record<string, string> = TERMINAL_MEMBERS;
  const freeLabels: { diagram: FileObject[]; panel: FileObject[] } = { diagram: [], panel: [] };
  const pageToFile = ({ panel: place }: DiagramNode): FileObject | undefined => place?.page && { tab: porId.get(place.page.tab)?.name, index: place.page.index };
  for (const n of g.nodos) {
    if (isFreeLabel(n)) {
      if (n.panel) freeLabels.panel.push(limpio({ ...freeLabelToFile(n, n.panel), page: pageToFile(n) }));
      else freeLabels.diagram.push(freeLabelToFile(n, n, porId.get(n.dentro!)?.name, n.marco, porId.get(n.region!)?.name));
      continue;
    }
    if (isContextRegion(n)) continue;
    const b = cat.bloque(n.tipo);
    const etiqueta = n.label ? limpio({ text: n.label.text, visible: n.label.hidden ? false : undefined }) : undefined;
    if (BORDE.has(n.tipo)) {
      // A border node is always on a structure; a right shift register always has its left half.
      const s = porId.get(n.dentro!)!;
      // Los terminales se guardan con el nombre de su bucle; un shift register, con el de su lado izquierdo.
      const clave = TERMINAL[n.tipo] ? `${s.name}.${TERMINAL[n.tipo]}` : n.tipo === "shift-register-right" ? `${porId.get(n.config!.par!)!.name}.right` : n.name!;
      diagram[clave] = limpio({ x: n.x, y: n.y });
      continue;
    }
    if (b.estructura) {
      const hijos = g.nodos.filter((k) => k.dentro === n.id);
      const tunnels = hijos
        .filter((k) => ["tunnel-in", "tunnel-out", "case-tunnel-out"].includes(k.tipo))
        .map((k) => limpio({ name: k.name, dir: k.tipo === "tunnel-in" ? "in" : "out", indexed: k.config?.indexado || undefined, concatenating: k.config?.concatenating || undefined, conditional: k.config?.conditional || undefined, "use-default": k.config?.["use-default"] || undefined }));
      const registros = hijos.filter((k) => k.tipo === "shift-register-left").map((k) => limpio({ name: k.name, elements: registerElements(k) > 1 ? registerElements(k) : undefined }));
      const modo = hijos.find((k) => k.tipo === "loop-condition")?.config?.mode;
      // A For Loop's conditional terminal is optional, so the file says when it has one (DT-118).
      const conditional = n.tipo === "for-loop" && hijos.some((k) => k.tipo === "loop-condition");
      const caso = hasExclusiveFrames(n);
      const secuencia = n.tipo === "flat-sequence" || n.tipo === "stacked-sequence";
      ambito(n.dentro, n.marco).structures!.push(
        limpio({
          name: n.name,
          kind: n.tipo,
          conditional: conditional || undefined,
          "dynamic-events": hijos.some((k) => k.tipo === EVENT_REGISTRATION_TERMINAL) || undefined,
          "condition-mode": modo && modo !== "stop-if-true" ? modo : undefined,
          "case-insensitive": (caso && n.config?.caseInsensitive) || undefined,
          tunnels: tunnels.length ? tunnels : undefined,
          "shift-registers": registros.length ? registros : undefined,
          body: caso || secuencia ? undefined : ambito(n.id),
          frames: caso || secuencia ? (n.config!.marcos as Frame[]).map((m, k) => limpio({ match: m.valores?.length ? m.valores : undefined, enabled: m.enabled || undefined, conditions: m.conditions?.length ? m.conditions : undefined, default: m.default || undefined, events: n.tipo === EVENT_STRUCTURE ? handledEvents(m).map(eventToFile) : undefined, body: ambito(n.id, k) })) : undefined,
        }) as unknown as FileStructure,
      );
      const activo = (caso || n.tipo === "stacked-sequence") && n.config?.activo ? n.config.activo : undefined;
      const marcos = n.config?.marcos as Frame[];
      const anchos = n.tipo === "flat-sequence" && marcos.every((m) => m.ancho !== undefined) ? marcos.map((m) => m.ancho) : undefined;
      diagram[n.name!] = limpio({ x: n.x, y: n.y, w: n.tam!.ancho, h: n.tam!.alto, label: etiqueta, "label-offset": n.etiqueta, "active-frame": activo, "frame-widths": anchos, "auto-grow": n.config?.autoGrow === false ? false : undefined });
      continue;
    }
    const esPanel = !!b.panel;
    const config = esPanel ? undefined : configToFile(n.config);
    ambito(n.dentro, n.marco).nodes!.push(limpio({ name: n.name, type: n.tipo, config }) as unknown as FileNode);
    diagram[n.name!] = limpio({
      x: n.x,
      y: n.y,
      // A Cluster Constant that was resized keeps its size (DT-095 stage c), as a structure does.
      w: n.tam?.ancho,
      h: n.tam?.alto,
      label: etiqueta,
      "label-offset": n.etiqueta,
      "show-terminals": n.vista?.terminales || undefined,
      // A terminal is an icon by default, so its file says `false` when it is not; an Express OVI is a box by default, so its file
      // says `true` when it is an icon (DT-069).
      "view-as-icon": n.vista?.compacto ? Boolean(b.express) : undefined,
      rows: n.vista?.rows || undefined,
      widens: n.vista?.widensLeft ? "left" : undefined,
    });
    if (esPanel) {
      const salida = cat.puertos(n).out.length > 0;
      const tipoBase = b.config?.default?.type ?? "number";
      const elements = n.config?.elements?.map(elementToFile);
      panel.push(limpio({ name: n.name, role: salida ? "control" : "indicator", type: elements ? undefined : n.config?.type ?? tipoBase, default: elements ? undefined : valueToFile(n.config?.value, n.config?.type ?? tipoBase), elements, style: n.config?.style, "ring-items": n.config?.items, "allow-undefined": n.config?.["allow-undefined"], "visible-elements": n.config?.visibles, list: listToFile(n.tipo, n.config?.list as FileObject | undefined), index: n.config?.indice || undefined, "mechanical-action": n.config?.mechanical, display: n.config?.display, "show-type": n.config?.["show-type"], "show-data": n.config?.["show-data"], graph: graphToFile(n.config), typedef: n.config?.typedef }));
      if (n.panel) placPanel[n.name!] = limpio({ x: n.panel.x, y: n.panel.y, w: n.panel.w, h: n.panel.h, label: etiqueta, "label-offset": n.panel.etiqueta, page: pageToFile(n) });
    }
  }
  withMembershipInLayout(g, diagram, (id) => porId.get(id)!.name);
  /** La referencia de un puerto en el fichero (spec/02 §5.1). */
  const referencia = (id: NodeId, puerto: string): string => {
    const n = porId.get(id)!;
    // `s` is read only for the border nodes, which are always on a structure.
    const s = porId.get(n.dentro!)!;
    if (TERMINAL[n.tipo]) return `${s.name}.${TERMINAL[n.tipo]}`;
    // A conditional output tunnel's condition is a third part of its name (DT-119).
    if (puerto === CONDITION_PORT && n.tipo === "tunnel-out") return `${s.name}.${n.name}.${CONDITION_PORT}`;
    if (n.tipo === "tunnel-in" || n.tipo === "tunnel-out" || n.tipo === "case-tunnel-out") return `${s.name}.${n.name}`;
    if (n.tipo === "shift-register-left") {
      const isInitial = puerto === initialPort(elementOfPort(puerto));
      return `${isInitial ? `${s.name}.${n.name}` : `${n.name}.left`}${elementSuffix(elementOfPort(puerto))}`;
    }
    if (n.tipo === "shift-register-right") {
      const izq = porId.get(n.config!.par!)!.name;
      return puerto === "result" ? `${s.name}.${izq}` : `${izq}.right`;
    }
    return `${n.name}.${puerto}`;
  };
  const recorridos: Record<string, FileObject> = {};
  for (const c of g.cables) {
    // A loose end (DT-046) is saved as the point where the terminal was.
    const from = esSuelto(c.de) ? { loose: c.de.suelto } : referencia(c.de.nodo, c.de.puerto);
    const to = esSuelto(c.a) ? { loose: c.a.suelto } : referencia(c.a.nodo, c.a.puerto);
    const [anchor, dir]: [WireEnd, Direction] = esSuelto(c.de) ? [c.a, "in"] : [c.de, "out"];
    const marco = marcoDe(g, cat, anchor.nodo, anchor.puerto, dir) ?? (esSuelto(c.a) || esSuelto(c.de) ? undefined : marcoDe(g, cat, c.a.nodo, c.a.puerto, "in"));
    ambito(ambitoDe(g, cat, anchor.nodo, anchor.puerto, dir), marco).wires!.push({ from, to });
    if (typeof to === "string" && c.codos) recorridos[layoutKeyOfWire(to, porId.get(c.a.nodo!), marco)] = { bends: c.codos };
  }
  // Un ámbito sin nada no lleva listas vacías.
  for (const a of ambitos.values()) {
    for (const k of ["nodes", "wires", "structures"] as const) if (!a[k]!.length) delete a[k];
  }
  // El sitio de cada cosa, en el orden en que sale en el fichero: así lo abierto
  // y vuelto a guardar da el mismo texto aunque el grafo se haya creado en otro orden.
  const ordenado: Record<string, FileObject> = {};
  const poner = (clave: string): void => {
    if (clave in diagram) ordenado[clave] = diagram[clave];
  };
  const recorrer = (a: FileScope): void => {
    for (const n of a.nodes ?? []) poner(n.name);
    for (const e of a.structures ?? []) {
      poner(e.name);
      for (const t of ["N", "i", "condition", "selector", REGISTRATION_PORT]) poner(`${e.name}.${t}`);
      for (const t of e.tunnels ?? []) poner(t.name);
      for (const r of e["shift-registers"] ?? []) {
        poner(r.name);
        poner(`${r.name}.right`);
      }
      recorrer(e.body ?? {});
      for (const f of e.frames ?? []) recorrer(f.body ?? {});
    }
  };
  recorrer(ambitos.get("")!);
  const layout = limpio({
    diagram: ordenado,
    panel: Object.keys(placPanel).length ? placPanel : undefined,
    wires: Object.keys(recorridos).length ? recorridos : undefined,
    "context-regions": regionsToFile(g, (id) => porId.get(id)!.name),
    "free-labels": freeLabels.diagram.length || freeLabels.panel.length ? limpio({ diagram: freeLabels.diagram.length ? freeLabels.diagram : undefined, panel: freeLabels.panel.length ? freeLabels.panel : undefined }) : undefined,
    windows: g.windows,
  });
  const raiz = ambitos.get("")!;
  const file = limpio({
    solder: VERSION,
    ...(g.vi ?? {}),
    "front-panel": panel.length ? panel : undefined,
    "block-diagram": limpio({ nodes: raiz.nodes ?? [], wires: raiz.wires, structures: raiz.structures }),
    layout,
  });
  return putOviComments(nestRegions(file), g);
}

/** The file's text: JSON with two-space indent, always the same for the same OVI, every number exact (DT-122). */
export const aTexto = (g: Graph, cat: Catalog): string => fileJsonText(escribir(g, cat));

/** Un fichero que no se puede leer, con el motivo. */
export class ErrorOvi extends Error {}

/**
 * Lee un OVI. `datos` es el objeto del fichero (o su texto). Las estructuras se
 * reconstruyen planas, con `dentro` (DT-041).
 */
/** Does node `n` have port `port` facing `direction` in the catalog? */
function hasPort(cat: Catalog, n: DiagramNode, port: string, direction: Direction): boolean {
  try {
    cat.puerto(n, port, direction);
    return true;
  } catch {
    return false;
  }
}

/**
 * The connector's own rules, which JSON Schema cannot say (DT-132 §5, issue #14, spec/02 §4.5): every terminal
 * names a front-panel element, no element is named twice, one terminal per cell of the pattern, and no output is
 * Required (an output is Recommended or Optional, measured in LabVIEW 2026 Q3, DT-045).
 */
function checkConnector(vi: OviFile): void {
  const connector = vi.connector;
  if (!connector) return;
  const panel = new Set((vi["front-panel"] ?? []).map((item) => item.name));
  const named = new Set<string>();
  const cells = new Map<number, string>();
  for (const side of ["inputs", "outputs"] as const) {
    for (const terminal of connector[side] ?? []) {
      const name = typeof terminal === "string" ? terminal : terminal.name;
      if (!panel.has(name)) throw new ErrorOvi(`the connector terminal "${name}" names no front-panel item of the OVI (spec/02 §4.5)`);
      if (named.has(name)) throw new ErrorOvi(`the connector names the front-panel item "${name}" twice (spec/02 §4.5)`);
      named.add(name);
      if (typeof terminal === "object" && terminal.cell !== undefined) {
        const other = cells.get(terminal.cell);
        if (other !== undefined) throw new ErrorOvi(`the connector terminals "${other}" and "${name}" share the cell ${terminal.cell} of the pattern (spec/02 §4.5)`);
        cells.set(terminal.cell, name);
      }
      if (side === "outputs" && typeof terminal === "object" && terminal.connection === "required") throw new ErrorOvi(`the connector output "${name}" cannot be required: an output is recommended or optional (spec/02 §4.5)`);
    }
  }
}

export function leer(datos: string | OviFile, cat: Catalog): Graph {
  const read: OviFile = typeof datos === "string" ? parseFileJson(datos) : datos;
  // JSON that is no object, as a lone null, has not even a version to read (issue #14).
  if (read === null || typeof read !== "object") throw new ErrorOvi("the file does not hold an OVI: it must be a JSON object");
  // A newer file is refused rather than read halfway; an older one is migrated first.
  if (!Number.isInteger(read.solder) || read.solder < 1 || read.solder > VERSION) throw new ErrorOvi(`format version ${read.solder}: this Solder reads versions 1 to ${VERSION}`);
  // The file is validated against its schema once it is in the current version (DT-132): what the schema cannot
  // say is checked beside it, below.
  const migrated = migrar(read);
  validateOrThrow(migrated, validateOvi, ErrorOvi);
  checkConnector(migrated);
  // The comments are the user's (DT-100 §6): taken out here, so that nothing read below sees them, and put on the graph at the end.
  const { file, ...comments } = separateOviComments(migrated);
  // From here on a member of a region is in its scope and names it, as in the graph (DT-041).
  const vi = flattenRegions(file as OviFile);
  const bd: FileScope = vi["block-diagram"] ?? {};
  const lay: FileLayout = vi.layout ?? {};
  // spec/02 §3.1: the namespace is flat, so a name is unique across the whole OVI.
  const fp = new Map<string, FilePanelItem>();
  for (const item of vi["front-panel"] ?? []) {
    if (fp.has(item.name)) throw new ErrorOvi(`the front-panel item "${item.name}" is repeated: every name must be unique in the OVI (spec/02 §3.1)`);
    typeFromFile(item.type, item.name);
    fp.set(item.name, item);
  }
  let g = nuevo();
  const porNombre = new Map<string, DiagramNode>();
  // Lo que se escribe en el último nodo creado.
  const retocar = (f: (node: DiagramNode) => DiagramNode): DiagramNode => {
    const n = f({ ...g.nodos.at(-1)! });
    g = { ...g, nodos: [...g.nodos.slice(0, -1), n] };
    return n;
  };
  const cambiar = (id: NodeId, f: (node: DiagramNode) => DiagramNode): Graph => (g = { ...g, nodos: g.nodos.map((n) => (n.id === id ? f(n) : n)) });
  // Las estructuras por nombre: su id, el de sus terminales, túneles y shift registers.
  const estructuras = new Map<string, { id: NodeId; miembros: Map<string, NodeId | ShiftRegister> }>();
  const registros = new Map<string, ShiftRegister>();
  /** The pages of what the panel holds in a Tab Control, which may come after what is on it. */
  const pagesToPlace = new Map<NodeId, FilePage>();
  const cablesPendientes: (FileWire & { marco?: number })[] = [];

  function leerAmbito(a: FileScope, dentro: NodeId | undefined, marco?: number): void {
    for (const nodo of a.nodes ?? []) {
      if (!cat.tiene(nodo.type)) throw new ErrorOvi(`the block "${nodo.type}" of the node "${nodo.name}" is not in the catalog`);
      const d = lay.diagram?.[nodo.name] ?? {};
      g = crearNodo(g, cat, nodo.type, d.x ?? 0, d.y ?? 0).g;
      const n = retocar((n) => {
        n.name = nodo.name;
        if (dentro) n.dentro = dentro;
        if (marco !== undefined) n.marco = marco;
        if (cat.bloque(nodo.type).panel) {
          // Un control guarda su tipo y su valor por defecto en el panel, que es donde son programa.
          const item = fp.get(nodo.name);
          const tipoBase = cat.bloque(nodo.type).config?.default?.type ?? "number";
          // Lo que no es de fábrica del bloque se conserva; lo demás lo pone el bloque al crearse.
          const config = limpio({ type: item && item.type !== tipoBase ? item.type : undefined, value: storedValue(nodo.name, item?.type ?? tipoBase, item?.default), style: item?.style, items: item?.["ring-items"], "allow-undefined": item?.["allow-undefined"], visibles: item?.["visible-elements"], list: listFromFile(nodo.type, item?.list), indice: item?.index, mechanical: item?.["mechanical-action"], display: item?.display, "show-type": item?.["show-type"], "show-data": item?.["show-data"], typedef: item?.typedef, ...graphFromFile(item?.graph) });
          const elements = item?.elements?.map((element) => elementFromFile(element, cat));
          n.config = { ...n.config, ...(config as NodeConfig), ...(elements && { elements }) };
          if (!Object.keys(n.config).length) delete n.config;
        } else if (nodo.config) {
          const read = aGrafo(nodo.config)!;
          typeFromFile(read.type, nodo.name);
          if (read.value !== undefined) read.value = storedValue(nodo.name, read.type ?? cat.bloque(nodo.type).config?.default?.type, read.value);
          if (Array.isArray(read.elements)) read.elements = (read.elements as unknown as FileElement[]).map((element) => elementFromFile(element, cat));
          n.config = { ...n.config, ...read };
        }
        Object.assign(n, withDerivedCluster(cat, n));
        if (d.w && d.h && (nodo.type === "cluster-constant" || isFormulaNode(n))) n.tam = { ancho: d.w, alto: d.h };
        const p = lay.panel?.[nodo.name];
        const texto = d.label?.text ?? p?.label?.text;
        if (texto !== undefined) n.label = { text: texto, ...(d.label?.visible === false && { hidden: true }) };
        if (d["label-offset"]) n.etiqueta = d["label-offset"];
        if (d["show-terminals"] || d["view-as-icon"] !== undefined || d.rows || d.widens) {
          n.vista = limpio({ terminales: d["show-terminals"] || undefined, compacto: d["view-as-icon"] === Boolean(cat.bloque(nodo.type).express) || undefined, rows: d.rows || undefined, widensLeft: d.widens === "left" || undefined });
        }
        if (p) n.panel = limpio({ x: p.x, y: p.y, w: p.w, h: p.h, etiqueta: p["label-offset"] }) as unknown as PanelPlace;
        if (p?.page) pagesToPlace.set(n.id, p.page);
        return n;
      });
      porNombre.set(nodo.name, n);
    }
    for (const e of a.structures ?? []) {
      if (!cat.tiene(e.kind) || !cat.bloque(e.kind).estructura) throw new ErrorOvi(`the structure "${e.kind}" of ${e.name} cannot be read yet`);
      const d = lay.diagram?.[e.name] ?? {};
      const r = crearEstructura(g, cat, e.kind, d.x ?? 0, d.y ?? 0, d.w ?? 200, d.h ?? 150);
      g = r.g;
      cambiar(r.id, (n) => limpio({ ...n, name: e.name, dentro, marco, label: d.label ? { text: d.label.text } : undefined, etiqueta: d["label-offset"] }) as unknown as DiagramNode);
      if (e.conditional && e.kind === "for-loop") g = setConditionalTerminal(g, cat, r.id, true);
      if (e["dynamic-events"] && e.kind === EVENT_STRUCTURE) g = withRegistrationTerminal(g, cat, r.id);
      const caso = isExclusiveKind(e.kind);
      const conMarcos = caso || e.kind === "flat-sequence" || e.kind === "stacked-sequence";
      if (conMarcos) {
        const anchos = e.kind === "flat-sequence" ? d["frame-widths"] : undefined;
        const marcos = (e.frames ?? []).map((f, k): Frame => (e.kind === EVENT_STRUCTURE ? { eventos: (f.events ?? []).map((event) => ({ ...event })) } : isDisableKind(e.kind) ? limpio({ enabled: f.enabled, conditions: f.conditions, default: f.default }) : caso ? limpio({ valores: f.match ?? [], default: f.default || undefined }) : anchos?.length === e.frames!.length ? { ancho: anchos[k] } : {}));
        const activo = e.kind === "flat-sequence" ? {} : { activo: d["active-frame"] ?? 0 };
        const caseInsensitive = caso && e["case-insensitive"] ? { caseInsensitive: true } : {};
        cambiar(r.id, (n) => ({ ...n, config: { ...n.config, marcos, ...activo, ...caseInsensitive } }));
      }
      if (d["auto-grow"] === false) cambiar(r.id, (n) => ({ ...n, config: { ...n.config, autoGrow: false } }));
      const info = { id: r.id, miembros: new Map<string, NodeId | ShiftRegister>() };
      estructuras.set(e.name, info);
      // Sus terminales, con su sitio guardado y el modo de la condición.
      for (const n of g.nodos.filter((k) => k.dentro === r.id)) {
        const t = TERMINAL_MEMBERS[n.tipo];
        info.miembros.set(t, n.id);
        const p = lay.diagram?.[`${e.name}.${t}`];
        cambiar(n.id, (k) => ({ ...k, ...(p ? { x: p.x, y: p.y } : {}), ...(t === "condition" && e["condition-mode"] ? { config: { ...k.config, mode: e["condition-mode"] } } : {}) }));
      }
      const enBorde = (tipo: string, nombre: string, clave?: string): DiagramNode => {
        const p = lay.diagram?.[clave ?? nombre] ?? {};
        g = crearNodo(g, cat, tipo, p.x ?? 0, p.y ?? 0).g;
        return retocar((n) => ({ ...n, name: nombre, dentro: r.id }));
      };
      for (const t of e.tunnels ?? []) {
        const tipo = t.dir === "in" ? "tunnel-in" : caso ? "case-tunnel-out" : "tunnel-out";
        const n = enBorde(tipo, t.name);
        if (t.indexed) cambiar(n.id, (k) => ({ ...k, config: { ...k.config, indexado: true } }));
        // An output tunnel's Concatenating and Conditional modes (DT-119).
        if (t.concatenating || t.conditional) cambiar(n.id, (k) => ({ ...k, config: { ...k.config, ...(t.concatenating ? { concatenating: true } : {}), ...(t.conditional ? { conditional: true } : {}) } }));
        if (tipo === "case-tunnel-out") cambiar(n.id, (k) => ({ ...k, config: { ...k.config, marcos: (e.frames ?? []).length, "use-default": !!t["use-default"] } }));
        info.miembros.set(t.name, n.id);
      }
      for (const sr of e["shift-registers"] ?? []) {
        const izq = enBorde("shift-register-left", sr.name);
        const der = enBorde("shift-register-right", `${sr.name}-right`, `${sr.name}.right`);
        cambiar(izq.id, (n) => withRegisterElements({ ...n, config: { ...n.config, par: der.id } }, sr.elements ?? 1));
        cambiar(der.id, (n) => ({ ...n, config: { ...n.config, par: izq.id } }));
        registros.set(sr.name, { izq: izq.id, der: der.id });
        info.miembros.set(sr.name, { izq: izq.id, der: der.id });
      }
      if (conMarcos) (e.frames ?? []).forEach((f, k) => leerAmbito(f.body ?? {}, r.id, k));
      else leerAmbito(e.body ?? {}, r.id);
    }
    for (const w of a.wires ?? []) cablesPendientes.push({ ...w, marco });
  }
  leerAmbito(bd, undefined);
  const failing = (message: string): never => {
    throw new ErrorOvi(message);
  };
  const regions = regionsFromFile(g, cat, lay["context-regions"], (name) => estructuras.get(name)?.id, failing);
  g = membershipFromLayout(regions.g, lay.diagram, regions.idByName, failing);
  for (const label of lay["free-labels"]?.diagram ?? []) {
    const inside = label.inside === undefined ? undefined : estructuras.get(label.inside);
    if (label.inside !== undefined && !inside) throw new ErrorOvi(`a free label is inside "${label.inside}", which is not in the diagram`);
    g = crearNodo(g, cat, FREE_LABEL, label.x, label.y).g;
    retocar((n) => limpio({ ...n, name: undefined, label: { text: label.text }, dentro: inside?.id, marco: label.frame, tam: freeLabelSize(label) }) as unknown as DiagramNode);
    if (label.region !== undefined) g = joinedTo(g, regions.idByName, g.nodos.at(-1)!.id, label.region, failing);
  }
  for (const label of lay["free-labels"]?.panel ?? []) {
    g = crearNodo(g, cat, FREE_LABEL, undefined, undefined).g;
    retocar((n) => limpio({ ...n, name: undefined, x: undefined, y: undefined, label: { text: label.text }, panel: { x: label.x, y: label.y }, tam: freeLabelSize(label) }) as unknown as DiagramNode);
    if (label.page) pagesToPlace.set(g.nodos.at(-1)!.id, label.page);
  }
  g = onTheirPages(g, pagesToPlace, porNombre);

  const porId = new Map(g.nodos.map((n) => [n.id, n]));
  /** De una referencia del fichero al puerto del grafo, según vaya de salida (`from`) o de entrada (`to`). */
  const extremo = (ref: FileWireEnd, dir: Direction, marco: number | undefined): WireEnd => {
    if (ref && typeof ref === "object" && Array.isArray(ref.loose)) return { suelto: ref.loose };
    // Not loose: a reference, `name.port`.
    ref = ref as string;
    const [nombre, puerto, third] = ref.split(".");
    const e = estructuras.get(nombre);
    if (e) {
      const m = e.miembros.get(puerto);
      if (m === undefined) throw new ErrorOvi(`"${ref}": the structure ${nombre} has no "${puerto}"`);
      if (typeof m === "object") return dir === "in" ? { nodo: m.izq, puerto: initialPort(elementNamed(ref, m, third)) } : { nodo: m.der, puerto: "result" };
      if (third !== undefined) return conditionEnd(ref, m);
      const n = porId.get(m)!;
      const p = ({ "loop-iteration": "i", "loop-condition": "stop", "loop-count": "count", "case-selector": "selector", [EVENT_TIMEOUT_TERMINAL]: "timeout", [EVENT_REGISTRATION_TERMINAL]: REGISTRATION_PORT } as Record<string, string>)[n.tipo];
      if (p) return { nodo: m, puerto: p };
      // La entrada de un túnel de salida de Case es la del marco de donde viene el cable.
      if (n.tipo === "case-tunnel-out" && dir === "in") return { nodo: m, puerto: `x-${marco ?? 0}` };
      return { nodo: m, puerto: dir === "in" ? "x" : "y" };
    }
    const sr = registros.get(nombre);
    if (sr && (puerto === "left" || puerto === "right")) return puerto === "left" ? { nodo: sr.izq, puerto: valuePort(elementNamed(ref, sr, third)) } : { nodo: sr.der, puerto: "value" };
    const n = porNombre.get(nombre);
    if (!n) throw new ErrorOvi(`the wire goes to "${nombre}", which is not in the diagram`);
    try {
      cat.puerto(n, puerto, dir);
    } catch (err) {
      // A subOVI that lost this connector terminal: the OVI still opens, with this wire broken (DT-046).
      if (n.tipo === "subvi") return { suelto: [n.x ?? 0, n.y ?? 0] };
      // A terminal flipped after it was wired (Change to Indicator or to Control): the wire was saved broken, facing
      // the wrong way, and opens as it was saved.
      if (hasPort(cat, n, puerto, dir === "out" ? "in" : "out")) return { nodo: n.id, puerto };
      throw new ErrorOvi((err as Error).message);
    }
    return { nodo: n.id, puerto };
  };
  /** The stacked element of a shift register that the third part of a reference names, `register.left.2`; the first with none. */
  const elementNamed = (ref: string, register: ShiftRegister, third: string | undefined): number => {
    const element = third === undefined ? 0 : Number(third) - 1;
    if (!Number.isInteger(element) || element >= registerElements(porId.get(register.izq)!)) throw new ErrorOvi(`"${ref}": the shift register has no such element`);
    return element;
  };
  /** `structure.tunnel.condition`: the conditional terminal of an output tunnel (DT-119). */
  const conditionEnd = (ref: string, memberId: NodeId): TerminalEnd => {
    const tunnel = porId.get(memberId);
    if (!tunnel || !isConditionalTunnel(tunnel) || !ref.endsWith(`.${CONDITION_PORT}`)) throw new ErrorOvi(`"${ref}": not the condition of a conditional output tunnel`);
    return { nodo: memberId, puerto: CONDITION_PORT };
  };
  const cables = cablesPendientes.map((w, i) => {
    const c: Wire = { id: `c${g.siguiente + i}`, de: extremo(w.from, "out", w.marco), a: extremo(w.to, "in", w.marco) };
    // A `junction` saved before DT-068 is not read: the dot is where the branches part.
    const codos = typeof w.to === "string" ? lay.wires?.[layoutKeyOfWire(w.to, porId.get(c.a.nodo!), w.marco)]?.bends : undefined;
    if (codos) c.codos = codos;
    return c;
  });
  const extra = limpio({ kind: vi.kind, meta: vi.meta, capabilities: vi.capabilities, connector: vi.connector, execution: vi.execution });
  g = { ...g, cables, siguiente: g.siguiente + cables.length };
  if (Object.keys(extra).length) g.vi = extra as OviHeader;
  // The windows are the main process's (editor/electron/window-layout.mjs); the graph only carries them to the next save.
  if (lay.windows) g.windows = lay.windows;
  // A port on the border of a structure says which side it faces (`lado`, blocks.json); a wire that reaches it
  // from the other side crosses the boundary the wrong way (spec/03 Rule 5c) and used to reach the compiler, which
  // died in a nameless "Stackless: a sequence ends with values left on the stack." (issue #12). The tunnel names
  // the fault, as the reader's other messages do (issue #5). A wire with a loose end is broken already (DT-046)
  // and opens as it was saved, so only two terminals are checked. A node of a structure nested inside another is
  // inside both: what crosses the inner one goes through its own tunnels.
  const insideOf = (node: DiagramNode | undefined, structureId: NodeId | undefined): boolean => {
    for (let id = node?.dentro; id; id = porId.get(id)?.dentro) if (id === structureId) return true;
    return false;
  };
  const borderPort = (extremo: WireEnd, dir: Direction): { node: DiagramNode; port: Port } | null => {
    if (esSuelto(extremo)) return null;
    const node = porId.get(extremo.nodo);
    const port = node && cat.puertos(node)[dir].find((p) => p.name === extremo.puerto);
    return port?.lado ? { node: node!, port } : null;
  };
  const checkSide = (end: WireEnd, dir: Direction, other: WireEnd): void => {
    const border = borderPort(end, dir);
    if (!border || esSuelto(other)) return;
    if ((border.port.lado === "dentro") !== insideOf(porId.get(other.nodo), border.node.dentro)) {
      const structure = porId.get(border.node.dentro!);
      throw new ErrorOvi(`"${border.node.name}" of "${structure?.name}" is wired from the wrong side: its terminal "${border.port.name}" is ${border.port.lado === "dentro" ? "inside" : "outside"} the structure (spec/03 Rule 5c)`);
    }
  };
  for (const c of cables) {
    checkSide(c.de, "out", c.a);
    checkSide(c.a, "in", c.de);
  }
  // The same flat namespace over everything the graph ended with: nodes, structures, tunnels, shift registers and
  // context regions all carry a name, and a repeated one would have silently won in the maps above (issue #5).
  const vistos = new Set<string>();
  for (const n of g.nodos) {
    if (n.name === undefined) continue; // a free label carries no name
    if (vistos.has(n.name)) throw new ErrorOvi(`the name "${n.name}" is repeated: every name must be unique in the OVI (spec/02 §3.1)`);
    vistos.add(n.name);
  }
  return withOviComments(g, comments);
}
