// The memory of a compiled OVI, as LabVIEW's (DT-042): a data space of handles and a heap with no collector.
//
// Map of the linear memory:
//   0                the null handle: an empty array or string
//   CIMA (4)         where the heap ends (I32)
//   LISTAS (8)       the head of the free list of each size class (32 × I32)
//   HEAP_LOCK (136)  the lock of the heap, since the threads of a pool share it (DT-063 §2)
//   SCHEDULER (144)  the header of the Run's scheduler (scheduler-layout.ts, DT-063 §9)
//   LIBRARY_BASE (304) the runtime library's static data (DT-121, library/runtime-library.ts), when it has any
//   CELDAS           the data space: one cell (I32) per buffer of a node; the cell is the *handle* and holds the
//                    block's address
//   …                the constants (the static zone, never written)
//   …                the heap
// A block of the heap carries 4 bytes before it with its class c: it holds 2^c bytes. A string is a block
// [length I32][bytes]; a one-dimensional array, [size I32][4 of padding][data], so that a DBL is aligned to 8.
//
// The functions here are emitted in every module, before the OVI's.

import { textToBytes } from "../model/string-bytes.ts";
import { LIBRARY_BASE } from "./library-join.ts";
import { LIBRARY_END } from "./library/runtime-library.ts";
import { ins } from "./instructions.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import type { Instruction } from "./wasm-encoder.ts";

export const CIMA = 4;
export const LISTAS = 8;
export const HEAP_LOCK = LISTAS + 32 * 4;
export const SCHEDULER = HEAP_LOCK + 8;
export const SCHEDULER_HEADER_BYTES = 160; // scheduler-layout.ts HEADER_BYTES
// The runtime library's data follows the scheduler's header, at the address it was built for (DT-121).
if (SCHEDULER + SCHEDULER_HEADER_BYTES !== LIBRARY_BASE) throw new Error("the runtime library is built for a memory map with another header");
// The data space starts 8-aligned, so a cell aligned inside it is aligned in memory, as atomics need.
export const CELDAS = LIBRARY_END;

// The states of a lock (Drepper, "Futexes Are Tricky", mutex 3): only an unlock that finds someone
// waiting pays for a notify.
const UNLOCKED = 0;
const LOCKED = 1;
const LOCKED_WITH_WAITERS = 2;
const WAIT_FOREVER = -1n;
const WAKE_ALL = 0x7fffffff;

// A phase-fair reader-writer lock (Brandenburg and Anderson, 2010, "PF-T"; DT-063 §10): readers go in
// together, a writer that arrives makes the new readers wait, and after each write the readers that
// were waiting go in before the next writer. Four I32 counters: readers in (with the writer's two bits
// below them), readers out, writers' tickets taken and writers out.
export const READ_WRITE_LOCK_BYTES = 16;
const READ_WRITE = { readersIn: 0, readersOut: 4, writersIn: 8, writersOut: 12 };
const READER = 0x100;
const WRITER_BITS = 0x3;
const WRITER_PRESENT = 0x2;
const PHASE = 0x1;

const get = (local: number): Instruction => ins("local.get", local);
const set = (local: number): Instruction => ins("local.set", local);
const tee = (local: number): Instruction => ins("local.tee", local);
const k = (value: number): Instruction => ins("i32.const", value);

/** Leaves how many bytes the block in the local `block` holds: 2^c, its class c in the 4 bytes before it. */
const capacityOf = (block: number): Instruction[] => [k(1), get(block), k(4), ins("i32.sub"), ins("i32.load"), ins("i32.shl")];

