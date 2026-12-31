// The state of one OVI being compiled (compile-ovi.ts `compileOVI`), as types only: this module has no code that runs
// (DT-135). compileOVI makes the state, then each part adds its functions to it (`Object.assign(ovi, createX(ovi))`),
// and the parts call one another through it, when they are called. Each part says what it adds in an interface of its
// own; OviCompilation is all of them, which is what every part is given.

import type { Catalog, ResolvedTypes } from "../model/catalog-shapes.ts";
import type { DiagramNode, Graph, NodeId, Value, Wire } from "../model/graph-shapes.ts";
import type { ArrayType, DataType } from "../model/types.ts";
import type { AsynchronousCall } from "./asynchronous-calls.ts";
import type { CaseStructure } from "./case-structure.ts";
import type { Clump, CompileError, FunctionBody, ModuleState, Reserve } from "./compiler-shapes.ts";
import type { DebugHooks } from "./debug-hooks.ts";
import type { EventStructures } from "./event-structure.ts";
import type { FeedbackNodes } from "./feedback-nodes.ts";
import type { GlobalVariables } from "./global-variables.ts";
import type { LocalVariables } from "./local-variables.ts";
import type { LoopStructures } from "./loop-structures.ts";
import type { NodeEmissionPart } from "./node-emission.ts";
import type { PanelObjectEntry, PanelRegistry } from "./panel-registry.ts";
import type { Sequences } from "./sequences.ts";
import type { SubOVIInstance, SubOVISlot } from "./subovi-calls.ts";
import type { ValueType } from "./wasm-encoder.ts";

/**
 * Where the value of an output is (node-emission.ts `dejar`): the local of the clump that produced it and, when
 * another clump reads it, the cell of the data space it crosses through.
 */
export interface CarriedValue {
  local: number;
  clump: FunctionBody;
  wasmType?: ValueType | null;
  cell?: number;
  storedWhereProduced?: boolean;
}

/** An item of a scope's order: a node's id, or a Flat Sequence's frame as `id#k`. */
export type ScopeItem = string;

/** The state compileOVI makes before its parts add theirs. */
export interface OviState {
  withDecorations: Graph;
  cat: Catalog;
  module: ModuleState;
  /** Null for the top-level OVI; for a subOVI, each connector terminal's slot by its panel object's name. */
  asSubOVI: Map<string, SubOVISlot> | null;
  instanceKey: string;
  chainIndex: number;
  /** The graph compiled: no decorations, each Feedback Node as its two halves. */
  g: Graph;
  /** The types as the graph has them (a path is a path). */
  logicalTypes: ResolvedTypes;
  /** The types as they are laid out in memory (a path as a string's handle). */
  resueltos: ResolvedTypes;
  calls: Map<NodeId, SubOVIInstance>;
  /** What makes the call of each Start Asynchronous Call (DT-182). */
  asynchronousCalls: Map<NodeId, AsynchronousCall>;
  porId: Map<NodeId, DiagramNode>;
  /** The node of `id`, which the graph has. */
  nodeOf(id: NodeId): DiagramNode;
  /** The wire that reaches each input, by `node.port`. */
  llegaA: Map<string, Wire>;
  esEstructura(id: NodeId): boolean;
  /** A Flat Sequence frame's id and index, or null for a node. */
  deMarco(item: ScopeItem): string[] | null;
  esFlat(id: NodeId | undefined): boolean;
  esLargo(id: ScopeItem): boolean;
  marcoEnFlat(node: DiagramNode, sequence: NodeId): number;
  representante(id: NodeId, scope: NodeId | undefined): ScopeItem | undefined;
  raiz(id: NodeId): ScopeItem | undefined;
  conMarcos(items: NodeId[]): { lista: ScopeItem[]; cadenas: [ScopeItem, ScopeItem][] };
  deArriba: { lista: ScopeItem[]; cadenas: [ScopeItem, ScopeItem][] };
  /** The top-level scope in order. */
  arriba: ScopeItem[];
  clumpDe(id: NodeId | undefined): number | undefined;
  nuevaCelda(): number;
  tamMax: number;
  cadena(text: string | Uint8Array): number;
  arrayConstante(type: ArrayType, values: Value): number;
  clusterConstante(type: DataType, value: Value, address?: number | null): number;
  autoErrores: boolean;
  /** Where each output's value is, by `node.port`. */
  valor: Map<string, CarriedValue>;
  controles: PanelObjectEntry[];
  indicadores: PanelObjectEntry[];
  errores: CompileError[];
  constantes: ModuleState["constantes"];
  datosFijos: ModuleState["datosFijos"];
  planes: ModuleState["planes"];
  automaticos: ModuleState["automaticos"];
  bufer: Reserve;
  ids: NodeId[];
  clumpRaiz: Map<ScopeItem, number>;
  clumps: Clump[];
}

/** One OVI being compiled: its state and every part's functions. */
export type OviCompilation = OviState & PanelRegistry & DebugHooks & FeedbackNodes & LocalVariables & GlobalVariables & NodeEmissionPart & LoopStructures & CaseStructure & EventStructures & Sequences;
