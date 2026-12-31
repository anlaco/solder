// The data of a shared-clone reentrant OVI (DT-180). Every other OVI has its data at fixed addresses of the module; one that
// may be inside several calls at once, or inside itself, has a copy of them for each: a clone. What it compiles is the
// same: the addresses its emitters get are places of its clone, numbers from CLONE_ORIGIN on that no address of memory
// reaches, and `relocated` turns each into the base of the clone that is running plus its offset.
//
// A clone's data hold all that belongs to a call: the slots of its connector, its cells and buffers, the frames of its
// clumps, and the instances of the preallocated-clone OVIs it calls. Constants stay in the module, one for all.

import { CELL_BYTES, CLONE_CLASS, CLONE_CLASS_BYTES } from "./clone-functions.ts";
import { NotInACloneError } from "./clone-error.ts";
import { ins } from "./instructions.ts";
import { groupOfPlan } from "./scheduler-layout.ts";
import type { FunctionBody, ModuleState, Temporal } from "./compiler-shapes.ts";
import type { DataSegment, Instruction } from "./wasm-encoder.ts";

/** Where the places of the first shared-clone OVI begin: over what 32 bits hold, so that none passes for an address or a constant. */
const CLONE_ORIGIN = 2 ** 40;
/** From one shared-clone OVI's places to the next one's. */
const CLONE_SPAN = 2 ** 33;

/** The data of one shared-clone OVI, as they are reserved. */
export interface CloneData {
  origin: number;
  space: number;
  /** The address of what the module's functions know of it (clone-functions.ts, CLONE_CLASS). */
  classAddress: number;
  /** The plans that run on its data, each with the place where a clone keeps the group it made for it. */
  plans: { plan: number; cell: number }[];
  /** The places of the words that are 0 at the start of every Run. */
  cleared: number[];
  /** Forgets what one use of a clone leaves for the next, its uninitialized registers': a reference's clone begins with none (DT-181). */
  renewal: FunctionBody;
}

export const isClonePlace = (address: number): boolean => address >= CLONE_ORIGIN;

/** The data of one more shared-clone OVI of `module`. */
export function newCloneData(module: ModuleState): CloneData {
  const clone: CloneData = { origin: CLONE_ORIGIN + module.clones.length * CLONE_SPAN, space: 0, classAddress: module.staticBuffer(CLONE_CLASS_BYTES), plans: [], cleared: [], renewal: { locales: [], cuerpo: [] } };
  module.clones.push(clone);
  return clone;
}

/** Reserves `bytes` in the clone's data and gives their place. */
export function reserveInClone(clone: CloneData, bytes: number, alignment: number): number {
  const offset = Math.ceil(clone.space / alignment) * alignment;
  clone.space = offset + bytes;
  return clone.origin + offset;
}

/** Adds to what makes a used clone new the instructions `emit` gives, with the means to reserve their locals; nothing when no clone is being compiled. */
export function renewedWith({ clone }: ModuleState, emit: (temporal: Temporal) => Instruction[]): void {
  if (!clone) return;
  const { renewal } = clone;
  renewal.cuerpo.push(...emit((type) => renewal.locales.push(type) - 1));
}

/** The instructions that leave the group of `plan`: the module's own, or the one the running clone has for it. */
export function groupReference(module: ModuleState, plan: number): Instruction[] {
  if (!module.clone) return [ins("i32.const", groupOfPlan(plan))];
  return [ins("i32.const", planCell(module.clone, plan)), ins("i32.load")];
}

/** The place where a clone keeps the group of `plan`. */
export function planCell(clone: CloneData, plan: number): number {
  const known = clone.plans.find((entry) => entry.plan === plan);
  if (known) return known.cell;
  const cell = reserveInClone(clone, CELL_BYTES, CELL_BYTES);
  clone.plans.push({ plan, cell });
  return cell;
}

/**
 * Marks the functions compiled since there were `plans` plans and `direct` direct functions, and not marked, as the clone's, or as the
 * module's own for null: an OVI that is not reentrant may be compiled while a clone that calls it is, and its frames are not in that clone.
 */
