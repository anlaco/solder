// Compiles an OVI's diagram into a WebAssembly module (DT-039).
//
// The diagram is split into clumps, as LabVIEW does (DT-040): each node that
// takes time (Wait (ms)…) gets its own, and the instant ones are grouped by the
// time-taking nodes they depend on. Each clump is a function (`c0`, `c1`…), and
// the module's own scheduler (pool-scheduler.ts, DT-063 §9) runs them by
// dataflow: each one once the ones it receives data from have finished, and in
// parallel those that do not depend on each other. Values passed from one clump
// to another travel through cells of the data space, which every thread shares;
// inside a clump, through locals.
//
// The panel is in the shared memory too (panel-memory.ts, DT-063 §10): the
// diagram reads each control from its record and writes each indicator into its
// own, and the host fills the first and walks the second. The module imports
// only the clocks, the dialogs, the debugger and the functions written in
// JavaScript: it touches nothing it is not given.
//
// Types are the ones resolved by core/model/graph.ts, with their coercions:
// each value is converted from the wire's type to the type of the terminal it
// enters, like LabVIEW's coercion dot. Whatever the compiler cannot emit yet is
// returned as an error, with its node; nothing is emitted halfway.

import { joinLibraryCalls } from "./library-calls.ts";
import { HOST_CONTRACT_SECTION, HOST_CONTRACT_VERSION, HOST_IMPORTS } from "./host-imports.ts";
import { CLUMP_TYPE, FIRST_COMPILED_FUNCTION, pagesFor, PARK_PRIMITIVES, RUNTIME_FUNCTIONS, runtimeFunctionIndex, THREAD_GLOBALS } from "./runtime-functions.ts";
import { HEAP_END, MAXIMUM_PAGES, SHARED_MEMORY_IMPORT } from "./memory-map.ts";
import { fullClusterLayout } from "./panel-data.ts";
import { ERROR, VISA_RESOURCE_LAYOUT } from "../model/types.ts";
import { codificar } from "./wasm-encoder.ts";
import { ins } from "./instructions.ts";
import { CELDAS, EXPORTADAS, i32 } from "./linear-memory.ts";
import { makeStackless } from "./stackless.ts";
import { SCHEDULER_EXPORTS } from "./pool-scheduler.ts";
import { schedulerData } from "./scheduler-layout.ts";
import { callChainData } from "./call-chain.ts";
import { NotInACloneError } from "./clone-error.ts";
import { finishClones, relocated, reserveInClone } from "./clone-data.ts";
import { compileOVI } from "./compile-ovi.ts";
import { controlReferenceData, operatedSlots } from "./panel-state.ts";
import { OVI_TABLE_BYTES, finishOviReferences, functionsByPlace, newOviReferences } from "./ovi-targets.ts";
import { panelInboxFunction, panelStartFunction, reservePanelInbox } from "./panel-inbox.ts";
import { panelOutboxFunction, reservePanelOutbox } from "./panel-outbox.ts";
import type { Catalog } from "../model/catalog-shapes.ts";
import type { Graph, NodeId } from "../model/graph-shapes.ts";
import type { FullClusterLayout } from "./panel-data.ts";
import type { Clump, CompileError, ModuleState, Reserve, WasmFunction } from "./compiler-shapes.ts";
import type { InboxEvents, PanelInbox } from "./panel-inbox.ts";
import type { PanelOutbox } from "./panel-outbox.ts";
import type { PanelObjectEntry } from "./panel-registry.ts";
import type { OperatedSlot, PanelObjectState } from "./panel-state.ts";
import type { ReferenceNeeds } from "./ovi-targets.ts";
import { flatPanelValuesBody } from "./flat-panel-values.ts";
import { giveBackBody } from "./held-resources.ts";
import { bringOpened } from "./subovi-calls.ts";
import type { CompiledOVI } from "./subovi-calls.ts";
import type { DataSegment, FunctionType, ModuleTree, ValueType } from "./wasm-encoder.ts";

/** A clump as the host schedules it: the clumps it waits for and whether it takes time. */
export interface PlannedClump {
  deps: number[];
  largo: boolean;
}

