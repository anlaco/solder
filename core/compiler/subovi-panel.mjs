// The panel objects of a subOVI that Local Variables reach (DT-111 §3): the value their terminal and their locals share,
// kept in the instance's data space. A connector object keeps it in its slot, where the caller writes its input and
// reads its output; any other one in a place of its own, which starts at the object's default and keeps its value from
// one call to the next (LabVIEW's "Clear indicators when called" is off by default). Two clumps of one call may reach
// it at once on the pool, so a scalar is one atomic load or store and a string, array or cluster is copied under a
// reader-writer lock: a read never hands on the place itself, which a later write would change under it.

import { esCluster } from "../model/types.mjs";
import { READ_WRITE_LOCK_BYTES } from "./linear-memory.mjs";
import { ins } from "./instructions.mjs";
import { atomicLoad, atomicStore, copyValueTo, isByReference } from "./memory-ops.mjs";
import { callMemory } from "./runtime-functions.mjs";
import { defaultValueCode } from "./subovi-calls.mjs";
import { scalarBytes } from "./constants.mjs";
import { clusterLayout, wasmTypeOf } from "./wasm-types.mjs";

/** A scalar's place: 8 bytes, aligned for its atomic access. */
const SCALAR_BYTES = 8;
/** A string's or an array's place is a cell, which holds its handle. */
const CELL_BYTES = 4;
const INITIALIZED_FLAG_BYTES = 4;

export function createSubOVIPanel({ bufer, datosFijos }) {
  const places = new Map();

  /**
   * The storage of panel object `object` of type `type`: its connector `slot` when it has one, or a place of its own
   * with a flag that says whether it holds its default yet. A string, array or cluster has a lock too.
   */
  function storageOf(object, type, slot) {
    if (places.has(object.id)) return places.get(object.id);
    const byReference = isByReference(type);
    const ownBytes = esCluster(type) ? clusterLayout(type).tam : byReference ? CELL_BYTES : SCALAR_BYTES;
    const storage = {
      object, type,
      address: slot ? slot.address : bufer(ownBytes, SCALAR_BYTES),
      lock: byReference ? bufer(READ_WRITE_LOCK_BYTES, SCALAR_BYTES) : null,
      // A scalar starts at its default as the module's data (no write at run time, so none can race a local's write);
      // a string, array or cluster needs its blocks made, which its first access does under the lock.
      initialized: slot || !byReference ? null : bufer(INITIALIZED_FLAG_BYTES, INITIALIZED_FLAG_BYTES),
    };
    if (!slot && !byReference) datosFijos.push({ desde: storage.address, bytes: scalarBytes(type, object.config?.value) });
    places.set(object.id, storage);
    return storage;
  }

  return { storageOf };
}

/**
 * A string's, array's or cluster's default written into its own place the first time any terminal or local reaches it:
 * checked again under the write lock, so that two clumps arriving together write it once and no write of a local is
 * overwritten by it. `e` gives the module's constants.
 */
function initializeOnce(storage, e) {
  if (!storage.initialized) return [];
  const flag = [ins("i32.const", storage.initialized)];
  const putDefault = store(storage, defaultValueCode(e, storage.type, storage.object.config?.value), e.temporal);
  const notYet = [...flag, ins("i32.atomic.load"), ins("i32.eqz")];
  const setFlag = [...flag, ins("i32.const", 1), ins("i32.atomic.store")];
  const underLock = [...lockCall(storage.lock, "write_lock"), ...notYet, ins("if"), ...putDefault, ...setFlag, ins("end"), ...lockCall(storage.lock, "write_unlock")];
  return [...notYet, ins("if"), ...underLock, ins("end")];
}

/** The instructions that leave the object's value: a scalar loaded at once, anything else copied into a place of `e`'s. */
export function readShared(storage, e) {
  const { type, address, lock } = storage;
  const at = [ins("i32.const", address)];
  if (!lock) return [...initializeOnce(storage, e), ...at, ...atomicLoad(wasmTypeOf(type))];
  const own = esCluster(type) ? e.bufer(clusterLayout(type).tam) : e.celda();
  return [
    ...initializeOnce(storage, e),
    ...lockCall(lock, "read_lock"), ...copyValueTo(type, at, [ins("i32.const", own)], e.temporal), ...lockCall(lock, "read_unlock"),
    ins("i32.const", own),
  ];
}

/** The instructions that write into the object the value `value` leaves: a scalar stored at once, anything else copied under the lock. */
export function writeShared(storage, value, e) {
  const body = store(storage, value, e.temporal);
  const locked = storage.lock ? [...lockCall(storage.lock, "write_lock"), ...body, ...lockCall(storage.lock, "write_unlock")] : body;
  return [...initializeOnce(storage, e), ...locked];
}

/** Stores `value` into the storage's place, with no lock: the callers take it where it is needed. */
function store(storage, value, temporal) {
  const { type, address } = storage;
  if (isByReference(type)) {
    const held = temporal("i32");
    return [...value, ins("local.set", held), ...copyValueTo(type, [ins("local.get", held)], [ins("i32.const", address)], temporal)];
  }
  const held = temporal(wasmTypeOf(type));
  return [...value, ins("local.set", held), ins("i32.const", address), ins("local.get", held), ...atomicStore(wasmTypeOf(type))];
}

const lockCall = (lockAddress, name) => [ins("i32.const", lockAddress), callMemory(name)];