export function claimFunctions(module: ModuleState, clone: CloneData | null, { plans, direct }: { plans: number; direct: number }): void {
  for (const body of [...module.planes.slice(plans).flat(), ...module.directFunctions.slice(direct)]) if (body.clone === undefined) body.clone = clone;
}

/** The body of a function with each place of its clone as the running clone's base plus an offset. */
export function relocated({ cuerpo, clone }: FunctionBody, dataBaseGlobal: number): Instruction[] {
  if (!clone) return cuerpo;
  return cuerpo.flatMap((instruction) => {
    const { op, arg } = instruction;
    if (op !== "i32.const" || typeof arg !== "number" || !isClonePlace(arg)) return [instruction];
    return [ins("global.get", dataBaseGlobal), ins("i32.const", offsetIn(clone, arg)), ins("i32.add")];
  });
}

/** The offset of `place` in the clone's data. */
export function offsetIn(clone: CloneData, place: number): number {
  const offset = place - clone.origin;
  if (offset < 0 || offset >= CLONE_SPAN) throw new NotInACloneError("a function names the data of another OVI's clone");
  return offset;
}

const words = (values: number[]): Uint8Array => new Uint8Array(new Int32Array(values).buffer);

/** The shared-clone OVI in whose data `place` is. */
export function cloneOf(module: ModuleState, place: number): CloneData {
  const clone = module.clones.find(({ origin }) => place >= origin && place < origin + CLONE_SPAN);
  if (!clone) throw new NotInACloneError("a place of no clone");
  return clone;
}

/**
 * Reserves in the module what its functions read of each shared-clone OVI, once every function has its places, and gives
 * for each the function that writes it: the picture its new clones are copied from is what the module's data (`segments`)
 * put in the clone's places, over zeros.
 */
function reserveCloneClasses(module: ModuleState): ((segments: DataSegment[]) => DataSegment[])[] {
  return module.clones.map((clone) => {
    const lists = words([...clone.cleared.map((place) => offsetIn(clone, place)), ...clone.plans.flatMap(({ plan, cell }) => [plan, offsetIn(clone, cell)])]);
    const [pictureAddress, listsAddress] = [module.staticBuffer(clone.space), module.staticBuffer(lists.length)];
    const fields: Record<keyof typeof CLONE_CLASS, number> = {
      lock: 0, free: 0, all: 0, generation: 0, bytes: clone.space, picture: pictureAddress,
      clearedOffsets: listsAddress, clearedCount: clone.cleared.length, plans: listsAddress + clone.cleared.length * CELL_BYTES, planCount: clone.plans.length,
    };
    const record = new Int32Array(CLONE_CLASS_BYTES / CELL_BYTES);
    for (const [field, value] of Object.entries(fields)) record[CLONE_CLASS[field as keyof typeof CLONE_CLASS] / CELL_BYTES] = value;
    return (segments) => {
      const picture = new Uint8Array(clone.space);
      for (const { desde, bytes } of segments) if (isClonePlace(desde) && cloneOf(module, desde) === clone) picture.set(bytes, desde - clone.origin);
      return [{ desde: clone.classAddress, bytes: new Uint8Array(record.buffer) }, { desde: pictureAddress, bytes: picture }, { desde: listsAddress, bytes: lists }];
    };
  });
}

/**
 * The clones once every function has its places. What starts every Run at 0 in a clone is cleared when the clone is first
 * taken in it, and the host clears the rest: `frames` and `firstCallFlags`. `withClones(segments)` gives the module's data
 * with what is in the places of a clone moved to the picture its clones are copied from.
 */
export function finishClones(module: ModuleState, frames: number[]): { frames: number[]; firstCallFlags: number[]; withClones(segments: DataSegment[]): DataSegment[] } {
  for (const place of [...frames, ...module.firstCallFlags].filter(isClonePlace)) cloneOf(module, place).cleared.push(place);
  const classes = reserveCloneClasses(module);
  const inModule = (places: number[]) => places.filter((place) => !isClonePlace(place));
  return {
    frames: inModule(frames), firstCallFlags: inModule(module.firstCallFlags),
    withClones: (segments) => [...segments.filter(({ desde }) => !isClonePlace(desde)), ...classes.flatMap((written) => written(segments))],
  };
}