/** A compiled OVI, ready to instantiate and run (see compilar). */
export interface CompiledModule {
  bytes: Uint8Array;
  memoryPages: number;
  modulo: ModuleTree;
  controles: PanelObjectEntry[];
  indicadores: PanelObjectEntry[];
  clumps: PlannedClump[];
  planes: PlannedClump[][];
  automaticos: NodeId[];
  disposicionError: FullClusterLayout;
  disposicionVisa: FullClusterLayout;
  usesInstrumentIo: boolean;
  debugFlag: number;
  debugNodes: ModuleState["debugNodes"];
  callChain: ModuleState["callChain"];
  panelState: number;
  panelObjects: ModuleState["panelObjects"];
  panelOutbox: PanelOutbox;
  panelInbox: PanelInbox;
  frames: number[];
  firstCallFlags: number[];
  globalItems: ModuleState["globalItems"];
  /** An Event Structure handles changes of a control: a host merges no two of them (DT-146 §1). */
  handlesEvents: boolean;
  /** The events of the mouse and the keyboard it handles, which a viewer sends as well as the controls' changes. */
  operatorEvents: ModuleState["operatorEvents"];
  /** What a viewer writes of the lists besides their values (DT-186), after the operator's events in the inbox. */
  operatedSlots: OperatedSlot[];
}

/** The OVI compiled into one module, or why it cannot be. */
export type Compilation = CompiledModule | { errores: CompileError[] };

/** The top-level OVI as compileOVI gives it when it compiles. */
type CompiledTopLevel = Exclude<CompiledOVI, { errores: CompileError[] }>;

const TOP_LEVEL_CHAIN_INDEX = 0;

/**
 * Compila un OVI. Devuelve `{ bytes, modulo, controles, indicadores, clumps }`,
 * con los controles y los indicadores en el orden de sus índices y, por cada
 * clump (la función exportada `c<i>`), de cuáles depende y si tarda; o
 * `{ errores }`: los motivos por los que no se puede, cada uno con su nodo si lo
 * tiene. With a catalog from a hierarchy (`conSubOVIs`), its subOVIs are compiled
 * into the same module (DT-045).
 */
export function compilar(g: Graph, cat: Catalog, names: { name?: string; key?: string } = {}): Compilation {
  // Whether every panel object has to be kept is known when all the diagrams have been seen, and it changes what they compile to.
  const once = compiledWith(g, cat, names, { reachesPanels: false, stoppable: null });
  const { reachesPanels, stoppable } = once.needs;
  return reachesPanels || stoppable ? compiledWith(g, cat, names, once.needs).compilation : once.compilation;
}

/** `compilar`, with what the Invoke Nodes need of the other OVIs: their panels kept (DT-184), and runs that can be stopped (DT-189); and what they do need. */
function compiledWith(g: Graph, cat: Catalog, names: { name?: string; key?: string }, needs: ReferenceNeeds): { compilation: Compilation; needs: ReferenceNeeds } {
  const module = newModule(g, needs);
  const compilation = compiledInto(module, g, cat, names);
  const { invokes, stops, named } = module.references;
  return { compilation, needs: { reachesPanels: invokes, stoppable: stops ? named : null } };
}

function compiledInto(module: ModuleState, g: Graph, cat: Catalog, { name, key }: { name?: string; key?: string }): Compilation {
  module.references.table = module.staticBuffer(OVI_TABLE_BYTES, 4);
  if (key !== undefined) module.references.known.set(key, { key, g, cat });
  module.callChain.push({ name: name ?? null, callerCell: null });
  bringOpened(g, cat, module);
  try {
    const vi = compileOVI(g, cat, module, null, "", TOP_LEVEL_CHAIN_INDEX);
    if (vi.errores !== undefined) return { errores: vi.errores };
    const references = finishOviReferences(module, compileOVI);
    if (references && "errores" in references) return { errores: references.errores };
    references?.write(vi.clumps.length + module.planes.flat().length);
    return assemble(module, vi);
  } catch (error) {
    if (!(error instanceof NotInACloneError)) throw error;
    return { errores: [{ motivo: `An OVI with shared-clone reentrancy has something that does not run in a clone yet (DT-180): ${error.message}.` }] };
  }
}

/**
 * The function that reserves `bytes` of the module's data space (DT-042), aligned to `alignment`, and gives their
 * address: one buffer each; the constants go elsewhere, in the static zone.
 */
function dataSpaceReserver(module: Pick<ModuleState, "space">): Reserve {
  return (bytes, alignment = 8) => {
    module.space = (module.space + alignment - 1) & ~(alignment - 1);
    const address = CELDAS + module.space;
    module.space += bytes;
    return address;
  };
}

/**
 * What the OVIs of one module share: the data space and its static data, the
 * globals, the subplans run by the host, the nodes that may raise the automatic
 * error dialog and the functions of synchronous subOVIs, called directly.
 */
