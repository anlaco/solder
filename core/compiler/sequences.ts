// The bodies of the structures, the Flat and Stacked Sequences, and the dispatch of a node or a structure into its clump.
// Part of compileOVI (compile-ovi.ts): `ovi` is the state of the OVI being compiled, shared by its parts; a part
// calls another's functions through it, when they are called.

import { callScheduler } from "./runtime-functions.ts";
import { groupReference } from "./clone-data.ts";
import { ins } from "./instructions.ts";
import { valueTypeOf } from "./wasm-types.ts";
import { splitIntoClumps, topologicalOrder } from "./clumps.ts";
import { EVENT_STRUCTURE } from "../model/event-structure.ts";
import { FEEDBACK_STORE } from "../model/feedback-node.ts";
import type { DiagramNode, Frame, NodeId } from "../model/graph-shapes.ts";
import type { FunctionBody } from "./compiler-shapes.ts";
import type { OviCompilation, ScopeItem } from "./ovi-compilation.ts";

/** What createSequences adds to the OVI being compiled. */
export interface Sequences {
  emitirCuerpo(cuerpo: NodeId[], sid: NodeId, k: FunctionBody): void;
  emitirMarcoFlat(seq: NodeId, m: number, k: FunctionBody): void;
  emitirSecuencia(sid: NodeId, k: FunctionBody): void;
  /** Emits a node, a structure or a Flat Sequence's frame (`id#k`) into the body `k`. */
  emitirEn(id: ScopeItem, k: FunctionBody): void;
}

/** A sequence's frames (on a Case output tunnel `marcos` is a count instead, never asked for here). */
export const framesOf = (sequence: DiagramNode): Frame[] => (Array.isArray(sequence.config?.marcos) ? sequence.config.marcos : []);

