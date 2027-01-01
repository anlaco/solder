// The shapes the compiler's modules share, as types only: this module has no code that runs (DT-135). The field names
// are Spanish where the runtime or the tests read them, and stay so.

import type { Catalog, LoadedOvi } from "../model/catalog-shapes.ts";
import type { DiagramNode, Graph, NodeId, Value } from "../model/graph-shapes.ts";
import type { ArrayType, DataType } from "../model/types.ts";
import type { CloneData } from "./clone-data.ts";
import type { EventCells, OperatorEventEntry } from "./event-raising.ts";
import type { AsynchronousCall } from "./asynchronous-calls.ts";
import type { AsynchronousCallPlaces, OviReferences } from "./ovi-targets.ts";
import type { PanelData } from "./panel-data.ts";
import type { PanelSlot, PanelValueAccess, PanelValueTarget } from "./panel-registry.ts";
import type { PanelObjectState } from "./panel-state.ts";
import type { SubOVIInstance } from "./subovi-calls.ts";
import type { DataSegment, FunctionType, Instruction, ValueType } from "./wasm-encoder.ts";

/**
 * A function as the compiler builds it, before the module numbers its type: its signature, its locals after its
 * parameters, and its body; a function of the runtime library brings its body already encoded instead (DT-121).
 */
export interface WasmFunction extends FunctionType {
  /** The name it is exported or called by, for the functions every module carries. */
  nombre?: string;
  locales: ValueType[];
  cuerpo: Instruction[];
  /** The shared-clone OVI whose data it runs on, if any (DT-180); null when it is known to run on the module's. */
  clone?: CloneData | null;
  neverParks?: true;
  rawBody?: number[] | Uint8Array;
}

/** A function every module carries before its OVIs' (runtime-functions.ts), called and exported by its name. */
export interface RuntimeFunction extends WasmFunction {
  nombre: string;
}

/** Reserves a new local of the function being emitted and gives its index. */
export type Temporal = (type: ValueType) => number;

/** Reserves `bytes` of the module's data space, aligned to `alignment` (8 when not given), and gives their address. */
export type Reserve = (bytes: number, alignment?: number) => number;

/**
 * What a node's emitter is given (node-emission.ts `emitirNodo`): the node, its terminals' types, the instructions that
 * leave each input on the stack, and the means to reserve locals, cells and constants and to register what the host
 * needs. Its emitter returns the instructions that leave its outputs on the stack, in order.
 *
 * Every type a node's terminals have is known and emittable when its emitter runs: `emitirNodo` refuses the node with an
 * error first otherwise, so `tIn` and `tOut` give a DataType here.
 */
export interface NodeEmission {
  nodo: DiagramNode;
  cat: Catalog;
  /** Input i's type as it is laid out in memory (a path as a string's handle). */
  tIn(i: number): DataType;
  /** Output j's type as it is laid out in memory. */
  tOut(j: number): DataType;
  /** Input i's type as the graph has it (a path is a path). */
  logicalTIn(i: number): DataType;
  logicalTOut(j: number): DataType;
  /** Leaves input i on the stack, converted to its terminal's type, or its default when it is unwired. */
  entrada(i: number): Instruction[];
  cableada(i: number): boolean;
  /** The label of the data that comes to input i: its control's, when it is wired straight from one; "" otherwise. */
  labelOf(i: number): string;
  temporal: Temporal;
  /** A new cell (I32) of the data space. */
  celda(): number;
  /** The cell of a string constant in the static zone. */
  cadena(text: string | Uint8Array): number;
  bufer: Reserve;
  /** A cluster constant's block, written at instantiation: at `address` when given, else in a block of its own. */
  clusterConstante(type: DataType, value: Value, address?: number | null): number;
  /** The cell of an array constant, its block written at instantiation. */
  arrayConstante(type: ArrayType, values: Value): number;
  /** This OVI's index in the module's call chain (spec/04 Rule 21k). */
  chainIndex: number;
  /** The instructions that leave the group of a plan (clone-data.ts). */
  groupReference(plan: number): Instruction[];
  /** A word that is 0 at the start of every Run, even of an OVI kept in memory: what a node remembers from one call to the next in a Run is known by it. `flag` is a word the node has already. */
  firstCallFlag(flag?: number): number;
  /** Links a Property Node to the panel object named `linkName` and gives the address of its state (DT-143). */
  linkPanelObject(linkName: string, access: PanelValueAccess): number;
  /** What a Property Node needs to read and write a panel object's Value inside the module (DT-126 §6). */
  panelValue: {
    target(linkName: string): PanelValueTarget | null;
    register(target: PanelValueTarget, access: { writes: boolean; reads: boolean }): PanelSlot;
    /** Who handles the object's Value Change, which Value (Signaling) raises (DT-146); null when nobody does. */
    valueChange(target: PanelValueTarget): { handlers: number; cells: EventCells } | null;
  };
  /** The code that gives a panel object its default again (DT-184). */
  reinitialize(link: string, node: NodeEmission): Instruction[];
  registerControlReference(linkName: string | null | undefined): number;
  /** The record of the Event Structure the node is in a case of; 0 outside of any (DT-185). */
  eventStructureAround(): number;
  /** Whether some node of the program stops what Run OVI runs (held-resources.ts). */
  stopsRuns: boolean;
  /** The references to OVIs of the module (DT-181): where their table is, a refnum for this node's static one, and that this node opens others. */
  oviReferences: {
    table: number; staticRefnum(ovi: LoadedOvi): number; opensOthers(): void;
    /** That this node reaches the panel of an OVI by the names of its objects (DT-184). */
    reachesPanels(): void;
    /** That this node stops what Run OVI runs (DT-189). */
    stopsRuns(): void;
    /** Of the OVI that makes an asynchronous call: the places where it takes what it is given (DT-182). */
    takesCallAt(places: AsynchronousCallPlaces): void;
    /** Of a Start Asynchronous Call: the OVI that will make its call. */
    asynchronousCall(): AsynchronousCall;
  };
  /** A control of the top-level OVI: its record in the panel's memory. */
  controlRecord?: number;
}