function newModule(topLevel: Graph, needs: ReferenceNeeds): ModuleState {
  const state: Omit<ModuleState, "bufer" | "staticBuffer" | "debugFlag"> = {
    topLevel, references: newOviReferences(needs), space: 0, // DT-181; bytes of the data space already reserved
    globales: [],
    constantes: [], // { celda, bytes }
    datosFijos: [], // { desde, bytes }: escalares de las constantes de cluster
    planes: [], // los subplanes: por cada uno, sus clumps
    automaticos: [], // los nodos que pueden sacar el diálogo, por índice
    directFunctions: [], // the single clump of each synchronous subOVI instance
    debugNodes: [], // DT-047: the nodes that report to the debugger, by index: { vi, nodo, outputs }
    instances: new Map(), // instance key → compiled subOVI instance
    lockCount: 0, // the subOVI instances that serve one call at a time, each with a lock of the scheduler
    panelState: 0, // DT-143: the panel's state block, reserved when the first panel object is linked
    panelObjects: [], // DT-143: the panel objects the Property Nodes and the control references link
    controlReferences: [], // DT-072 §2: the state of the object each control reference names; a refnum is its index + 1
    // The OVIs an error source names (spec/04 Rule 21k): by chain index, the OVI's name and the cell
    // where each call to it writes the chain index of its caller; the top-level OVI has no cell.
    callChain: [],
    firstCallFlags: [], // the words that say whether a node was called in this Run (Feedback Nodes, DT-109; Is Value Changed), cleared every Run
    eventCells: null, eventsLockPanel: false, operatorEvents: [], // DT-146
    clones: [], clone: null, cloneNames: new Map(), globalItems: [], // DT-180; DT-116: each item of a global the module uses, with the cell where the runtime writes its slot
  };
  const staticBuffer = dataSpaceReserver(state);
  const bufer: Reserve = (bytes, alignment = 8) => (module.clone ? reserveInClone(module.clone, bytes, alignment) : staticBuffer(bytes, alignment));
  // DT-047: the host writes 1 here while debugging; the hooks read it after each node. Reserved on the same object, so
  // the data space it takes is the module's.
  const module: ModuleState = Object.assign(state, { bufer, staticBuffer, debugFlag: 0 });
  module.debugFlag = staticBuffer(4, 4);
  return module;
}

/**
 * What a Run needs of a compiled OVI, to send it to a worker: everything but the module's tree.
 * Only the tree is left out, so a field the runtime reads is never lost on the way (the call
 * chain of an error source was, once; the parked frames must go too, DT-063 §8).
 */
export const runnableOVI = ({ modulo: _moduleTree, ...runnable }: CompiledModule): Omit<CompiledModule, "modulo"> => runnable;

/**
 * The function that writes the module's data. The memory is the host's, shared by every thread of the Run, so the data
 * is passive and this function writes it, once per Run, before any clump (DT-063 §1).
 */
const initializeFunction = (datos: DataSegment[]): WasmFunction => ({
  params: [],
  results: [],
  locales: [],
  cuerpo: datos.flatMap(({ desde, bytes }, segment) => [ins("i32.const", desde), ins("i32.const", 0), ins("i32.const", bytes.length), ins("memory.init", segment)]),
});

/** The module's table of function types, `types`, and `typeIndex(params, results)`, which adds a type the first time. */
function functionTypeTable(): { types: FunctionType[]; typeIndex(params: ValueType[], results: ValueType[]): number } {
  const types: FunctionType[] = [];
  const typeIndex = (params: ValueType[], results: ValueType[]) => {
    const key = JSON.stringify([params, results]);
    const index = types.findIndex((type) => JSON.stringify([type.params, type.results]) === key);
    return index >= 0 ? index : types.push({ params, results }) - 1;
  };
  return { types, typeIndex };
}

/** The module with the top-level OVI `vi`, its subOVIs, the memory functions and the scheduler, ready to instantiate. */
/**
 * The panel's outbox, filled by the module and read by the host in one go, and its inbox, filled by the host and applied
 * by the module (DT-126 §6, DT-127), reserved with `reserve(bytes, alignment)`: `{ outbox, inbox }` for the host and
 * their exported functions.
 */
function panelInOutboxes(indicadores: PanelObjectEntry[], controles: PanelObjectEntry[], panel: { state: number; objects: PanelObjectState[] }, events: InboxEvents, reserve: Reserve) {
  const outbox = reservePanelOutbox(indicadores, controles, reserve, events.lockPanel);
  const inbox = reservePanelInbox(reserve);
  return { outbox, inbox, functions: [panelOutboxFunction(indicadores, controles, panel, outbox), panelInboxFunction(controles, inbox, events, { slots: operatedSlots(panel.objects), state: panel.state }), panelStartFunction(indicadores, inbox)] };
}

