// The shapes of the block catalog (docs/schema/blocks.json) as graph.ts loads it, and of what it answers: a node's
// ports and the types they declare. Types only: this module has no code that runs (DT-135).
//
// A port declares its type as a pattern (spec/03 rule 2): a concrete type, or one of the variables and rules below,
// which `tipos()` resolves forward from what is wired. Each pattern is told apart by the key it has, so the union
// narrows with `"num" in type`, as graph.ts's `ligar` and `sustituir` read them.

import type { ConditionalSymbols } from "./conditional-symbols.ts";
import type { BorderSide, Connection, DiagramNode, Direction, Graph, NodeId, Value, WireId } from "./graph-shapes.ts";
import type { DataType, NumericType } from "./types.ts";
import type { PropertyCatalog } from "./property-node.ts";
import type { Polymorphic } from "./polymorphic.ts";

// ——— Type patterns ———

/** A numeric variable: the common type of what is wired, an integer only (`entero`), a float only (`flotante`), bounded in bits. */
export interface NumPattern {
  num: string;
  flotante?: boolean;
  entero?: boolean;
  /** With `entero`, the integer a float is converted to, as LabVIEW does; left out, the one of its own bits. */
  "float-as"?: NumericType;
  min?: number;
  max?: number;
  defecto?: DataType;
  /** Not A Number/Path/Refnum? takes a path, a file refnum or a refnum too (DT-067, DT-072). */
  orPath?: boolean;
  /** Max & Min and In Range and Coerce take strings too (DT-155). */
  orString?: boolean;
  /** Max & Min takes two maps or two sets too, and gives one of them whole (measured, DT-179). */
  orCollection?: boolean;
}
/** Half the bits of a variable's number, unsigned (Split Number). */
export interface HalfPattern {
  mitad: string;
}
/** Twice the bits of a variable's number, unsigned (Join Numbers). */
export interface DoublePattern {
  doble: string;
}
/** A Build Array input: an element, or an array of elements. */
export interface ElementOrArrayPattern {
  elemOArray: string;
}
/** A Boolean or a number (the logical functions). */
export interface LogicalPattern {
  logico: string;
}
/** A Boolean, a number, a string, a path or a cluster; a Case tunnel's any type (`anyType`). */
export interface ScalarPattern {
  escalar: string;
  defecto?: DataType;
  anyType?: boolean;
  /** Whether it takes a variant (DT-147 §5): "mixed" with another type, which is then coerced (Select), or "alone" (a comparison). */
  variants?: "mixed" | "alone";
}
/** A string or a number (the character functions). */
export interface TextPattern {
  texto: string;
}
/** A terminal that takes an OVI reference, strict or not, or a reference of any class that Close Reference closes (DT-181). */
export interface OviReferencePattern {
  oviReference: string;
}
export interface AnyReferencePattern {
  anyReference: string;
}