/** The memory's functions, in their order in the module. `llamar(n)` gives the index of the inner function `n`. */
export function funcionesMemoria(llamar: (name: string) => number): RuntimeFunction[] {
  // lock(address): takes the lock at `address`, sleeping while another thread holds it.
  const lock: RuntimeFunction = {
    nombre: "lock",
    params: ["i32"],
    results: [],
    locales: ["i32"], // 1 the state found
    cuerpo: [
      get(0), k(UNLOCKED), k(LOCKED), ins("i32.atomic.rmw.cmpxchg"), tee(1),
      ins("if"),
      // Taken: say that someone waits, unless it was already said.
      get(1), k(LOCKED_WITH_WAITERS), ins("i32.ne"),
      ins("if"), get(0), k(LOCKED_WITH_WAITERS), ins("i32.atomic.rmw.xchg"), set(1), ins("end"),
      ins("block"), ins("loop"),
      get(1), ins("i32.eqz"), ins("br_if", 1),
      get(0), k(LOCKED_WITH_WAITERS), ins("i64.const", WAIT_FOREVER), ins("memory.atomic.wait32"), ins("drop"),
      get(0), k(LOCKED_WITH_WAITERS), ins("i32.atomic.rmw.xchg"), set(1),
      ins("br", 0),
      ins("end"), ins("end"),
      ins("end"),
    ],
  };
  // unlock(address): lets go of the lock at `address` and wakes one waiter, if there is one.
  const unlock: RuntimeFunction = {
    nombre: "unlock",
    params: ["i32"],
    results: [],
    locales: [],
    cuerpo: [
      get(0), k(1), ins("i32.atomic.rmw.sub"), k(LOCKED), ins("i32.ne"),
      ins("if"),
      get(0), k(UNLOCKED), ins("i32.atomic.store"),
      get(0), k(1), ins("memory.atomic.notify"), ins("drop"),
      ins("end"),
    ],
  };
  /** Sleeps on the I32 at `address + field`, read into `valueLocal`, for as long as `keepWaiting` says so. */
  const waitWhile = (field: number, valueLocal: number, keepWaiting: Instruction[]): Instruction[] => [
    ins("block"), ins("loop"),
    get(0), ins("i32.atomic.load", field), set(valueLocal),
    ...keepWaiting, ins("i32.eqz"), ins("br_if", 1),
    get(0), k(field), ins("i32.add"), get(valueLocal), ins("i64.const", WAIT_FOREVER), ins("memory.atomic.wait32"), ins("drop"),
    ins("br", 0),
    ins("end"), ins("end"),
  ];
  const notifyAll = (field: number): Instruction[] => [get(0), k(field), ins("i32.add"), k(WAKE_ALL), ins("memory.atomic.notify"), ins("drop")];
  // read_lock(address): goes in with the other readers, unless a writer is in or waiting; then it
  // waits for that writer's phase to end.
  const readLock: RuntimeFunction = {
    nombre: "read_lock",
    params: ["i32"],
    results: [],
    locales: ["i32", "i32"], // 1 the writer's bits when it came, 2 the counter now
    cuerpo: [
      get(0), k(READER), ins("i32.atomic.rmw.add", READ_WRITE.readersIn), k(WRITER_BITS), ins("i32.and"), tee(1),
      ins("if"),
      ...waitWhile(READ_WRITE.readersIn, 2, [get(2), k(WRITER_BITS), ins("i32.and"), get(1), ins("i32.eq")]),
      ins("end"),
    ],
  };
  const readUnlock: RuntimeFunction = {
    nombre: "read_unlock",
    params: ["i32"],
    results: [],
    locales: [],
    cuerpo: [get(0), k(READER), ins("i32.atomic.rmw.add", READ_WRITE.readersOut), ins("drop"), ...notifyAll(READ_WRITE.readersOut)],
  };
  // write_lock(address): takes its turn among the writers, then closes the door to new readers and
  // waits for the ones inside to leave.
  const writeLock: RuntimeFunction = {
    nombre: "write_lock",
    params: ["i32"],
    results: [],
    locales: ["i32", "i32", "i32"], // 1 its ticket, 2 a counter now, 3 the readers in when it closed the door
    cuerpo: [
      get(0), k(1), ins("i32.atomic.rmw.add", READ_WRITE.writersIn), set(1),
      ...waitWhile(READ_WRITE.writersOut, 2, [get(2), get(1), ins("i32.ne")]),
      get(0), k(WRITER_PRESENT), get(1), k(PHASE), ins("i32.and"), ins("i32.or"), ins("i32.atomic.rmw.add", READ_WRITE.readersIn), set(3),
      ...waitWhile(READ_WRITE.readersOut, 2, [get(2), get(3), ins("i32.ne")]),
    ],
  };
  const writeUnlock: RuntimeFunction = {
    nombre: "write_unlock",
    params: ["i32"],
    results: [],
    locales: [],
    cuerpo: [
      get(0), k(~WRITER_BITS), ins("i32.atomic.rmw.and", READ_WRITE.readersIn), ins("drop"), ...notifyAll(READ_WRITE.readersIn),
      get(0), k(1), ins("i32.atomic.rmw.add", READ_WRITE.writersOut), ins("drop"), ...notifyAll(READ_WRITE.writersOut),
    ],
  };
  /** `inner`, called between taking the heap's lock and letting it go. */
  const underHeapLock = (nombre: string, inner: RuntimeFunction): RuntimeFunction => ({
    nombre,
    params: inner.params,
    results: inner.results,
    locales: [],
    cuerpo: [k(HEAP_LOCK), ins("call", llamar("lock")), ...inner.params.map((_, i) => get(i)), ins("call", llamar(inner.nombre)), k(HEAP_LOCK), ins("call", llamar("unlock"))],
  });
  // allocateUnlocked(tam) → the address of a block that holds `tam` bytes.
  const allocateUnlocked: RuntimeFunction = {
    nombre: "allocateUnlocked",
    params: ["i32"],
    results: ["i32"],
    locales: ["i32", "i32", "i32"], // 1 clase, 2 dirección, 3 páginas que faltan
    cuerpo: [
      // clase = max(4, 32 − clz(tam − 1))
      k(32), get(0), k(1), ins("i32.sub"), ins("i32.clz"), ins("i32.sub"), tee(1), k(4), get(1), k(4), ins("i32.gt_u"), ins("select"), set(1),
      // ¿hay uno libre de esa clase?
      get(1), k(2), ins("i32.shl"), ins("i32.load", LISTAS), tee(2),
      ins("if"),
      get(1), k(2), ins("i32.shl"), get(2), ins("i32.load"), ins("i32.store", LISTAS),
      get(2), ins("return"),
      ins("end"),
      // Si no, del final del montón: cabecera y 2^clase bytes.
      k(0), ins("i32.load", CIMA), k(4), ins("i32.add"), set(2),
      k(0), get(2), k(1), get(1), ins("i32.shl"), ins("i32.add"), ins("i32.store", CIMA),
      // Que quepa en la memoria: crecer las páginas que falten.
      k(0), ins("i32.load", CIMA), ins("memory.size"), k(16), ins("i32.shl"), ins("i32.sub"), tee(3), k(0), ins("i32.gt_s"),
      ins("if"),
      get(3), k(65535), ins("i32.add"), k(16), ins("i32.shr_u"), ins("memory.grow"), ins("drop"),
      ins("end"),
      get(2), k(4), ins("i32.sub"), get(1), ins("i32.store"),
      get(2),
    ],
  };
  // freeUnlocked(dirección): el bloque vuelve a la lista de su clase.
  const freeUnlocked: RuntimeFunction = {
    nombre: "freeUnlocked",
    params: ["i32"],
    results: [],
    locales: ["i32"],
    cuerpo: [
      get(0), ins("i32.eqz"), ins("if"), ins("return"), ins("end"),
      get(0), k(4), ins("i32.sub"), ins("i32.load"), k(2), ins("i32.shl"), set(1),
      get(0), get(1), ins("i32.load", LISTAS), ins("i32.store"),
      get(1), get(0), ins("i32.store", LISTAS),
    ],
  };
  // redimensionar(celda, tam) → dirección: el bloque de la celda, con sitio para
  // `tam` bytes. Crece en su sitio mientras cabe; si no, se mueve (y se copia lo
  // que tenía) y el viejo se libera. La celda queda apuntando al bloque.
  const redimensionar: RuntimeFunction = {
    nombre: "redimensionar",
    params: ["i32", "i32"],
    results: ["i32"],
    locales: ["i32", "i32", "i32"], // 2 bloque viejo, 3 nuevo, 4 capacidad vieja
    cuerpo: [
      get(0), ins("i32.load"), tee(2),
      ins("if"),
      ...capacityOf(2), tee(4), get(1), ins("i32.ge_u"),
      ins("if"), get(2), ins("return"), ins("end"),
      ins("end"),
      get(1), ins("call", llamar("asignar")), set(3),
      get(2),
      ins("if"),
      get(3), get(2), get(4), get(1), get(4), get(1), ins("i32.lt_u"), ins("select"), ins("memory.copy"),
      get(2), ins("call", llamar("liberar")),
      ins("end"),
      get(0), get(3), ins("i32.store"),
      get(3),
    ],
  };
  // longitud(handle) → los bytes de una cadena (o el tamaño de un array); 0 si está vacía.
  const longitud: RuntimeFunction = {
    nombre: "longitud",
    params: ["i32"],
    results: ["i32"],
    locales: ["i32"],
    cuerpo: [get(0), ins("i32.load"), tee(1), ins("if"), get(1), ins("i32.load"), ins("return"), ins("end"), k(0)],
  };
  // datos(handle) → dónde empiezan los bytes (detrás de la longitud); 0 si está vacía.
  const datos: RuntimeFunction = {
    nombre: "datos",
    params: ["i32"],
    results: ["i32"],
    locales: ["i32"],
    cuerpo: [get(0), ins("i32.load"), tee(1), ins("if"), get(1), k(4), ins("i32.add"), ins("return"), ins("end"), k(0)],
  };
  // copiar(origen, celda): la cadena o el array del handle `origen`, copiado al
  // bloque de `celda` (que crece si hace falta). Es lo que hace un shift register
  // con su valor: guardarse el suyo.
  const copiar: RuntimeFunction = {
    nombre: "copiar",
    params: ["i32", "i32"],
    results: [],
    locales: ["i32", "i32"], // 2 longitud, 3 bloque destino
    cuerpo: [
      get(0), get(1), ins("i32.eq"), ins("if"), ins("return"), ins("end"),
      get(0), ins("call", llamar("longitud")), set(2),
      get(1), get(2), k(4), ins("i32.add"), ins("call", llamar("redimensionar")), tee(3), get(2), ins("i32.store"),
      get(3), k(4), ins("i32.add"), get(0), ins("call", llamar("datos")), get(2), ins("memory.copy"),
    ],
  };
  // datos8(handle) → dónde empiezan los elementos de un array; 0 si está vacío.
  const datos8: RuntimeFunction = {
    nombre: "datos8",
    params: ["i32"],
    results: ["i32"],
    locales: ["i32"],
    cuerpo: [get(0), ins("i32.load"), tee(1), ins("if"), get(1), k(8), ins("i32.add"), ins("return"), ins("end"), k(0)],
  };
  // nuevo_array(cell, n, size, ref) → where its elements start: the cell's block, with room for n elements of `size` bytes and
  // n written. With `ref` (elements that keep blocks of their own: strings, clusters, rows), everything in the block past
  // the header is at all times zero or an element's own, those past n included: a block is zeroed where it is new, once, and
  // an array that shrinks keeps its elements' blocks to use again. Zeroing them as they came back lost those blocks.
  const nuevoArray: RuntimeFunction = {
    nombre: "nuevo_array",
    params: ["i32", "i32", "i32", "i32"],
    results: ["i32"],
    locales: ["i32", "i32", "i32"], // 4 the block before, 5 the block, 6 the bytes of it that held something
    cuerpo: [
      get(0), ins("i32.load"), set(4),
      // A block that moves takes all its old one held, not only what the old n counted.
      k(8), set(6), get(4), ins("if"), ...capacityOf(4), set(6), ins("end"),
      get(0), k(8), get(1), get(2), ins("i32.mul"), ins("i32.add"), ins("call", llamar("redimensionar")), tee(5), get(1), ins("i32.store"),
      get(3), get(4), get(5), ins("i32.ne"), ins("i32.and"), ins("if"),
      get(5), get(6), ins("i32.add"), k(0), ...capacityOf(5), get(6), ins("i32.sub"), ins("memory.fill"), ins("end"),
      get(5), k(8), ins("i32.add"),
    ],
  };
  const asignar = underHeapLock("asignar", allocateUnlocked);
  const liberar = underHeapLock("liberar", freeUnlocked);
  return [asignar, liberar, redimensionar, longitud, datos, copiar, datos8, nuevoArray, lock, unlock, allocateUnlocked, freeUnlocked, readLock, readUnlock, writeLock, writeUnlock];
}

/** The names of the memory functions, in the order they go in the module. */
export const MEMORY_FUNCTION_NAMES = funcionesMemoria(() => 0).map((f) => f.nombre);

/** The memory functions the host calls: to write into the data space, and the panel's locks (DT-063 §10). */
export const EXPORTADAS = ["redimensionar", "nuevo_array", "read_lock", "read_unlock", "write_lock", "write_unlock"];

/** A string's bytes in a block of the static zone: [length][bytes], aligned to 4. */
export function bloqueCadena(texto: string | Uint8Array): Uint8Array {
  const b = typeof texto === "string" ? textToBytes(texto) : texto;
  const r = new Uint8Array(4 + b.length);
  new DataView(r.buffer).setInt32(0, b.length, true);
  r.set(b, 4);
  return r;
}

/** An I32 in 4 bytes, for the memory's data. */
export function i32(n: number): Uint8Array {
  const r = new Uint8Array(4);
  new DataView(r.buffer).setInt32(0, n, true);
  return r;
}
