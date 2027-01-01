// Compiles one OVI's diagram into the module being built (DT-039, DT-040): its nodes in dataflow order, split into
// clumps (clumps.ts), each node emitted by its entry of the node table (node-table.ts), the structures with their
// tunnels and shift registers, the panel (panel-io.ts) and the subOVI calls (subovi-calls.ts).

import { CONDITION_PORT, isConditionalTunnel } from "../model/loop-tunnels.ts";
import { PARTLY_INITIALIZED_REASON, partlyInitializedRegisters } from "../model/shift-register-elements.ts";
import { caseStructureProblems } from "../model/case-structure-problems.ts";
import { disableStructureProblems, isDisableStructure } from "../model/disable-structure.ts";
import { formulaFault, formulaHasLoops, isFormulaNode } from "../model/formula/formula-node.ts";
import { dynamicEventProblems } from "../model/dynamic-event-problems.ts";
import { EVENT_STRUCTURE, eventStructureProblems } from "../model/event-structure.ts";
import { activeDiagram, ejecutable, nodesWithUndefinedInput, orden, requerido, tipos, undefinedArrayNodes } from "../model/graph.ts";
import { ERROR_HANDLERS, LARGOS } from "./node-kinds.ts";
import { asynchronousCallOf } from "./asynchronous-calls.ts";
import { METHOD, invokeNodeProblems, isInvokeOf } from "../model/invoke-node.ts";
import { START_ASYNCHRONOUS_CALL, UNLINKED_REFERENCE_REASON, isUnlinkedReference, strictOviReference } from "../model/ovi-references.ts";
import { ARRAY_HEADER_BYTES, arrayElement, elementByValue, SECOND_SIZE_OFFSET } from "./memory-ops.ts";
import { scalarBytes, setModulePlaces } from "./constants.ts";
import { subOVIInstance } from "./subovi-calls.ts";
import { VARIANT, dimensionsOf, esCluster, flattenArrayValue, inMemory, isCollection } from "../model/types.ts";
import { elementValueIn } from "../model/cluster-values.ts";
import { wideIntegerBits } from "../model/wide-integers.ts";
import { clusterLayout } from "./wasm-types.ts";
import { bloqueCadena, i32 } from "./linear-memory.ts";
import { splitIntoClumps, topologicalOrder } from "./clumps.ts";
import { createSequences } from "./sequences.ts";
import { createCaseStructure } from "./case-structure.ts";
import { createEventStructures } from "./event-structure.ts";
import { createLoopStructures } from "./loop-structures.ts";
import { createNodeEmission } from "./node-emission.ts";
import { createDebugHooks } from "./debug-hooks.ts";
import { createPanelRegistry } from "./panel-registry.ts";
import { createFeedbackNodes } from "./feedback-nodes.ts";
import { createLocalVariables, localVariableErrors } from "./local-variables.ts";
import { createGlobalVariables, globalVariableErrors } from "./global-variables.ts";
import { withFeedbackHalves, wiredTerminals } from "../model/feedback-node.ts";
import { isLoadedOvi } from "../model/polymorphic.ts";
import { clumpIndexOf, framesOf } from "./sequences.ts";
import type { Catalog, Port, ResolvedTypes } from "../model/catalog-shapes.ts";
import type { DiagramNode, Graph, NodeId, Value, Wire } from "../model/graph-shapes.ts";
import type { ArrayType, DataType } from "../model/types.ts";
import type { CompileError, ModuleState } from "./compiler-shapes.ts";
import type { CarriedValue, OviCompilation, OviState, ScopeItem } from "./ovi-compilation.ts";
import type { PanelObjectEntry } from "./panel-registry.ts";
import type { AsynchronousCall } from "./asynchronous-calls.ts";
import type { CompiledOVI, SubOVIInstance, SubOVISlot } from "./subovi-calls.ts";