export interface PathOrStringPattern {
  pathOrString: string;
  defecto?: DataType;
}
export interface PathOrRefnumPattern {
  pathOrRefnum: string;
}
/** A time stamp, or a number of seconds since 1904 (the functions of dates, DT-158). */
export interface StampOrNumberPattern {
  stampOrNumber: string;
}
/** An error cluster, or an array of them (Merge Errors, DT-159). */
export interface ErrorOrErrorsPattern {
  errorOrErrors: string;
}
/** A Call Library Function Node's pointer-sized integer: `number`, or the DAQ task wired. */
export interface NumberOrTaskPattern {
  numberOrTask: string;
  number: DataType;
}
export interface TextOrLinesPattern {
  textOrLines: string;
}
export interface SpreadsheetArrayPattern {
  spreadsheetArray: string;
  defecto?: DataType;
  dims?: number;
}
/** An input that marks its variable when it is wired. */
export interface MarksWiredPattern {
  marksWired: string;
  is: DataType;
}
/** One pattern when a variable was marked wired, the other when not. */
export interface IfWiredPattern {
  ifWired: string;
  then: PortType;
  else: PortType;
}
/** Whatever is wired, as it is; `defecto` with nothing wired. */
export interface VariablePattern {
  var: string;
  defecto?: DataType;
  /** Numbers of several types go to their common one, as in Build Array; without it the first wired decides. */
  joined?: true;
  /** What the flattening functions take (DT-157): values that have bytes, or a cluster or an array of what JSON has. */
  only?: "flat" | "json";
}
/** A queue refnum of the element its variable holds (DT-130). */
export interface QueueOfPattern {
  queueOf: string;
}
/** A notifier refnum of the notification its variable holds (DT-170). */
export interface NotifierOfPattern {
  notifierOf: string;
}
/** The refnum of a user event whose data its variable holds (DT-185); its name comes with the wire's (value-names.ts). */
export interface UserEventOfPattern {
  userEventOf: string;
}
/** A refnum of class `class`, whole as it is wired, with what it carries (DT-185). */
export interface RefnumOfClassPattern {
  refnumOfClass: string;
  class: string;
}
/** The data type that the refnum in this variable carries (DT-185). */
export interface DataOfPattern {
  dataOf: string;
}
/** What Flush Event Queue flushes: a user event's refnum, or a type of event by its name, which it is with nothing wired (DT-185). */
export interface EventChoicePattern {
  eventChoice: string;
}
/** A cluster, as it is wired. */
export interface ClusterOfPattern {
  clusterOf: string;
}
/** The cluster of the types bound to these variables (an unwired Bundle, DT-098). */
export interface RowsClusterPattern {
  rowsCluster: string[];
}
/** The element named `field` of the cluster bound to the variable (DT-050). */
export interface FieldOfPattern {
  fieldOf: string;
  field: string;
}
/**
 * An array of a pattern. `dims` is a count, `"any"` for any number of dimensions (the rest bound to the element's
 * variable, DT-044), or `"config"` for as many as the node's configuration says (Initialize Array).
 */
export interface ArrayPattern {
  array: PortType;
  dims?: number | "any" | "config";
}
/**
 * An array taken whole, its dimensions with it, so an output of the same variable is of the same type (DT-154). `dims` are the numbers of
 * dimensions it may have, any when left out; with `points`, its elements are numbers or clusters of two.
 */
export interface WholeArrayPattern {
  wholeArray: string;
  dims?: number[];
  points?: true;
  defecto: DataType;
}
/** A set of what a pattern says (DT-179). */
export interface SetPattern {
  set: PortType;
}
/** A map, its keys and its values each of what a pattern says. */
export interface MapPattern {
  map: { key: PortType; value: PortType };
}
/** A map or a set, as it is wired (Collection Size). */
export interface CollectionPattern {
  collection: string;
}
/** The element of the array bound to the variable. */
export interface ElementOfPattern {
  elementOf: string;
}
/** Array To Cluster's output: as many of the element bound to the variable as the node's configuration says. */
export interface RepeatedPattern {
  repeated: string;
}
/** A cluster whose elements are all of one type, and the array of them (Cluster To Array). */
export interface UniformClusterPattern {
  uniformCluster: string;
}
export interface ElementsOfPattern {
  elementsOf: string;
}
/** Array Size's output: an I32, or one per dimension. */
export interface SizesOfPattern {
  sizesOf: string;
}
/** Index Array's output: a dimension less per wired index. */
export interface IndexedFromPattern {
  indexedFrom: string;
}
/** Read Delimited Spreadsheet's arrays, of the element its instance gives (DT-067 §9). */
export interface DelimitedInstancePattern {
  delimitedInstance: boolean | string;
  dims: number;
}