export function createSequences(ovi: OviCompilation): Sequences {
  const { module, g, nodeOf, esEstructura, deMarco, esLargo, marcoEnFlat, representante, conMarcos, valor, planes, ids } = ovi;
  // The other parts' functions are looked up when they are called: some are added to `ovi` after this one.
  const borderHook: OviCompilation["borderHook"] = (...args) => ovi.borderHook(...args);
  const contexto: OviCompilation["contexto"] = (...args) => ovi.contexto(...args);
  const dejar: OviCompilation["dejar"] = (...args) => ovi.dejar(...args);
  const emitirCase: OviCompilation["emitirCase"] = (...args) => ovi.emitirCase(...args);
  const emitirEstructura: OviCompilation["emitirEstructura"] = (...args) => ovi.emitirEstructura(...args);
  const emitirNodo: OviCompilation["emitirNodo"] = (...args) => ovi.emitirNodo(...args);
  const frameHook: OviCompilation["frameHook"] = (...args) => ovi.frameHook(...args);

  /**
   * El cuerpo de una estructura (o de un marco). Con menos de dos nodos largos,
   * en línea y en orden. Con más, como LabVIEW los corre a la vez —dos Wait en
   * el mismo bucle se solapan—, se parte en clumps (un subplan): cada uno es una
   * función, y la estructura llama a `correr_plan`, que los corre por flujo de
   * datos y espera a todos (DT-041).
   */
  function emitirCuerpo(cuerpo: NodeId[], sid: NodeId, k: FunctionBody): void {
    const rep = (id: NodeId) => representante(id, sid);
    const { lista, cadenas } = conMarcos(cuerpo);
    const orden = topologicalOrder(g, lista, rep, cadenas);
    if (orden.filter(esLargo).length < 2) {
      for (const id of orden) emitirEn(id, k);
      return;
    }
    const { clumpDe: deSub, clumps: sub } = splitIntoClumps(g, orden, rep, esLargo, cadenas);
    const p = planes.push(sub) - 1;
    for (const id of orden) emitirEn(id, sub[clumpIndexOf(deSub, id)]);
    k.cuerpo.push(...groupReference(module, p), callScheduler("run_group"), ins("drop"));
  }

  /**
   * Un marco de una Flat Sequence: los túneles de entrada que lee primero, su
   * cuerpo y los túneles de salida que alimenta, que dan su valor al acabar el
   * marco. Lo que pasa de un marco a otro, si van en clumps distintos, viaja por
   * una celda del data space (DT-041, DT-063 §1).
   */
  function emitirMarcoFlat(seq: NodeId, m: number, k: FunctionBody): void {
    const deAqui = ids.filter((id) => nodeOf(id).dentro === seq);
    const c = k.cuerpo;
    const lastFrame = m === framesOf(nodeOf(seq)).length - 1;
    c.push(...frameHook(seq, m === 0 ? "start" : "between"));
    for (const id of deAqui.filter((x) => nodeOf(x).tipo === "tunnel-in" && marcoEnFlat(nodeOf(x), seq) === m)) {
      const x = contexto(id, k);
      const vt = valueTypeOf(x.tOut(0));
      const l = k.locales.push(vt) - 1;
      c.push(...x.entrada(0), ins("local.set", l), ...borderHook(id, "y", l, k));
      valor.set(`${id}.y`, { local: l, clump: k });
    }
    emitirCuerpo(deAqui.filter((id) => nodeOf(id).marco === m), seq, k);
    c.push(...frameHook(seq, lastFrame ? "last-frame-end" : "frame-end", m));
    for (const id of deAqui.filter((x) => nodeOf(x).tipo === "tunnel-out" && marcoEnFlat(nodeOf(x), seq) === m)) {
      const x = contexto(id, k);
      const vt = valueTypeOf(x.tOut(0));
      const l = k.locales.push(vt) - 1;
      c.push(...x.entrada(0), ins("local.set", l));
      dejar(k, id, "y", l, vt);
      c.push(...borderHook(id, "y", l, k));
    }
  }

  /**
   * Una Stacked Sequence, en línea: los túneles de entrada se leen una vez;
   * cada marco corre entero, en orden, y sus datos llegan a los marcos de
   * después como locales; los túneles de salida dan su valor cuando acaba el
   * último marco, porque la secuencia es un nodo (de la ayuda de NI: es lo que
   * la distingue de la Flat).
   */
  function emitirSecuencia(sid: NodeId, k: FunctionBody): void {
    const s = nodeOf(sid);
    const deAqui = ids.filter((id) => nodeOf(id).dentro === sid);
    const c = k.cuerpo;
    for (const id of deAqui.filter((x) => nodeOf(x).tipo === "tunnel-in")) {
      const x = contexto(id, k);
      const l = k.locales.push(valueTypeOf(x.tOut(0))) - 1;
      c.push(...x.entrada(0), ins("local.set", l), ...borderHook(id, "y", l, k));
      valor.set(`${id}.y`, { local: l, clump: k });
    }
    framesOf(s).forEach((_, m) => emitirCuerpo(deAqui.filter((id) => nodeOf(id).marco === m), sid, k));
    for (const id of deAqui.filter((x) => nodeOf(x).tipo === "tunnel-out")) {
      const x = contexto(id, k);
      const vt = valueTypeOf(x.tOut(0));
      const l = k.locales.push(vt) - 1;
      c.push(...x.entrada(0), ins("local.set", l));
      dejar(k, id, "y", l, vt);
      c.push(...borderHook(id, "y", l, k));
    }
  }

  const emitirEn = (id: ScopeItem, k: FunctionBody): void => {
    const m = deMarco(id);
    if (m) return emitirMarcoFlat(m[0], Number(m[1]), k);
    const tipo = nodeOf(id).tipo;
    if (tipo === FEEDBACK_STORE) return ovi.emitFeedbackStore(id, k);
    if (tipo === "case-structure") return emitirCase(id, k);
    if (tipo === EVENT_STRUCTURE) return ovi.emitEventStructure(id, k);
    if (tipo === "flat-sequence" || tipo === "stacked-sequence") return emitirSecuencia(id, k);
    return esEstructura(id) ? emitirEstructura(id, k) : emitirNodo(id, k);
  };

  return { emitirCuerpo, emitirMarcoFlat, emitirSecuencia, emitirEn };
}

/** The clump splitIntoClumps put scope item `id` in: it puts every item of the scope in one. */
export function clumpIndexOf(clumpOf: Map<ScopeItem, number>, id: ScopeItem): number {
  const index = clumpOf.get(id);
  if (index === undefined) throw new Error(`${id} is in no clump of its scope.`);
  return index;
}