/** The resolved types of an OVI with each terminal's type as it is laid out in memory (`inMemory`). */
function laidOutInMemory(resolved: ResolvedTypes): ResolvedTypes {
  const mapTypes = (types: Map<string, DataType | undefined>) => new Map([...types].map(([terminal, type]) => [terminal, inMemory(type)]));
  return { ...resolved, entradas: mapTypes(resolved.entradas), salidas: mapTypes(resolved.salidas) };
}

/** What breaks the Disable structures of `g` (DT-150), which the graph to compile no longer has. */
const disableStructureErrors = (g: Graph): CompileError[] => disableStructureProblems(g).map(({ node, text }) => ({ nodo: node, motivo: text }));

/** What breaks the Event Structures of `g` (DT-146), as the compiler's errors. */
const eventStructureErrors = (g: Graph): CompileError[] => eventStructureProblems(g).map(({ node, text }) => ({ nodo: node, motivo: text }));

/**
 * The graph that is compiled: without free labels and other decorations (DT-085), which are presentation, with no
 * ports and nothing to emit; with only the active frame of each Disable structure (DT-150); and with each Feedback Node as its two halves (DT-109).
 */
function graphToCompile(withDecorations: Graph, cat: Catalog): Graph {
  const diagram = { ...withDecorations, nodos: withDecorations.nodos.filter((node) => !cat.bloque(node.tipo).decoracion) };
  return withFeedbackHalves(diagram.nodos.some(isDisableStructure) ? activeDiagram(diagram, cat, tipos(diagram, cat)).g : diagram);
}

/**
 * The bytes of a scalar element of an array constant, `size` bytes wide. A 64-bit integer goes in digit by digit
 * (DT-122), never through a Number.
 */
function scalarElementBytes(type: DataType, size: number, value: Value): Uint8Array {
  const bytes = new Uint8Array(size);
  // A variant in a constant holds nothing, and a collection is empty: its cell is 0.
  if (type === VARIANT || isCollection(type)) return bytes;
  const scalar = elementByValue(type);
  const view = new DataView(bytes.buffer);
  const number = type === "boolean" ? (value ? 1 : 0) : Number(value ?? 0);
  const writers: Record<number, () => void> = {
    1: () => view.setInt8(0, number),
    2: () => view.setInt16(0, number, true),
    4: () => (scalar.carga === "f32.load" ? view.setFloat32(0, number, true) : view.setInt32(0, number, true)),
    8: () => (scalar.carga === "f64.load" ? view.setFloat64(0, number, true) : view.setBigInt64(0, wideIntegerBits(value), true)),
  };
  writers[size]();
  return bytes;
}

/** What an OVI calls, compiled: the instance of each subOVI node, and what makes the call of each Start Asynchronous Call (DT-182). */
type CompiledCallees = Pick<OviState, "calls" | "asynchronousCalls">;

/** Compiles what the diagram `g` calls, each into its own instance, before its OVI claims the zero zone (DT-045). */
function compileCallees(g: Graph, cat: Catalog, module: ModuleState, instanceKey: string): CompiledCallees | { errores: CompileError[] } {
  const calls = new Map<NodeId, SubOVIInstance>();
  for (const n of g.nodos.filter((x) => x.tipo === "subvi")) {
    // A polymorphic OVI is called as the instance the node has chosen (DT-074 §2).
    const callee = cat.calleeOf ? cat.calleeOf(n) : cat.findSubOVI?.(n.config?.vi);
    if (!isLoadedOvi(callee)) return { errores: [{ nodo: n.id, motivo: `The subOVI "${n.config?.vi}" is not loaded.` }] };
    const instance = subOVIInstance(callee, n, module, instanceKey, compileOVI);
    if ("errores" in instance) return { errores: instance.errores };
    calls.set(n.id, instance);
  }
  const asynchronousCalls = new Map<NodeId, AsynchronousCall>();
  for (const n of g.nodos.filter((x) => x.tipo === START_ASYNCHRONOUS_CALL)) {
    const wiredPorts = new Set(g.cables.filter(({ a }) => a.nodo === n.id).map(({ a }) => a.puerto as string));
    const call = asynchronousCallOf(n, wiredPorts, cat, module, compileOVI);
    if ("errores" in call) return { errores: call.errores };
    asynchronousCalls.set(n.id, call);
  }
  // Run OVI without waiting is a call that nobody waits for, with no inputs (DT-184).
  for (const n of g.nodos.filter((x) => isInvokeOf(x, METHOD.run))) {
    const call = asynchronousCallOf({ ...n, config: { type: strictOviReference({ in: [], out: [] }) } }, new Set(), cat, module, compileOVI);
    if ("errores" in call) return { errores: call.errores };
    asynchronousCalls.set(n.id, call);
  }
  return { calls, asynchronousCalls };
}

