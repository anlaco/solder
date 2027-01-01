// The OVIs of a program that a reference can name (DT-181), and the Static OVI References. The runtime library finds a refnum's
// target by the table written here (native/solder-library/src/ovi_references.rs), and Call By Reference calls what the target says,
// not knowing which OVI it is: where each terminal of its connector is, and the places in the module's table of what runs it.
//
// The table is of the whole program, so it is written when every OVI has been compiled; the nodes only have its address.

import { FIRST_COMPILED_FUNCTION } from "./runtime-functions.ts";
import { compiledInstance } from "./subovi-calls.ts";
import { elementTypeId } from "./nodes/synchronization-emission.ts";
import { connectorPorts } from "../model/graph.ts";
import { hasClonePerReference, strictOviReference } from "../model/ovi-references.ts";
import { SHARED_CLONE } from "../model/recursion.ts";
import { offsetIn, planCell } from "./clone-data.ts";
import { bloqueCadena, i32 } from "./linear-memory.ts";
import { groupOfPlan } from "./scheduler-layout.ts";
import type { LoadedOvi } from "../model/catalog-shapes.ts";
import type { CompileError, ModuleState } from "./compiler-shapes.ts";
import type { CompileCallee, SubOVIInstance } from "./subovi-calls.ts";

const WORD_BYTES = 4;

/** What the program's nodes know of the references of a module: where its table is, and the OVIs and constants it will hold. */
export interface OviReferences {
  table: number;
  /** Every OVI that something of the program calls or refers to, by its key: Open OVI Reference finds them all. */
  known: Map<string, LoadedOvi>;
  /** Some node opens references by path or name, so all that is known is a target; without one, only what a static reference names. */
  opens: boolean;
  /** Some Invoke Node reaches the controls and indicators of an OVI by name (DT-184): known once compiled, and then it is compiled again with them kept. */
  invokes: boolean;
  reachesPanels: boolean;
  /** Some Invoke Node stops a run (DT-189): known once compiled, and then it is compiled again with `stoppable`, the OVIs that can be run, by key; null in a program that stops none. */
  stops: boolean;
  stoppable: ReadonlySet<string> | null;
  /** The OVIs that a reference names, by key, once they are compiled. */
  named: Set<string>;
  /** The OVI of each Static OVI Reference, in the order of their refnums. */
  statics: LoadedOvi[];
  /** Where a clone of the OVI that makes each kind of asynchronous call takes what it is given, by that OVI's key (asynchronous-calls.ts). */
  asynchronousCalls: Map<string, AsynchronousCallPlaces>;
}

/** The places, in the clone that makes an asynchronous call, of the reference it is made by and of each wired input of the connector. */
export interface AsynchronousCallPlaces {
  reference: number;
  inputs: number[];
}

/** The library's Table, Target and Reference (ovi_references.rs), by word. */
const TABLE_WORDS = 5;
const REFERENCE_WORDS = 18;
/** A target's words: the first seven and the last six are the library's, the rest the calling node's (nodes/ovi-references.ts). */
export const TARGET = {
  signature: 0, cloneClass: 4, lock: 8, chainEntry: 12, name: 16, path: 20, sharesClones: 24,
  callerCell: 28, slots: 32, direct: 36, group: 40, inputDefaults: 44, freshClone: 48, ownGroup: 52,
  objects: 56, objectCount: 60, values: 64, panelValues: 68, isCalled: 72, running: 76,
};
const TARGET_BYTES = 80;
/** One of its objects, for the library: the cells of its name and of the bytes of its type. */
const OBJECT_WORDS = 2;
/** The words of a `Reference` the node reads. */
export const REFERENCE = { target: 0, lock: 4, startedLock: 8, holdsRun: 16 };
/** Of a reference whose calls take no lock. */
export const NO_LOCK = -1;
/** A place of the table of functions that is of none. */
export const NO_FUNCTION = -1;