/** The static zone, from `start` behind the data space: each constant's block and the cell that points to it; and its end. */
function placeConstants(constants: ModuleState["constantes"], start: number): { data: DataSegment[]; end: number } {
  const data: DataSegment[] = [];
  let free = start;
  for (const { celda, bytes } of constants) {
    data.push({ desde: free, bytes }, { desde: celda, bytes: i32(free) });
    free = (free + bytes.length + 3) & ~3;
  }
  return { data, end: free };
}

/** Whether a function is the module's own, whose calls to the library are still to be resolved. */
const isOwn = (f: WasmFunction): boolean => !(RUNTIME_FUNCTIONS as WasmFunction[]).includes(f);

/** The functions every module has, with the bodies that are the module's own: what gives back what a clump held, when the program can stop a run (DT-189), and what moves the Values of arrays and clusters. */
function runtimeFunctionsOf({ references, eventCells, panelObjects }: ModuleState): WasmFunction[] {
  const own = new Map<string, Partial<WasmFunction> | null>([
    ["give_back_held", references.stoppable ? { cuerpo: giveBackBody({ hasEvents: eventCells !== null }) } : null],
    ["move_flat_panel_value", flatPanelValuesBody(panelObjects)],
  ]);
  return RUNTIME_FUNCTIONS.map((f) => { const body = own.get(f.nombre); return body ? { ...f, ...body } : f; });
}

