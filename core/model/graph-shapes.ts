// The shapes of an OVI's diagram as the model holds it (graph.ts), as types only: this module has no code that runs.
// Everything that reads or edits a diagram (the model, the compiler, the editor) shares these, so a renamed property or
// a case of a union left out fails the type check instead of an OVI later (DT-135).
//
// The graph is flat (DT-041): every node, a structure's border and body included, is one entry of `nodos`, and what is
// inside a structure says so with `dentro`. A wire joins an output to an input; either end may be a loose point
// instead (DT-046), which is why an end is a union.

import type { CommentTable } from "./file-comments.ts";
import type { DataType } from "./types.ts";

/** A node's id in the graph, `n<k>`; not saved in the file, which numbers them again on reading. */
export type NodeId = string;

/** A wire's id in the graph, `c<k>`. */
export type WireId = string;

/** A point of a canvas, `[x, y]`. */
export type Point = [number, number];

/** Which way a terminal faces: an input takes a wire's value, an output gives it. */
export type Direction = "in" | "out";

/** The side of a structure's border a port of a border node faces (`lado` in blocks.json). */
export type BorderSide = "dentro" | "fuera";

// ——— Values ———

/**
 * A value as the model holds it: a constant's, a control's default or current value. A 64-bit integer is a BigInt
 * (DT-122); an array is nested lists, one per dimension (DT-044); a cluster is the list of its elements' values, or a
 * record by name for Solder's own clusters (cluster-values.ts); a path is a record of its kind and components (paths.ts).
 */
export type Value = number | bigint | string | boolean | null | undefined | Value[] | { [key: string]: Value };

// ——— Nodes ———

/** A label: its text, the same on both canvases. */
export interface Label {
  text: string;
  /** A constant's, which Visible Items ▸ Label does not show: its text still names the data. */
  hidden?: boolean;
}

/** A structure's or a resized object's size on the diagram. */
export interface Size {
  ancho: number;
  alto: number;
}

/** Where a control or an indicator sits on the front panel, its size once resized, and where its label is. */
export interface PanelPlace {
  x: number;
  y: number;
  w?: number;
  h?: number;
  etiqueta?: Point;
  /** The page of a Tab Control it is on (DT-188); its place is the panel's all the same. */
  page?: PagePlace;
}

/** A page of a Tab Control: whose it is and which one, from 0. */
export interface PagePlace {
  tab: NodeId;
  index: number;
}

/** How a node is drawn: as an icon or a compact box, with its terminals shown, and an Express OVI's rows. */
export interface NodeView {
  compacto?: boolean;
  terminales?: boolean;
  rows?: number;
  /** A constant that keeps its right edge as its text gets longer, as one that Create makes does. */
  widensLeft?: boolean;
}

/** One frame of a Case structure or a sequence: what it matches, whether it is the default, a flat frame's width. */
export interface Frame {
  valores?: FrameValue[];
  default?: boolean;
  /** The events a case of an Event Structure handles (DT-146). */
  eventos?: HandledEvent[];
  ancho?: number;
  /** The enabled frame of a Diagram Disable Structure (DT-150). */
  enabled?: boolean;
  /** What a frame of a Conditional Disable Structure asks for (DT-150). */
  conditions?: SymbolCondition[];
  /** While frames are being edited, the index the frame had before (fijarMarcos). */
  de?: number;
}

/** A terminal of a Formula Node: a variable of its text, and where it is on the node's border, any side of it (measured). */
export interface FormulaTerminal {
  name: string;
  /** Its side; left out, the left one for an input and the right one for an output. */
  side?: "left" | "right" | "top" | "bottom";
  /** How far its middle is along the side, in px from the left or the top. */
  at: number;
}

/** A Formula Node's text, and the variables that come in and go out, in the order they were added. */
export interface FormulaConfig {
  text: string;
  inputs: FormulaTerminal[];
  outputs: FormulaTerminal[];
  /** Visible Items ▸ Scrollbar. */
  scrollbar?: boolean;
}

/** One question about a symbol (conditional-symbols.ts), and how it joins the ones before it: `and` when left out. */
export interface SymbolCondition {
  symbol: string;
  operator: "==" | "!=";
  value: string;
  join?: "and" | "or";
}