/** A node kind's emitter. */
export type NodeEmitter = (emission: NodeEmission) => Instruction[];

/**
 * A clump (DT-040): a function of the module run by the scheduler, with the clumps it waits for and whether it takes
 * time. `largo`, `locales` and `cuerpo` are read by the assembler.
 */
export interface Clump {
  largo: boolean;
  deps: Set<number>;
  locales: ValueType[];
  cuerpo: Instruction[];
  clone?: CloneData | null;
  /** Whoever calls it does not look whether it parked, so it may not: the compiler refuses one that could (stackless.ts). */
  neverParks?: true;
}

/** A function body with its locals: a clump, or a synchronous subOVI's single one. */
export type FunctionBody = Pick<Clump, "locales" | "cuerpo" | "clone" | "neverParks">;

/** Why an OVI cannot compile: the node or the wire at fault, the OVI it is in when it is a subOVI, and the reason. */
export interface CompileError {
  nodo?: NodeId;
  cable?: string;
  vi?: string;
  motivo: string;
}

/** A node the debugger may stop at (DT-047), by index: its OVI instance, its outputs, and what it is if not a node. */
export interface DebugNode {
  vi: string;
  nodo: NodeId;
  outputs: (PanelData & { port: string; tipo: DataType })[];
  border?: true;
  frame?: string;
  frameIndex?: number;
}

/** An OVI an error source names (spec/04 Rule 21k): its name, and the cell where its caller writes its own index. */
export interface CallChainEntry {
  name: string | null;
  callerCell: number | null;
}

/** An item of a global the module uses (DT-116): its name in the store, and the cell where the runtime writes its slot. */
export interface GlobalItem {
  signature: string;
  globalKey: string;
  item: string;
  slotCell: number;
}

/**
 * What the OVIs compiled into one module share (compiler.ts `newModule`): the data space and its static data, the
 * globals, the subplans the scheduler runs, and what the host needs of each OVI.
 */
export interface ModuleState {
  /** Bytes of the data space already reserved. */
  space: number;
  globales: ValueType[];
  /** String blocks of the static zone, each with the cell that points to it. */
  constantes: { celda: number; bytes: Uint8Array }[];
  /** Scalars of cluster and array constants, written at instantiation. */
  datosFijos: DataSegment[];
  /** The subplans: each the clumps of a subOVI instance that waits. */
  planes: Clump[][];
  /** The nodes that may raise the automatic error dialog, by index. */
  automaticos: NodeId[];
  /** The single clump of each synchronous subOVI instance. */
  directFunctions: FunctionBody[];
  debugNodes: DebugNode[];
  /** Instance key → compiled subOVI instance. */
  instances: Map<string, SubOVIInstance>;
  /** The subOVI instances that serve one call at a time, each with a lock of the scheduler. */
  lockCount: number;
  /** The panel's state block (panel-state.ts), 0 until a Property Node or a control reference links an object. */
  panelState: number;
  /** The panel objects linked, each once. */
  panelObjects: PanelObjectState[];
  /** The state's address of the object each control reference names; a refnum is its index + 1 (DT-072 §2). */
  controlReferences: number[];
  callChain: CallChainEntry[];
  /** The flags of the Feedback Nodes that initialize on the first call, cleared every Run (DT-109). */
  firstCallFlags: number[];
  globalItems: GlobalItem[];
  /** What its nodes can name by a reference (DT-181), and the diagram of the top-level OVI, which is never called. */
  references: OviReferences;
  topLevel: Graph;
  /** The data of each shared-clone OVI (DT-180), and those of the one being compiled now, null when it is not one. */
  clones: CloneData[];
  clone: CloneData | null;
  /** The names of the OVIs compiled into a clone, by the place of their entry in its call chain. */
  cloneNames: Map<number, string>;
  /** Reserves in the data of the OVI being compiled: the module's, or its clone's. */
  bufer: Reserve;
  /** Reserves in the module's data, whatever is being compiled. */
  staticBuffer: Reserve;
  /** Where the host writes 1 while debugging (DT-047). */
  debugFlag: number;
  /** The cells OldVal and NewVal are made in, once a control raises events. */
  eventCells: EventCells | null;
  /** The events of the mouse and the keyboard some structure handles, in the order of the inbox. */
  operatorEvents: OperatorEventEntry[];
  /** Some event locks the panel until its case ends. */
  eventsLockPanel: boolean;
  /** A node needs the I/O process (VISA, files, a library call). */
  usesInstrumentIo?: boolean;
}