function assemble(module: ModuleState, vi: CompiledTopLevel): CompiledModule {
  const { clumps, controles, indicadores } = vi;
  const { globales, constantes, datosFijos, planes, automaticos, directFunctions } = module;

  const { types: tiposF, typeIndex: tipo } = functionTypeTable();
  if (tipo([], []) !== CLUMP_TYPE) throw new Error("The type of a clump must be the module's first.");
  if (globales.length) throw new Error("The globals of a module are only its threads'.");
  globales.push(...Object.keys(THREAD_GLOBALS).map((): ValueType => "i32"));
  // Every clump that may park saves its state and returns instead (DT-063 §8): its frame is in the
  // data space, so it is reserved before the static zone is placed behind it.
  const bodies: WasmFunction[] = [...directFunctions, ...clumps, ...planes.flat()].map((k) => ({ params: [], results: [], locales: k.locales, cuerpo: relocated(k, THREAD_GLOBALS.dataBase), clone: k.clone, neverParks: k.neverParks }));
  const allFunctions: WasmFunction[] = [...runtimeFunctionsOf(module), ...bodies];
  const panelBoxes = panelInOutboxes(indicadores, controles, { state: module.panelState, objects: module.panelObjects }, { cells: module.eventCells, lockPanel: module.eventsLockPanel, operatorEvents: module.operatorEvents }, module.bufer);
  // The runtime library's functions the OVI calls go after its own (DT-121); the panel's inbox raises events through it.
  const library = joinLibraryCalls([...allFunctions.filter(isOwn), ...panelBoxes.functions], { firstIndex: HOST_IMPORTS.length + allFunctions.length, globals: globales, typeIndex: tipo });
  const { functions: stackless, frames } = makeStackless(allFunctions, {
    importCount: HOST_IMPORTS.length,
    parkPrimitives: PARK_PRIMITIVES,
    typeOfCall: (index) => (index < HOST_IMPORTS.length ? HOST_IMPORTS[index] : (allFunctions[index - HOST_IMPORTS.length] ?? library.typeAt(index))),
    allocateFrame: (bytes, clone) => (clone ? reserveInClone(clone, bytes, 8) : module.staticBuffer(bytes, 8)),
    dataBaseGlobal: THREAD_GLOBALS.dataBase,
    parkingGlobal: THREAD_GLOBALS.parking, rewindingGlobal: THREAD_GLOBALS.rewinding, resumeValueGlobal: THREAD_GLOBALS.resumeValue,
    debugFlagAddress: module.debugFlag,
  });
  // The scheduler's tables (DT-063 §9): every clump by id —the top-level OVI's, then each plan's— with
  // its group and the clumps it waits for; group 0 is the top-level OVI, group p + 1 is plan p.
  const groups = [clumps, ...planes];
  let firstOfGroup = 0;
  const schedulerGroups = groups.map((members) => {
    const group = { first: firstOfGroup, count: members.length };
    firstOfGroup += members.length;
    return group;
  });
  const schedulerClumps = groups.flatMap((members, group) => members.map((k) => ({ group, deps: [...k.deps].map((index) => schedulerGroups[group].first + index) })));
  const callChain = callChainData(module.callChain, (bytes) => module.bufer(bytes, 4));
  const controlReferences = controlReferenceData(module.panelState, module.controlReferences, module.bufer);
  const schedulerTables = schedulerData({ clumps: schedulerClumps, groups: schedulerGroups, lockCount: module.lockCount, callChainTable: callChain.address, panelState: module.panelState, reserve: (bytes) => module.bufer(bytes, 8) });
  const clones = finishClones(module, frames);
  const { data: constantData, end: staticEnd } = placeConstants(constantes, CELDAS + ((module.space + 7) & ~7));
  const datos: DataSegment[] = [...clones.withClones([...constantData, ...datosFijos]), ...schedulerTables, callChain.data, ...controlReferences, ...library.data];
  const heapStart = (staticEnd + 7) & ~7; // the heap goes behind the static zone
  datos.push({ desde: HEAP_END, bytes: i32(heapStart) });
  const firstClumpFunction = FIRST_COMPILED_FUNCTION + directFunctions.length;
  const initialize = initializeFunction(datos);
  const afterLibrary = HOST_IMPORTS.length + stackless.length + library.functions.length;
  const modulo: ModuleTree = {
    tipos: tiposF,
    importaciones: HOST_IMPORTS.map((im) => ({ modulo: im.modulo, nombre: im.nombre, tipo: tipo(im.params, im.results) })),
    funciones: [...stackless, ...library.functions, initialize, ...panelBoxes.functions].map((f) => ({ tipo: tipo(f.params, f.results), locales: f.locales, cuerpo: f.cuerpo, rawBody: f.rawBody })),
    globales,
    globalesExportadas: [{ nombre: "parking", global: THREAD_GLOBALS.parking }, { nombre: "resumeValue", global: THREAD_GLOBALS.resumeValue }],
    // The host contract's version, as a little-endian u32, which every host checks before running the module (DT-126 §4).
    seccionesPropias: [{ nombre: HOST_CONTRACT_SECTION, bytes: i32(HOST_CONTRACT_VERSION) }],
    // call_indirect reaches clump `id` at position `id`, and behind them the functions a reference calls.
    tabla: [...schedulerClumps.map((_, id) => firstClumpFunction + id), ...functionsByPlace(module)], libraryTable: library.table,
    memoria: { paginas: pagesFor(heapStart), maximo: MAXIMUM_PAGES, compartida: true, importada: SHARED_MEMORY_IMPORT },
    datos,
    datosPasivos: true,
    exportaciones: [
      { nombre: "initialize", funcion: afterLibrary },
      ...panelBoxes.functions.map((box, index) => ({ nombre: box.nombre, funcion: afterLibrary + 1 + index })),
      ...[...EXPORTADAS, ...SCHEDULER_EXPORTS].map((nombre) => ({ nombre, funcion: runtimeFunctionIndex(nombre) })),
      ...[...clumps.map((_, i) => `c${i}`), ...planes.flatMap((sub, p) => sub.map((_, i) => `p${p}c${i}`))].map((nombre, i) => ({ nombre, funcion: firstClumpFunction + i })),
    ],
  };
  const plan = (lista: Clump[]): PlannedClump[] => lista.map((k) => ({ deps: [...k.deps], largo: k.largo }));
  return { bytes: codificar(modulo), memoryPages: pagesFor(heapStart), modulo, controles, indicadores, clumps: plan(clumps), planes: planes.map(plan), automaticos, disposicionError: fullClusterLayout(ERROR), disposicionVisa: fullClusterLayout(VISA_RESOURCE_LAYOUT), usesInstrumentIo: !!module.usesInstrumentIo, debugFlag: module.debugFlag, debugNodes: module.debugNodes, callChain: module.callChain, panelState: module.panelState, panelObjects: module.panelObjects, panelOutbox: panelBoxes.outbox, panelInbox: panelBoxes.inbox, frames: clones.frames, firstCallFlags: clones.firstCallFlags, handlesEvents: module.eventCells !== null, operatorEvents: module.operatorEvents, operatedSlots: operatedSlots(module.panelObjects), globalItems: module.globalItems.map(({ globalKey, item, signature, slotCell }) => ({ globalKey, item, signature, slotCell })) };
}