/**
 * Compiles one OVI into `module`. `asSubOVI` is null for the top-level OVI, whose
 * controls and indicators are the panel's; for a subOVI it maps the name of each
 * connector control and indicator to its slot in the data space, through which
 * the caller passes inputs and reads outputs (DT-045).
 */
export function compileOVI(withDecorations: Graph, cat: Catalog, module: ModuleState, asSubOVI: Map<string, SubOVISlot> | null, instanceKey: string, chainIndex: number): CompiledOVI {
  const g = graphToCompile(withDecorations, cat);
  // A path is laid out as a string's handle, so the functions that take a path or a string, and the
  // panel, look at the types as the graph has them.
  const logicalTypes = tipos(g, cat);
  const resueltos = laidOutInMemory(logicalTypes);
  const variableErrors = [...disableStructureErrors(withDecorations), ...localVariableErrors(g, cat, (module.cloneNames.get(chainIndex) ?? module.callChain[chainIndex]?.name) ?? undefined), ...globalVariableErrors(g, cat), ...eventStructureErrors(g)];
  if (variableErrors.length) return { errores: variableErrors };
  if (!ejecutable(g, cat, logicalTypes)) return { errores: whyNotRunnable(g, cat, logicalTypes) };
  const callees = compileCallees(g, cat, module, instanceKey);
  if ("errores" in callees) return callees;
  const { calls, asynchronousCalls } = callees;
  const { orden: ids } = orden(g);
  const porId = new Map(g.nodos.map((n) => [n.id, n]));
  const nodeOf = (id: NodeId): DiagramNode => {
    const node = porId.get(id);
    if (!node) throw new Error(`The diagram has no node ${id}.`);
    return node;
  };
  /** The node a node is inside of, if any. */
  const parentOf = (node: DiagramNode): DiagramNode | undefined => (node.dentro === undefined ? undefined : porId.get(node.dentro));
  const llegaA = new Map<string, Wire>(g.cables.map((c) => [`${c.a.nodo}.${c.a.puerto}`, c]));
  const esEstructura = (id: NodeId) => !!cat.bloque(nodeOf(id).tipo).estructura;
  // Un bucle tarda; un Case, sólo si algo suyo tarda (si no, es instantáneo y va
  // en el clump de lo que le rodea, como cualquier nodo).
  // Cada marco de una Flat Sequence es, para el flujo de datos, un arrayElement
  // propio (`secuencia#k`), encadenado al anterior: en LabVIEW lo que sale de un
  // marco sale al acabar ese marco, no la secuencia (comprobado en 2026 Q3,
  // labview-captures/structures/secuencia-*.png). La Stacked es un solo nodo.
  const deMarco = (item: ScopeItem) => (typeof item === "string" && item.includes("#") ? item.split("#") : null);
  const esFlat = (id: NodeId | undefined) => id !== undefined && porId.get(id)?.tipo === "flat-sequence";
  const esLargo = (id: ScopeItem): boolean => {
    const m = deMarco(id);
    if (m) return g.nodos.some((k) => k.dentro === m[0] && k.marco === Number(m[1]) && esLargo(k.id));
    const n = nodeOf(id);
    if (LARGOS.has(n.tipo) || n.tipo === "while-loop" || n.tipo === "for-loop" || n.tipo === EVENT_STRUCTURE || (isFormulaNode(n) && formulaHasLoops(n))) return true;
    if (n.tipo === "subvi") return (calls.get(n.id)?.plan ?? null) !== null;
    // Un «error out» sin cablear puede sacar el diálogo del manejo automático, que espera al usuario.
    if (g.vi?.execution?.["automatic-errors"] !== false && !ERROR_HANDLERS.has(n.tipo) && cat.puertos(n).out.some((p) => p.name === "error-out") && !g.cables.some((c) => c.de.nodo === id && c.de.puerto === "error-out")) return true;
    return esEstructura(id) && g.nodos.some((k) => k.dentro === id && esLargo(k.id));
  };
  /** El marco de una Flat al que pertenece un hijo suyo: el suyo, el del primero que lee un túnel de entrada o el del que alimenta uno de salida. */
  const marcoEnFlat = (d: DiagramNode, seq: NodeId): number => {
    if (d.marco !== undefined) return d.marco;
    const hijo = (x: NodeId | undefined) => {
      let n = x === undefined ? undefined : porId.get(x);
      while (n && n.dentro !== seq) n = parentOf(n);
      return n;
    };
    if (d.tipo === "tunnel-in") {
      const ks = g.cables.filter((c) => c.de.nodo === d.id).map((c) => hijo(c.a.nodo)?.marco).filter((k) => k !== undefined);
      return ks.length ? Math.min(...ks) : 0;
    }
    const c = llegaA.get(`${d.id}.x`);
    const k = c && hijo(c.de.nodo)?.marco;
    return k ?? framesOf(nodeOf(seq)).length - 1;
  };
  // El representante de un nodo en un ámbito: él mismo, la estructura de ese
  // ámbito que lo contiene o, en una Flat, el marco; `raiz`, en el del OVI.
  const representante = (id: NodeId, ambito: NodeId | undefined): ScopeItem | undefined => {
    let n = porId.get(id);
    let hijo: DiagramNode | undefined;
    while (n && n.dentro !== ambito) {
      hijo = n;
      n = parentOf(n);
    }
    if (n && esFlat(n.id) && hijo) {
      while (hijo && hijo.dentro !== n.id) hijo = parentOf(hijo);
      if (!hijo) return n.id;
      return `${n.id}#${marcoEnFlat(hijo, n.id)}`;
    }
    return n?.id;
  };
  const raiz = (id: NodeId) => representante(id, undefined);
  /** Una lista de un ámbito con cada Flat cambiada por sus marcos, y las cadenas que los ordenan. */
  const conMarcos = (lista: NodeId[]) => {
    const r: ScopeItem[] = [];
    const cadenas: [ScopeItem, ScopeItem][] = [];
    for (const id of lista) {
      if (!esFlat(id)) {
        r.push(id);
        continue;
      }
      const n = framesOf(nodeOf(id)).length;
      for (let k = 0; k < n; k++) {
        r.push(`${id}#${k}`);
        if (k) cadenas.push([`${id}#${k - 1}`, `${id}#${k}`]);
      }
    }
    return { lista: r, cadenas };
  };
  // El diagrama del OVI en orden, con cada estructura como un bloque: va después
  // de lo que entra por sus túneles y antes de lo que lee sus salidas.
  const deArriba = conMarcos(ids.filter((id) => !nodeOf(id).dentro));
  const arriba = topologicalOrder(g, deArriba.lista, raiz, deArriba.cadenas);
  const { clumpDe: clumpRaiz, clumps } = splitIntoClumps(g, arriba, raiz, esLargo, deArriba.cadenas);
  const clumpDe = (id: NodeId | undefined) => {
    const root = id === undefined ? undefined : raiz(id);
    return root === undefined ? undefined : clumpRaiz.get(root);
  };
  const { constantes, datosFijos, planes, automaticos, bufer, staticBuffer } = module; // constants are of the module also in a shared-clone OVI: its clones only read them (DT-180)
  const nuevaCelda = () => bufer(4, 4);
  // El cluster «cero»: tan grande como el mayor cluster del OVI; no se escribe nunca.
  const tamMax = Math.max(0, ...[...resueltos.entradas.values(), ...resueltos.salidas.values()].filter(esCluster).map((t) => clusterLayout(t).tam));
  const cadena = (texto: string | Uint8Array) => {
    const celda = staticBuffer(4, 4);
    constantes.push({ celda, bytes: bloqueCadena(texto) });
    return celda;
  };
  setModulePlaces(bufer(Math.max(tamMax, 8)), cadena);
  /**
   * Una constantOf de array: su bloque [n][relleno][elementos] en el data space,
   * ya escrito al instanciar, y la celda que lo apunta. Sus cadenas, en la zona
   * estática; sus clusters, con clusterConstante.
   */
  const arrayConstante = (t: ArrayType, valoresAnidados: Value) => {
    const el = arrayElement(t.array);
    const celda = staticBuffer(4, 4);
    const { sizes, elements: valores } = flattenArrayValue(valoresAnidados, dimensionsOf(t), undefined);
    if (!valores.length) return celda;
    const b = staticBuffer(ARRAY_HEADER_BYTES + valores.length * el.tam);
    sizes.forEach((size, dimension) => datosFijos.push({ desde: b + dimension * SECOND_SIZE_OFFSET, bytes: i32(size) }));
    datosFijos.push({ desde: celda, bytes: i32(b) });
    valores.forEach((v, i) => {
      const dir = b + ARRAY_HEADER_BYTES + i * el.tam;
      if (t.array === "string") constantes.push({ celda: dir, bytes: bloqueCadena(String(v ?? "")) });
      else if (esCluster(t.array)) clusterConstante(t.array, v, dir);
      else datosFijos.push({ desde: dir, bytes: scalarElementBytes(t.array, el.tam, v) });
    });
    return celda;
  };
  /** Una constantOf de cluster: su bloque en el data space, ya escrito al instanciar; sus cadenas, en la zona estática. */
  const clusterConstante = (t: DataType, v: Value, dir: number | null = null): number => {
    const d = clusterLayout(t);
    const b = dir ?? staticBuffer(d.tam);
    d.campos.forEach((c, index) => {
      const x = elementValueIn(v, index, c.nombre);
      if (esCluster(c.tipo)) clusterConstante(c.tipo, x, b + c.off);
      else if (c.tipo === "string") constantes.push({ celda: b + c.off, bytes: bloqueCadena(String(x ?? "")) });
      else datosFijos.push({ desde: b + c.off, bytes: scalarBytes(c.tipo, x) });
    });
    return b;
  };
  // Manejo automático de errores, activo de fábrica (OVI Properties ▸ Execution).
  const autoErrores = g.vi?.execution?.["automatic-errors"] !== false;
  const valor = new Map<string, CarriedValue>();
  const controles: PanelObjectEntry[] = [];
  const indicadores: PanelObjectEntry[] = [];
  const errores: CompileError[] = [];

  const state: OviState = { withDecorations, cat, module, asSubOVI, instanceKey, chainIndex, g, logicalTypes, resueltos, calls, asynchronousCalls, porId, nodeOf, llegaA, esEstructura, deMarco, esFlat, esLargo, marcoEnFlat, representante, raiz, conMarcos, deArriba, arriba, clumpDe, nuevaCelda, tamMax, cadena, arrayConstante, clusterConstante, autoErrores, valor, controles, indicadores, errores, constantes, datosFijos, planes, automaticos, bufer, ids, clumpRaiz, clumps };
  // Each part is mixed in below; a part reaches another's functions only when they are called, after all are in.
  const ovi = state as OviCompilation;
  Object.assign(ovi, createPanelRegistry(ovi));
  Object.assign(ovi, createDebugHooks(ovi));
  Object.assign(ovi, createFeedbackNodes(ovi));
  Object.assign(ovi, createLocalVariables(ovi), createGlobalVariables(ovi));
  Object.assign(ovi, createNodeEmission(ovi));
  Object.assign(ovi, createLoopStructures(ovi), createCaseStructure(ovi), createEventStructures(ovi));
  Object.assign(ovi, createSequences(ovi));
  ovi.prepareEvents();
  for (const id of arriba) ovi.emitirEn(id, clumps[clumpIndexOf(clumpRaiz, id)]);
  if (errores.length) return { errores };
  return { clumps, controles, indicadores, places: { cadena, arrayConstante, clusterConstante, bufer, celda: nuevaCelda }, calls: [...calls.values()], reached: ovi.reachedStorages() };
}