export type TypePattern =
  | NumPattern
  | HalfPattern
  | DoublePattern
  | ElementOrArrayPattern
  | LogicalPattern
  | ScalarPattern
  | TextPattern
  | OviReferencePattern
  | AnyReferencePattern
  | PathOrStringPattern
  | PathOrRefnumPattern
  | NumberOrTaskPattern
  | StampOrNumberPattern
  | ErrorOrErrorsPattern
  | TextOrLinesPattern
  | SpreadsheetArrayPattern
  | MarksWiredPattern
  | IfWiredPattern
  | VariablePattern
  | QueueOfPattern
  | NotifierOfPattern
  | UserEventOfPattern
  | RefnumOfClassPattern
  | DataOfPattern
  | EventChoicePattern
  | ClusterOfPattern
  | RowsClusterPattern
  | FieldOfPattern
  | ArrayPattern
  | WholeArrayPattern
  | SetPattern
  | MapPattern
  | CollectionPattern
  | ElementOfPattern
  | RepeatedPattern
  | UniformClusterPattern
  | ElementsOfPattern
  | SizesOfPattern
  | IndexedFromPattern
  | DelimitedInstancePattern;

/** The type a port declares: a type, a pattern, or `"error"`, the error cluster (DT-043), which the catalog turns into it. */
export type PortType = DataType | TypePattern | "error";

/**
 * The types bound while a node's types are resolved, by variable name. A `marksWired` variable holds `true` (its input
 * is wired) instead of a type, written where it is set and read only by `ifWired` for its truth.
 */
export type TypeVariables = Record<string, DataType | undefined>;

// ——— Ports ———

/** A port as blocks.json declares it. */
export interface PortDeclaration {
  name: string;
  type: PortType;
  label?: string;
  default?: Value;
  "default-from-config"?: string;
  "express-row"?: unknown;
  /** The kinds of data a chart or a graph accepts there. */
  acepta?: string;
  lado?: BorderSide;
  optional?: boolean;
  "type-if-config"?: Record<string, PortType>;
  "label-if-config"?: Record<string, string>;
  /** The input that, when it is wired, makes this one required (DT-147). */
  "required-with"?: string;
  /** What is converted as it comes in shows no coercion dot, as measured in LabVIEW (DT-147). */
  "without-dot"?: true;
}

/** A node's port, as the catalog answers it: the declaration with its direction, and what a node's kind adds to it. */
export interface Port extends Omit<PortDeclaration, "type"> {
  /** None for a subOVI's terminal whose control's type cannot be resolved in the OVI it calls. */
  type: PortType | undefined;
  dir: Direction;
  /** A Case output tunnel's input: the frame it takes its value from. */
  marco?: number;
  /** A subOVI's port: its cell on the connector, the pattern, how much it needs a wire, its panel object and value. */
  cell?: number;
  pattern?: number;
  connection?: Connection;
  nodo?: NodeId;
  defaultValue?: Value;
  /** A polymorphic node's port: the name of the terminal in the instance it calls (DT-074). */
  calleeName?: string;
}

/** A port before the catalog gives it its direction. */
export type PortWithoutDirection = Omit<Port, "dir"> & { dir?: Direction };

/** A node's inputs and outputs before the catalog gives each its direction. */
export interface DirectedPorts {
  in: PortWithoutDirection[];
  out: PortWithoutDirection[];
}

/** A node's inputs and outputs. */
export interface Ports {
  in: Port[];
  out: Port[];
}

// ——— Blocks ———

/** One entry of a block's `config` in blocks.json: its default value, and the value each panel style gives it. */
export interface BlockConfigEntry {
  value?: Value;
  type?: DataType;
  "by-style"?: Record<string, Value>;
  [key: string]: unknown;
}

/** The declaration of a node's variable inputs (`dynamic:compound-inputs`): their names' prefix, label, type, minimum. */
export interface CompoundInputs {
  prefijo: string;
  label: string;
  type: PortType;
  minimo: number;
  default?: Value;
}

/** The rows of Format Into String and Scan From String (`dynamic:format-rows`). */
export interface FormatRows {
  prefijo: string;
  label: string;
  prefijoSalida: string;
  labelSalida: string;
  obligatoria?: boolean;
  fijas: PortDeclaration[];
  salidasFijas: PortDeclaration[];
}