const STATIC_NUMBER_SHIFT = 16;
/** The place of the top-level OVI in the call chain: it is running as long as the program is. */
const TOP_LEVEL_CHAIN_INDEX = 0;

/** What the nodes of the program ask of how every OVI is compiled, known when all have been seen. */
export type ReferenceNeeds = Pick<OviReferences, "reachesPanels" | "stoppable">;

/** Those of a new module; its table is reserved once it has its data space. */
export const newOviReferences = ({ reachesPanels, stoppable }: ReferenceNeeds): OviReferences => ({ invokes: false, reachesPanels, stops: false, stoppable, named: new Set(), table: 0, known: new Map(), opens: false, statics: [], asynchronousCalls: new Map() });
export const OVI_TABLE_BYTES = TABLE_WORDS * WORD_BYTES;

/** The refnum of one more Static OVI Reference, to `ovi`: its number over the bits that the refnums of those opened use for their slot. */
export function staticRefnum(module: ModuleState, ovi: LoadedOvi): number {
  return module.references.statics.push(ovi) << STATIC_NUMBER_SHIFT;
}

/** The number that tells one connector from another: only equality matters. */
export const connectorSignature = (type: Parameters<typeof elementTypeId>[0]): number => elementTypeId(type);

/** An OVI and the instance that a reference to it calls; the top-level OVI has none when it is not reentrant: it is running, so it cannot be called. */
interface CompiledTarget {
  ovi: LoadedOvi;
  instance: SubOVIInstance | null;
}

/** Compiles every OVI a reference can name, those that they bring in too; or why one cannot be. */
function compileTargets(module: ModuleState, compileCallee: CompileCallee): CompiledTarget[] | Extract<ReturnType<typeof compiledInstance>, { errores: unknown }> {
  const { references } = module;
  const compiled = new Map<string, CompiledTarget>();
  const pending = (): LoadedOvi | undefined => [...references.statics, ...(references.opens ? references.known.values() : [])].find((ovi) => !compiled.has(ovi.key ?? ""));
  for (let ovi = pending(); ovi; ovi = pending()) {
    const isRunning = ovi.g === module.topLevel && !hasClonePerReference(ovi);
    const instance = isRunning ? null : compiledInstance(ovi, null, module, compileCallee);
    if (instance && "errores" in instance) return instance;
    compiled.set(ovi.key ?? "", { ovi, instance });
  }
  references.named = new Set(compiled.keys());
  return [...compiled.values()];
}

/** The words of an OVI's target. `clumpCount` is how many places of the module's table are the clumps', before its direct functions. */
function targetWords(module: ModuleState, { ovi, instance }: CompiledTarget, text: (text: string | Uint8Array) => number): (clumpCount: number) => Record<keyof typeof TARGET, number> {
  const ports = connectorPorts(ovi);
  const names = { signature: connectorSignature(strictOviReference(ports)), name: text((ovi.key ?? "").split(/[\\/]/).pop() ?? ""), path: text(ovi.key ?? ""), sharesClones: ovi.g.vi?.execution?.reentrancy === SHARED_CLONE ? 1 : 0 };
  const none = { cloneClass: 0, lock: 0, chainEntry: TOP_LEVEL_CHAIN_INDEX, callerCell: 0, slots: 0, direct: NO_FUNCTION, group: 0, inputDefaults: NO_FUNCTION, freshClone: NO_FUNCTION, ownGroup: 0, objects: 0, objectCount: 0, values: 0, panelValues: NO_FUNCTION, isCalled: 0, running: 0 };
  if (!instance) return () => ({ ...names, ...none });
  const { clone } = instance;
  const place = (address: number): number => (clone ? offsetIn(clone, address) : address);
  const slots = module.staticBuffer((ports.in.length + ports.out.length) * WORD_BYTES, WORD_BYTES);
  [...ports.in, ...ports.out].forEach((port, index) => module.datosFijos.push({ desde: slots + index * WORD_BYTES, bytes: i32(place(instance.slots.get(port.name)!.address)) }));
  const [inputDefaults, freshClone, panelValues] = [instance.inputDefaults(), instance.freshClone(), instance.panelValues()];
  const objects = module.staticBuffer(instance.named.length * OBJECT_WORDS * WORD_BYTES, WORD_BYTES);
  instance.named.flatMap(({ name, typeBytes }) => [text(name), text(typeBytes)]).forEach((cell, index) => module.datosFijos.push({ desde: objects + index * WORD_BYTES, bytes: i32(cell) }));
  const inTable = (clumpCount: number, direct: number | null): number => (direct === null ? NO_FUNCTION : clumpCount + direct);
  // The group is read from a place in both cases: the clone's for this plan, or the target's own word.
  const group = clone && instance.plan !== null ? place(planCell(clone, instance.plan)) : null;
  return (clumpCount) => ({
    ...names, cloneClass: clone?.classAddress ?? 0, lock: instance.lock ?? 0, chainEntry: place(instance.chainIndex), callerCell: place(instance.callerCell), slots,
    direct: inTable(clumpCount, instance.direct), group: group ?? OWN_GROUP, inputDefaults: inTable(clumpCount, inputDefaults), freshClone: inTable(clumpCount, freshClone),
    ownGroup: instance.plan === null ? 0 : groupOfPlan(instance.plan),
    objects, objectCount: instance.named.length, values: instance.values === null ? 0 : place(instance.values), panelValues: inTable(clumpCount, panelValues), isCalled: instance.isCalled ? 1 : 0, running: 0,
  });
}