/**
 * LabVIEW's Error List words for a For Loop's unwired terminal (reports/2026-12-03-for-loop-conditional-run.md Q5, Q7)
 * and for an output tunnel's unwired conditional terminal (-tunnel-modes-run.md R9), or undefined for any other port.
 * A While Loop's unwired condition keeps the general words: LabVIEW's are unmeasured.
 */
function borderTerminalProblem(g: Graph, node: DiagramNode, port: Port): string | undefined {
  if (node.tipo === "loop-count") return "For Loop: N is not wired, and there are no indexing inputs.";
  if (isConditionalTunnel(node) && port.name === CONDITION_PORT) return "Loop Tunnel: Condition terminal is not wired.";
  const isForLoopCondition = node.tipo === "loop-condition" && g.nodos.find((loop) => loop.id === node.dentro)?.tipo === "for-loop";
  return isForLoopCondition ? "For Loop: Conditional terminal is not wired" : undefined;
}

/** What is wrong with the texts of the Formula Nodes (DT-152): of each, its first fault and its line, marked where it is. */
const formulaFaults = (g: Graph, resolved: ResolvedTypes): CompileError[] =>
  g.nodos.filter(isFormulaNode).flatMap((node) => {
    const fault = formulaFault(node, resolved);
    return fault ? [{ nodo: node.id, motivo: fault.line ? `${fault.message} Line ${fault.line}: ${fault.lineText.trim()}` : fault.message }] : [];
  });