/** The `express` section of an Express OVI's block (DT-069): its name, palette, help and context-help lines. */
export interface ExpressSection {
  name: string;
  palette?: string;
  "help-number"?: number;
  "configured-as"?: { label: string; key: string; unit?: string }[];
}

/**
 * A block of the catalog. Its inputs and outputs are a list, or a word saying who computes them (`dynamic:…`, resolved
 * by graph.ts's `puertos`).
 */
export interface Block {
  cat?: string;
  desc?: string;
  in?: PortDeclaration[] | string;
  out?: PortDeclaration[] | string;
  config?: Record<string, BlockConfigEntry>;
  /** A control or an indicator, with a place on the front panel. */
  panel?: boolean | string;
  /** A structure, with a body. */
  estructura?: boolean;
  /** A node on a structure's border. */
  borde?: boolean;
  express?: ExpressSection;
  /** The border nodes a new structure is created with. */
  terminales?: string[];
  entradas?: CompoundInputs;
  filas?: FormatRows;
  /** Where the node's type comes from: its configuration, or the panel object it links. */
  "type-from"?: "config" | "link";
  "modos-bit-a-bit"?: string[];
  /** A function of one element that also takes whole arrays, element by element (DT-155). */
  elementwise?: true;
  [key: string]: unknown;
}

/** The catalog's data, blocks.json as read. */
export interface CatalogData {
  blocks: Record<string, Block>;
  [key: string]: unknown;
}

// ——— The catalog ———

/** An OVI a subOVI node calls, or a global a Global Variable links: its graph and its own catalog (DT-045). */
export interface LoadedOvi {
  key?: string;
  g: Graph;
  cat: Catalog;
  polymorphic?: undefined;
}

/** A polymorphic OVI a subOVI node calls (DT-074): its key, its description, and each instance loaded (null if not). */
export interface LoadedPolymorphic {
  key?: string;
  polymorphic: Polymorphic;
  instances: (LoadedOvi | null)[];
}

/** What a hierarchy finds at a relative path: an OVI, a polymorphic OVI, or nothing. */
export type FoundOvi = LoadedOvi | LoadedPolymorphic | null | undefined;

/** The catalog of blocks: each block, the ports of a node, and the Property Node's properties. */
export interface Catalog {
  datos: CatalogData;
  bloque(tipo: string): Block;
  puertos(nodo: DiagramNode): Ports;
  puerto(nodo: DiagramNode, nombrePuerto: string, dir: Direction): Port;
  tiene(tipo: string): boolean;
  properties: PropertyCatalog | null;
  /** What the diagram is compiled for, which the Conditional Disable Structure asks about (DT-150). */
  symbols: ConditionalSymbols;
  /** Seen from an OVI of a hierarchy (graph.ts `conSubOVIs`): the OVI at a relative path, and the global. */
  findSubOVI?: (relativePath: string | undefined) => FoundOvi;
  findGlobal?: (relativePath: string | undefined) => FoundOvi;
  calleeOf?: (nodo: DiagramNode) => LoadedOvi | null;
  polymorphicOf?: (nodo: DiagramNode) => LoadedPolymorphic | null;
  /** The inputs a polymorphic node on Automatic lacks now and another instance has: a wire into one picks that instance. */
  offeredInputs?: (nodo: DiagramNode) => Port[];
}

// ——— Resolved types ———

/** A wire's resolved type, whether its input has a coercion dot, and why it is broken, if it is. */
export interface ResolvedWire {
  tipo: DataType | undefined;
  coercion: boolean;
  roto: string | null;
  suelto?: boolean;
}

/**
 * The diagram's types, resolved forward (graph.ts `tipos`): each terminal's type by `node.port`, each wire's, and the
 * nodes in a cycle.
 */
export interface ResolvedTypes {
  entradas: Map<string, DataType | undefined>;
  salidas: Map<string, DataType | undefined>;
  cables: Map<WireId, ResolvedWire>;
  ciclo: NodeId[];
}