/** Stands for the address of the target's own word `ownGroup`, until it has one. */
const OWN_GROUP = -1;

/**
 * Compiles what the references of the module can name and reserves its table; `write(clumpCount)` puts it in the module's data when every
 * function has its place. Null when no node of the program has to do with references.
 */
export function finishOviReferences(module: ModuleState, compileCallee: CompileCallee): { errores: ReturnType<typeof errorsOf> } | { write(clumpCount: number): void } | null {
  const { references } = module;
  if (!references.opens && references.statics.length === 0) return null;
  const compiled = compileTargets(module, compileCallee);
  if ("errores" in compiled) return { errores: errorsOf(compiled) };
  const text = (value: string | Uint8Array): number => {
    const cell = module.staticBuffer(WORD_BYTES, WORD_BYTES);
    module.constantes.push({ celda: cell, bytes: bloqueCadena(value) });
    return cell;
  };
  const targets = module.staticBuffer(compiled.length * TARGET_BYTES, WORD_BYTES);
  const statics = module.staticBuffer(references.statics.length * REFERENCE_WORDS * WORD_BYTES, 8);
  const words = compiled.map((target) => targetWords(module, target, text));
  const word = (address: number, value: number) => module.datosFijos.push({ desde: address, bytes: i32(value) });
  [targets, TARGET_BYTES, compiled.length, statics, references.statics.length].forEach((value, index) => word(references.table + index * WORD_BYTES, value));
  const targetOf = (ovi: LoadedOvi): number => targets + TARGET_BYTES * compiled.findIndex((target) => target.ovi.key === ovi.key);
  references.statics.forEach((ovi, index) => word(statics + index * REFERENCE_WORDS * WORD_BYTES + REFERENCE.target, targetOf(ovi)));
  return {
    write: (clumpCount) => words.forEach((of, index) => {
      const address = targets + index * TARGET_BYTES;
      for (const [field, value] of Object.entries(of(clumpCount))) word(address + TARGET[field as keyof typeof TARGET], value === OWN_GROUP && field === "group" ? address + TARGET.ownGroup : value);
    }),
  };
}

const errorsOf = ({ errores }: { errores: CompileError[] }) => errores;

/** The functions of the module that its table has after the clumps: those a target names by place. */
export const functionsByPlace = (module: ModuleState): number[] => (module.references.opens || module.references.statics.length ? module.directFunctions.map((_, index) => FIRST_COMPILED_FUNCTION + index) : []);