/** Why an OVI that `ejecutable` refuses cannot run: its broken wires, required inputs left unwired and untyped arrays. */
function whyNotRunnable(g: Graph, cat: Catalog, resueltos: ResolvedTypes): CompileError[] {
  const errores: CompileError[] = [...resueltos.cables.entries()].flatMap(([id, c]) => (c.roto ? [{ cable: id, motivo: c.roto }] : []));
  const llegan = wiredTerminals(g);
  for (const n of g.nodos) {
    if (cat.bloque(n.tipo).panel) continue;
    for (const p of cat.puertos(n).in) {
      if (requerido(g, n, p) && !llegan.has(`${n.id}.${p.name}`)) errores.push({ nodo: n.id, motivo: borderTerminalProblem(g, n, p) ?? `"${n.label?.text ?? n.name}" is missing a wire on its input "${p.label ?? p.name}".` });
    }
  }
  for (const { node, text } of [...caseStructureProblems(g, resueltos), ...dynamicEventProblems(g, resueltos)]) errores.push({ nodo: node, motivo: text });
  errores.push(...formulaFaults(g, resueltos));
  errores.push(...g.nodos.filter(isUnlinkedReference).map((node) => ({ nodo: node.id, motivo: UNLINKED_REFERENCE_REASON })));
  errores.push(...invokeNodeProblems(g).map(({ node, text }) => ({ nodo: node, motivo: text })));
  for (const register of partlyInitializedRegisters(g)) errores.push({ nodo: register.id, motivo: PARTLY_INITIALIZED_REASON });
  // DT-060: an array with no element has no type to emit, nor has whatever receives it.
  for (const n of undefinedArrayNodes(g)) errores.push({ nodo: n.id, motivo: `"${n.label?.text ?? n.name}" is an array with no element: its type is undefined.` });
  for (const id of nodesWithUndefinedInput(g, resueltos)) {
    const n = g.nodos.find((node) => node.id === id);
    errores.push({ nodo: id, motivo: `"${n?.label?.text ?? n?.name}" receives an array with no element: its type is undefined.` });
  }
  return errores;
}
