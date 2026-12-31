// The structures that are not a Case or a sequence: the While Loop and the For Loop, with their tunnels and shift registers.
// Part of compileOVI (compile-ovi.ts): `ovi` is the state of the OVI being compiled, shared by its parts; a part
// calls another's functions through it, when they are called.

import { callMemory, callScheduler } from "./runtime-functions.ts";
import { arrayElement, copyValueTo, dimensionSize, isByReference, loadElement } from "./memory-ops.ts";
import { constantOf } from "./constants.ts";
import { renewedWith } from "./clone-data.ts";
import { loopRowOfIteration } from "./array-rows.ts";
import { registerElements, valuePort } from "../model/shift-register.ts";
import { esArray, esCluster, isCollection } from "../model/types.ts";
import { ins, opcode } from "./instructions.ts";
import { collectionAsArray } from "./nodes/collections.ts";
import { createOutputTunnels } from "./loop-output-tunnels.ts";
import { clusterLayout, valueTypeOf, wasmTypeOf } from "./wasm-types.ts";
import { topologicalOrder } from "./clumps.ts";
import type { NodeId } from "../model/graph-shapes.ts";
import type { DataType } from "../model/types.ts";
import type { FunctionBody, Temporal } from "./compiler-shapes.ts";
import type { IndexedTunnel } from "./array-rows.ts";
import type { NodeContext } from "./node-emission.ts";
import type { OviCompilation } from "./ovi-compilation.ts";
import type { Instruction, ValueType } from "./wasm-encoder.ts";

/** What createLoopStructures adds to the OVI being compiled. */
export interface LoopStructures {
  emitirEstructura(sid: NodeId, k: FunctionBody): void;
}

/** A shift register of a loop being emitted (see shiftRegister). */
interface ShiftRegister {
  izq: NodeId;
  der: NodeId;
  /** The locals of its elements' values, the first one's (one turn ago) first: a value by reference is its address. */
  ahora: number[];
  nuevo: number;
  vt: ValueType;
  /** For a value kept by reference, the local with the address of the place that holds none of its elements now. */
  freePlace: number | null;
  t: DataType;
  /** Where the elements with no initial value keep theirs between runs of the loop; null when there is none. */
  guardado: number | null;
}

/** Room for any element's value between runs of the loop: a 64-bit number, or an address. */
const SAVED_ELEMENT_BYTES = 8;

/** Where element `index` of an uninitialized register is kept; the free place's address goes after the last. */
const savedPlace = (saved: number | null, index: number): number => {
  if (saved === null) throw new Error("An element with no initial value has nowhere to be kept.");
  return saved + SAVED_ELEMENT_BYTES * index;
};