/** Where an event comes from: a control by its node name, or what is not a control. */
export type EventSource = string | { scope: "this-ovi" | "pane" | "application" } | DynamicEventSource;

/** A source of the registration wired to the structure (DT-185), by its place in it, counted from 0. */
export interface DynamicEventSource {
  dynamic: number;
}

/**
 * An event a case of an Event Structure handles (DT-146), as the file writes it: its name, its source (none for Timeout),
 * whether the panel is locked until the case ends, and how many of it may wait at once (any number when left out).
 */
export interface HandledEvent {
  event: string;
  source?: EventSource;
  lock?: boolean;
  limit?: number;
}

/** A range of values a Case frame matches; either end may be left open. */
export interface FrameRange {
  min?: string | number | bigint;
  max?: string | number | bigint;
}

/**
 * A value a Case frame matches: a Boolean, a number, a string or an enum's item, a range, or an error selector's No
 * Error (DT-083).
 */
export type FrameValue = string | number | bigint | boolean | FrameRange | { noError: true };

/**
 * A user cluster's element (DT-095): the block it is, its label, its own configuration and its place, relative to the
 * cluster's interior.
 */
export interface ClusterElement {
  tipo: string;
  label?: Label;
  config?: NodeConfig;
  x?: number;
  y?: number;
}

/**
 * A node's configuration. Its keys depend on the block (blocks.json's `config`), so this lists the ones the model
 * reads, with their types, and lets the rest through: the catalog is data, and a block may carry keys only the editor
 * or the compiler read.
 */
export interface NodeConfig {
  /** A constant's value, a control's default. */
  value?: Value;
  /** The type of a node that takes it from its configuration (`type-from: config`), or a Bundle's copy (DT-098). */
  type?: DataType;
  /** A Case's frames; on a Case output tunnel, how many frames it has an input for. */
  marcos?: Frame[] | number;
  /** The frame a Case or a Stacked Sequence shows. */
  activo?: number;
  /** A shift register's other half; a Feedback Node's. */
  par?: NodeId;
  /** A panel object's terminal in a frame of a Disable structure that is not the active one: only the compiler's graph has it (DT-150). */
  leftOut?: boolean;
  /** The type an output tunnel gives when the active frame of its Disable structure does not wire it: only in that graph too. */
  defaultType?: DataType;
  /** A Formula Node's text and terminals (DT-152). */
  formula?: FormulaConfig;
  /** How many stacked elements a left shift register has, when more than one (DT-149). */
  stack?: number;
  /** The rows of Unbundle By Name or Bundle By Name, an element's name each, null for a row not named yet; a ring's items. */
  items?: unknown[];
  /** A user cluster's elements (DT-095). */
  elements?: ClusterElement[];
  /** The OVI a subOVI node calls, a relative path. */
  vi?: string;
  /** How many inputs a node of variable inputs has. */
  inputs?: number;
  /** How many dimensions an Index Array or an Initialize Array has (DT-044). */
  dims?: number;
  /** Decimate 1D Array: how many arrays it gives. */
  outputs?: number;
  /** The comparisons: arrays and clusters are compared whole. */
  "compare-aggregates"?: boolean;
  /** Match Regular Expression: how many submatches it gives. */
  submatches?: number;
  /** Array To Cluster: how many elements its cluster has. */
  "cluster-size"?: number;
  /** An indexing tunnel (DT-041). */
  indexado?: boolean;
  /** A concatenating output tunnel (DT-119). */
  concatenating?: boolean;
  /** A conditional output tunnel (DT-119). */
  conditional?: boolean;
  /** The inputs (and `result`) of Compound Arithmetic that are inverted. */
  inverted?: string[];
  /** A Compound Arithmetic's or a loop condition's mode. */
  mode?: string;
  /** The panel object a Property Node, a Local Variable or a control reference links, by its node name. */
  link?: string | null;
  /** A polymorphic node's instance picked, or on Automatic the one it calls (DT-074). */
  selected?: number;
  /** A panel object's style, the palette item it came from. */
  style?: string;
  /** The type definition a panel object or a constant follows (DT-096). */
  typedef?: TypedefLink;
  [key: string]: unknown;
}

/** A link to a type definition (DT-096): its file, and Auto-Update from Type Def. unticked as `"auto-update": false`. */
export interface TypedefLink {
  path: string;
  /** A Strict Type Def., which also follows the look. */
  strict?: boolean;
  "auto-update"?: boolean;
  [key: string]: unknown;
}

/**
 * A node of the diagram: a function, a constant, a structure or a border node of one, or a control or indicator, which
 * also has a place on the front panel (`panel`) and one label for both canvases.
 */
export interface DiagramNode {
  id: NodeId;
  /** The block it is, a key of the catalog. */
  tipo: string;
  /** Its name in the file, unique in the OVI; a free label has none. */
  name?: string;
  x?: number;
  y?: number;
  config?: NodeConfig;
  label?: Label;
  panel?: PanelPlace;
  /** The structure whose body or border it is on. */
  dentro?: NodeId;
  /** The frame of a Case or a sequence it is in. */
  marco?: number;
  /** The Context Region it is a member of (DT-131). */
  region?: NodeId;
  /** The panel cluster that holds it as an element while the panel is edited. */
  inside?: NodeId;
  /** A structure's size, or an object's once resized. */
  tam?: Size;
  vista?: NodeView;
  /** Where its label is on the diagram, relative to it. */
  etiqueta?: Point;
  /** A panel object's current value, apart from its default. */
  currentValue?: Value;
  /** The user's comments on the objects of the file that are this node, by their place within it (DT-100 §6). */
  comments?: CommentTable;
}

// ——— Wires ———

/** A wire's end on a terminal: the node and its port. */
export interface TerminalEnd {
  nodo: NodeId;
  puerto: string;
  suelto?: never;
}

/**
 * A wire's loose end (DT-046): the point where its terminal was. Reading `nodo` or `puerto` of one gives undefined, as
 * it does when the code looks at a wire's ends without asking first.
 */
export interface LooseEnd {
  suelto: Point;
  nodo?: never;
  puerto?: never;
}

export type WireEnd = TerminalEnd | LooseEnd;

/** A terminal as the editor picks it: its node, its port and which way it faces. */
export interface Terminal extends TerminalEnd {
  dir: Direction;
}

/** A wire from an output (`de`) to an input (`a`), with its bends on the diagram. */
export interface Wire {
  id: WireId;
  de: WireEnd;
  a: WireEnd;
  /** Where it turns: x and y alternately, starting and ending with an x (fijarCodos). */
  codos?: number[];
}

/** A wire whose two ends are terminals. */
export interface ConnectedWire extends Wire {
  de: TerminalEnd;
  a: TerminalEnd;
}

// ——— The graph ———

/** The parts of the file the graph carries to the next save without reading them: kind, meta, connector… */
export interface OviHeader {
  kind?: string;
  meta?: Record<string, unknown>;
  capabilities?: Record<string, unknown>;
  connector?: ConnectorDescription;
  execution?: Record<string, unknown>;
  [key: string]: unknown;
}

/** An OVI's connector as the file holds it (DT-045, DT-075): its pattern, and the terminal of each control and indicator. */
export interface ConnectorDescription {
  pattern?: number;
  inputs?: ConnectorEntry[];
  outputs?: ConnectorEntry[];
  [key: string]: unknown;
}

/** A connector terminal: the panel object's name, or that name with its cell and how much it needs a wire. */
export type ConnectorEntry = string | { name: string; cell?: number; connection?: Connection; [key: string]: unknown };

/** How much a connector terminal needs a wire (DT-045). */
export type Connection = "required" | "recommended" | "optional";

/** An OVI's diagram and panel. */
export interface Graph {
  nodos: DiagramNode[];
  cables: Wire[];
  /** The number the next node or wire created takes. */
  siguiente: number;
  vi?: OviHeader;
  /** Where the OVI's windows were (DT-078): the main process's, carried to the next save. */
  windows?: unknown;
  /** The user's comments that are no node's, by their place in the file (DT-100 §6). */
  comments?: CommentTable;
  [key: string]: unknown;
}

/** An edit that creates something: the new graph and the id of what was created. */
export interface Created {
  g: Graph;
  id: NodeId;
}