export function createLoopStructures(ovi: OviCompilation): LoopStructures {
  const { g, nodeOf, llegaA, representante, nuevaCelda, valor, bufer, ids } = ovi;
  // The other parts' functions are looked up when they are called: some are added to `ovi` after this one.
  const borderHook: OviCompilation["borderHook"] = (...args) => ovi.borderHook(...args);
  const contexto: OviCompilation["contexto"] = (...args) => ovi.contexto(...args);
  const debugHook: OviCompilation["debugHook"] = (...args) => ovi.debugHook(...args);
  const dejar: OviCompilation["dejar"] = (...args) => ovi.dejar(...args);
  const emitirCuerpo: OviCompilation["emitirCuerpo"] = (...args) => ovi.emitirCuerpo(...args);
  const frameHook: OviCompilation["frameHook"] = (...args) => ovi.frameHook(...args);
  const outputTunnels = createOutputTunnels({ contexto, nuevaCelda, bufer });

  /** A place of the data space for a value of type `t` kept by reference: a cell for a string or an array, a block for a cluster. */
  const placeFor = (t: DataType): number => (esCluster(t) ? bufer(clusterLayout(t).tam) : nuevaCelda());

  /**
   * A shift register, before the first turn: each local of `ahora` holds an element's value (or its address, by
   * reference) and `nuevo` what the turn leaves for the next one.
   *
   * A string, an array or a cluster is kept in places of the register's own, one for each element and one more, free:
   * the end of a turn copies the new value into the free one, and the oldest element's place is the next free one. So
   * the producer may rewrite its buffer in the next turn, and what a wire took from the left terminal (another
   * register's new value, an output tunnel) is still there when the turn ends.
   *
   * Uninitialized, it starts with what it held when the loop last ended, kept in the data space: a functional global
   * variable relies on it (DT-045). By reference, what is kept is which place holds each value.
   */
  function shiftRegister(id: NodeId, k: FunctionBody, L: Temporal): ShiftRegister {
    const node = nodeOf(id);
    const x = contexto(id, k);
    const t = x.tOut(0);
    const vt = valueTypeOf(t);
    const other = node.config?.par;
    if (other === undefined) throw new Error(`The shift register ${id} has no right terminal.`);
    const ahora = Array.from({ length: registerElements(node) }, () => L(vt));
    const isUninitialized = ahora.some((_, element) => !x.cableada(element));
    const register: ShiftRegister = { izq: id, der: other, ahora, nuevo: L(vt), vt, freePlace: isByReference(t) ? L("i32") : null, t, guardado: isUninitialized ? bufer(SAVED_ELEMENT_BYTES * (ahora.length + 1)) : null };
    const { guardado } = register;
    if (guardado !== null) renewedWith(ovi.module, () => Array.from({ length: ahora.length + 1 }, (_, index) => savedPlace(guardado, index)).flatMap((place) => [ins("i32.const", place), ins("i64.const", 0n), ins("i64.store")]));
    k.cuerpo.push(...(register.freePlace === null ? initialValues(register, x) : initialPlaces(register, register.freePlace, x)));
    ahora.forEach((local, element) => valor.set(`${id}.${valuePort(element)}`, { local, clump: k }));
    return register;
  }

  /** The elements' first values, on the stack's side: the wired one, or the one kept. */
  const initialValues = ({ ahora, vt, guardado }: ShiftRegister, x: NodeContext): Instruction[] =>
    ahora.flatMap((local, element) => [...(x.cableada(element) ? x.entrada(element) : [ins("i32.const", savedPlace(guardado, element)), ins(opcode(`${vt}.load`))]), ins("local.set", local)]);

  /** The elements' places and the free one: those kept, or on the first entry (a zero) one each; then the wired values are copied in. */
  function initialPlaces({ ahora, t, guardado }: ShiftRegister, freePlace: number, x: NodeContext): Instruction[] {
    const places = [...ahora, freePlace].map((local, index) => ({ local, index, address: placeFor(t) }));
    if (guardado !== null) renewedWith(ovi.module, (temporal) => places.flatMap(({ address }) => copyValueTo(t, constantOf(t, 0), [ins("i32.const", address)], temporal)));
    const chosen = places.flatMap(({ local, index, address }) =>
      guardado === null
        ? [ins("i32.const", address), ins("local.set", local)]
        : [ins("i32.const", savedPlace(guardado, index)), ins("i32.load"), ins("local.tee", local), ins("i32.const", address), ins("local.get", local), ins("select"), ins("local.set", local)]);
    const wired = ahora.flatMap((local, element) => (x.cableada(element) ? copyValueTo(t, x.entrada(element), [ins("local.get", local)], x.nuevoLocal) : []));
    return [...chosen, ...wired];
  }

  /** At the end of a turn, each element takes the one above's value and the first the new one, already in the free place by reference. */
  function shiftElements({ ahora, nuevo, vt, freePlace }: ShiftRegister, L: Temporal): Instruction[] {
    const oldest = ahora.at(-1)!;
    const down = ahora.slice(1).map((local, index) => [ins("local.get", ahora[index]), ins("local.set", local)]).reverse().flat();
    if (freePlace === null) return [...down, ins("local.get", nuevo), ins("local.set", ahora[0])];
    const released = L(vt);
    return [ins("local.get", oldest), ins("local.set", released), ...down, ins("local.get", freePlace), ins("local.set", ahora[0]), ins("local.get", released), ins("local.set", freePlace)];
  }

  /** What an uninitialized register keeps for the next run of the loop: its values, or by reference where each one is. */
  const keptForNextRun = ({ ahora, freePlace, guardado, vt }: ShiftRegister): Instruction[] =>
    guardado === null ? [] : [...ahora, ...(freePlace === null ? [] : [freePlace])].flatMap((local, index) => [ins("i32.const", savedPlace(guardado, index)), ins("local.get", local), ins(opcode(`${vt}.store`))]);

  /**
   * Un While o un For, en línea en la función de su clump (DT-041): los túneles
   * de entrada se leen una vez; cada vuelta corre el cuerpo en orden
   * topológico, guarda lo de los shift registers y los túneles de salida, mira
   * la condición y cede si se le acaba el presupuesto; al acabar, los túneles
   * de salida dan el valor de la última vuelta. Un For con N ≤ 0 no corre: sus
   * túneles dan el valor por defecto y sus shift registers el inicial.
   */
  function emitirEstructura(sid: NodeId, k: FunctionBody): void {
    const deAqui = ids.filter((id) => nodeOf(id).dentro === sid);
    const BORDE = new Set(["tunnel-in", "tunnel-out", "shift-register-left", "shift-register-right", "loop-iteration", "loop-condition", "loop-count"]);
    // El cuerpo, en orden con cada estructura de dentro como un bloque; el borde, aparte.
    const hijos = [...deAqui.filter((id) => BORDE.has(nodeOf(id).tipo)), ...topologicalOrder(g, deAqui.filter((id) => !BORDE.has(nodeOf(id).tipo)), (id) => representante(id, sid))];
    const de = (tipo: string) => hijos.filter((id) => nodeOf(id).tipo === tipo);
    const L = (vt: ValueType) => k.locales.push(vt) - 1;
    const c = k.cuerpo;
    // Antes de la primera vuelta: lo que entra por el borde. Un túnel indexado
    // guarda su array (handle, longitud, datos) y da su arrayElement en cada vuelta.
    const indexados: IndexedTunnel[] = [];
    for (const id of de("tunnel-in")) {
      const x = contexto(id, k);
      const l = L(valueTypeOf(x.tOut(0)));
      if (nodeOf(id).config?.indexado) {
        // `m` is the length of a 1D array or the rows of a 2D one: the first word of the block either way.
        const [h, m, d] = [L("i32"), L("i32"), L("i32")];
        c.push(...(isCollection(x.tIn(0)) ? collectionAsArray(x.tIn(0), x.entrada(0), nuevaCelda()) : x.entrada(0)), ins("local.tee", h), callMemory("longitud"), ins("local.set", m), ins("local.get", h), callMemory("datos8"), ins("local.set", d));
        const fila = esArray(x.tOut(0)) ? { celda: nuevaCelda(), columnas: L("i32") } : null;
        if (fila) c.push(...dimensionSize(h, 1, L), ins("local.set", fila.columnas));
        indexados.push({ t: x.tOut(0), l, m, d, fila });
      } else c.push(...x.entrada(0), ins("local.set", l));
      valor.set(`${id}.y`, { local: l, clump: k });
    }
    const registros = de("shift-register-left").map((id) => shiftRegister(id, k, L));
    // La cuenta de un For: la cableada, recortada a la longitud de cada array indexado.
    let n: number | null = null;
    for (const id of de("loop-count")) {
      n = L("i32");
      const cableada = llegaA.has(`${id}.count`);
      c.push(...(cableada ? contexto(id, k).entrada(0) : indexados.length ? [ins("local.get", indexados[0].m)] : [ins("i32.const", 0)]), ins("local.set", n));
      for (const x of indexados) c.push(ins("local.get", x.m), ins("local.get", n), ins("local.get", x.m), ins("local.get", n), ins("i32.lt_s"), ins("select"), ins("local.set", n));
      // N shows the count it was given on its own terminal, once (measured); it has no wire inside to carry it.
      if (cableada) c.push(...debugHook(id, [{ port: "count", type: "i32", local: n }], { border: true }));
    }
    const i = L("i32");
    for (const id of de("loop-iteration")) valor.set(`${id}.i`, { local: i, clump: k });
    const presupuesto = L("i32");
    const salidas = de("tunnel-out").map((id) => outputTunnels.prepare(id, k, L));
    const parada = L("i32");

    // Cada vez que se entra en la estructura —un bucle dentro de otro entra
    // muchas—, i vuelve a 0 y los túneles de salida al valor por defecto.
    c.push(ins("i32.const", 0), ins("local.set", i));
    for (const t of salidas) c.push(...outputTunnels.reset(t, k));
    // The Feedback Nodes whose initializer was moved out to this loop initialize again at each of its starts (DT-109).
    c.push(...ovi.feedbackResetsAt(sid), ...frameHook(sid, "start"), ins("block"));
    if (n !== null) c.push(ins("local.get", n), ins("i32.const", 0), ins("i32.le_s"), ins("br_if", 0));
    c.push(ins("loop"));
    // El arrayElement de cada túnel indexado en esta vuelta (fuera del array, el valor por defecto).
    for (const x of indexados) {
      if (x.fila && esArray(x.t)) {
        c.push(...loopRowOfIteration({ ...x, t: x.t, fila: x.fila }, i, L));
        continue;
      }
      const el = arrayElement(x.t);
      c.push(...constantOf(x.t, 0), ins("local.set", x.l), ins("local.get", i), ins("local.get", x.m), ins("i32.lt_s"),
        ins("if"), ...loadElement(x.t, [ins("local.get", x.d), ins("local.get", i), ins("i32.const", el.tam), ins("i32.mul"), ins("i32.add")]), ins("local.set", x.l), ins("end"));
    }
    // Each iteration the values enter again by the border, as Highlight Execution shows them.
    for (const id of de("tunnel-in")) c.push(...borderHook(id, "y", carriedLocal(`${id}.y`), k));
    for (const r of registros) r.ahora.forEach((local, element) => c.push(...borderHook(r.izq, valuePort(element), local, k)));
    for (const id of de("loop-iteration")) c.push(...borderHook(id, "i", i, k));
    emitirCuerpo(deAqui.filter((id) => !BORDE.has(nodeOf(id).tipo)), sid, k);
    for (const t of salidas) c.push(...outputTunnels.store(t, k, L));
    for (const r of registros) c.push(...contexto(r.der, k).entrada(0), ins("local.set", r.nuevo));
    for (const id of de("loop-condition")) {
      c.push(...contexto(id, k).entrada(0));
      if (nodeOf(id).config?.mode === "continue-if-true") c.push(ins("i32.eqz"));
      c.push(ins("local.set", parada));
    }
    // Every register takes its new value at once: the new value of one may be the old value of another, so those kept
    // by reference are all copied into their free place before any of them changes place.
    for (const r of registros) if (r.freePlace !== null) c.push(...copyValueTo(r.t, [ins("local.get", r.nuevo)], [ins("local.get", r.freePlace)], L));
    for (const r of registros) c.push(...shiftElements(r, L));
    c.push(...frameHook(sid, "iteration"));
    // i + 1, sin pasar de 2^31 − 1: LabVIEW lo deja ahí.
    c.push(ins("local.get", i), ins("local.get", i), ins("i32.const", 0x7fffffff), ins("i32.ne"), ins("i32.add"), ins("local.set", i));
    c.push(
      ins("local.get", presupuesto), ins("i32.const", 1), ins("i32.sub"), ins("local.tee", presupuesto), ins("i32.const", 0), ins("i32.le_s"),
      ins("if"), callScheduler("yield_point"), ins("local.set", presupuesto), ins("end"),
    );
    c.push(...loopsAgain(n, i, parada, de("loop-condition").length > 0), ins("br_if", 0));
    c.push(ins("end"), ins("end"));
    // Al acabar: lo que sale por el borde.
    for (const t of salidas) {
      c.push(...outputTunnels.finish(t, k, L));
      dejar(k, t.id, "y", t.l, wasmTypeOf(contexto(t.id, k).tOut(0)));
      c.push(...borderHook(t.id, "y", t.l, k));
    }
    for (const r of registros) {
      c.push(...keptForNextRun(r));
      dejar(k, r.der, "result", r.ahora[0], r.vt);
      c.push(...borderHook(r.der, "result", r.ahora[0], k));
    }
  }

  /** The local a value carried by `node.port` is in, which the loop has just left there. */
  function carriedLocal(key: string): number {
    const carried = valor.get(key);
    if (!carried) throw new Error(`${key} carries no value yet.`);
    return carried.local;
  }

  return { emitirEstructura };
}

/**
 * Whether the loop turns again, left on the stack: a While while its condition does not stop it; a For while i < N
 * and, with a conditional terminal, its condition does not stop it either. The condition is read at the end of each
 * iteration, so the one that stops still runs (reports/2026-12-03-for-loop-conditional-run.md Q1, Q3).
 */
function loopsAgain(count: number | null, iteration: number, stop: number, hasCondition: boolean): Instruction[] {
  const notStopped = [ins("local.get", stop), ins("i32.eqz")];
  if (count === null) return notStopped;
  const belowCount = [ins("local.get", iteration), ins("local.get", count), ins("i32.lt_s")];
  return hasCondition ? [...belowCount, ...notStopped, ins("i32.and")] : belowCount;
}
