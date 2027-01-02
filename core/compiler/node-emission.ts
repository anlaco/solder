// How one node is emitted into its clump: its emitting context, the cells that carry a value to another clump, and the error chain through a node.
// Part of compileOVI (compile-ovi.ts): `ovi` is the state of the OVI being compiled, shared by its parts; a part
// calls another's functions through it, when they are called.

import { groupReference, renewedWith } from "./clone-data.ts";
import { staticRefnum } from "./ovi-targets.ts";
import { ERROR_HANDLERS, FILE_FUNCTIONS, PANEL_CONTROLS, VISA_FUNCTIONS, daqTaskCoercion, escalar, labelTextOf } from "./node-kinds.ts";
import { callMemory } from "./runtime-functions.ts";
import { dimensionSize, elementCount, isByReference, reserveArray } from "./memory-ops.ts";
import { ERROR_FIELDS, constantOf } from "./constants.ts";
import { callSubOVI, storeInSlot, subOVIControl } from "./subovi-calls.ts";
import { valueKeptBy, writeIndicator } from "./panel-io.ts";
import { LOCAL_VARIABLE } from "../model/local-variable.ts";
import { GLOBAL_VARIABLE } from "../model/global-variable.ts";
import { dimensionsOf, esArray, iguales } from "../model/types.ts";
import { ins, opcode } from "./instructions.ts";
import { coercion, convertValue, valueTypeOf, wasmTypeOf } from "./wasm-types.ts";
import { variantCoercion } from "./nodes/variants.ts";
import { DEFAULT_CHART_HISTORY } from "../model/chart-history.ts";
import { NODE_EMITTERS } from "./node-table.ts";
import { automaticErrorDialog } from "./nodes/error-dialogs.ts";
import { FEEDBACK_NODE } from "../model/feedback-node.ts";
import { elementByValue } from "./memory-ops.ts";
import { AGGREGATE_EMITTERS, comparesAggregates } from "./nodes/compare-aggregates.ts";
import { withTimeStamps } from "./nodes/time.ts";
import { isLifted, liftedFunction } from "./nodes/lifted-function.ts";
import type { Port } from "../model/catalog-shapes.ts";
import type { DiagramNode, NodeId } from "../model/graph-shapes.ts";
import type { ArrayType, DataType } from "../model/types.ts";
import type { FunctionBody, NodeEmission, NodeEmitter, Temporal } from "./compiler-shapes.ts";
import type { AsynchronousCall } from "./asynchronous-calls.ts";
import type { CarriedValue, OviCompilation } from "./ovi-compilation.ts";
import type { Instruction, ValueType } from "./wasm-encoder.ts";

/** What emitting one node needs: the node, its ports and their types, its inputs, and new locals of its body. */
export interface NodeContext {
  n: DiagramNode;
  entradas: Port[];
  salidas: Port[];
  tIn(i: number): DataType;
  tOut(j: number): DataType;
  logicalTIn(i: number): DataType;
  logicalTOut(j: number): DataType;
  nuevoLocal: Temporal;
  entrada(i: number): Instruction[];
  cableada(i: number): boolean;
  labelOf(i: number): string;
  nombre: string | undefined;
}

/** What createNodeEmission adds to the OVI being compiled. */
export interface NodeEmissionPart {
  /** The outputs another clump reads, by `node.port`. */
  cruzan: Set<string>;
  contexto(id: NodeId, k: FunctionBody): NodeContext;
  crossingCell(wasmType: ValueType | null | undefined): number;
  storeCrossing(v: CarriedValue): Instruction[];
  loadCrossing(v: CarriedValue): Instruction[];
  dejar(k: FunctionBody, id: NodeId, puerto: string, l: number, vt: ValueType | null): void;
  emitirNodo(id: NodeId, k: FunctionBody): void;
  pasaError(e: NodeEmission, salidas: Port[], ie: number, oe: number, trabajo: Instruction[]): Instruction[];
}

/** The emitter of a node by what is wired to it: arrays and clusters compared whole, or one by one, or the function's own, `emit`. */
const emitterFor = (e: NodeEmission, emit: NodeEmitter): NodeEmitter => (comparesAggregates(e) ? AGGREGATE_EMITTERS[e.nodo.tipo] : isLifted(e) ? liftedFunction(emit) : emit);

/** The panel blocks that are indicators: what reaches their terminal is written, never read. */
const INDICATOR_BLOCKS = new Set(["indicator", "bool-indicator", "str-indicator", "cluster-indicator", "arr-indicator", "visa-indicator", "path-indicator", "refnum-indicator", "daq-name-indicator", "variant-indicator", "map-indicator", "set-indicator", "time-stamp-indicator", "listbox-indicator", "multicolumn-listbox-indicator", "table-indicator", "tab-indicator", "tree-indicator", "waveform-chart", "waveform-graph", "xy-graph"]);

export function createNodeEmission(ovi: OviCompilation): NodeEmissionPart {
  const { cat, module, asSubOVI, instanceKey, asynchronousCalls, chainIndex, g, logicalTypes, resueltos, calls, nodeOf, llegaA, clumpDe, nuevaCelda, cadena, arrayConstante, clusterConstante, autoErrores, valor, errores, automaticos, bufer } = ovi;
  // The other parts' functions are looked up when they are called: those parts are added to `ovi` after this one.
  const debugHook: OviCompilation["debugHook"] = (...args) => ovi.debugHook(...args);
  const registerControlReference: OviCompilation["registerControlReference"] = (...args) => ovi.registerControlReference(...args);
  const registerIndicator: OviCompilation["registerIndicator"] = (...args) => ovi.registerIndicator(...args);
  const linkPanelObject: OviCompilation["linkPanelObject"] = (...args) => ovi.linkPanelObject(...args);
  // What a Property Node needs to read and write Value inside the module (DT-126 §6).
  const panelValue: NodeEmission["panelValue"] = { target: (...args) => ovi.panelValueTarget(...args), register: (...args) => ovi.registerPanelValue(...args), valueChange: ({ node }) => ovi.valueChangeOf(node.id) };

  /** The OVI that makes the call of a Start Asynchronous Call: compileOVI compiled each before it emits anything. */
  function asynchronousCallOf(id: NodeId): AsynchronousCall {
    const call = asynchronousCalls.get(id);
    if (!call) throw new Error(`What makes the asynchronous call of node ${id} has not been compiled.`);
    return call;
  }

  const oviReferences: Omit<NodeEmission["oviReferences"], "asynchronousCall"> = {
    table: module.references.table, staticRefnum: (callee) => staticRefnum(module, callee),
    opensOthers: () => { module.references.opens = true; },
    reachesPanels: () => { module.references.invokes = true; },
    stopsRuns: () => { module.references.stops = true; },
    takesCallAt: (places) => { module.references.asynchronousCalls.set(instanceKey, places); },
  };

  // The outputs another clump reads need a crossing cell.
  const cruzan = new Set<string>(g.cables.filter((c) => clumpDe(c.de.nodo) !== clumpDe(c.a.nodo)).map((c) => `${c.de.nodo}.${c.de.puerto}`));

  /** Lo que hace falta para emitir un nodo en el clump `k`. */
  function contexto(id: NodeId, k: FunctionBody): NodeContext {
    const n = nodeOf(id);
    const { in: entradas, out: salidas } = cat.puertos(n);
    // A node is emitted only when its terminals' types are known (emitirNodo refuses one that is not escalar), so
    // they are taken as types here; a wireless indicator, whose type may be unknown, is never emitted.
    const tIn = (i: number) => resueltos.entradas.get(`${id}.${entradas[i].name}`) as DataType;
    const tOut = (j: number) => resueltos.salidas.get(`${id}.${salidas[j].name}`) as DataType;
    const logicalTIn = (i: number) => logicalTypes.entradas.get(`${id}.${entradas[i].name}`) as DataType;
    const logicalTOut = (j: number) => logicalTypes.salidas.get(`${id}.${salidas[j].name}`) as DataType;
    const nuevoLocal = (vt: ValueType) => k.locales.push(vt) - 1;
    const entrada = (i: number): Instruction[] => {
      const c = llegaA.get(`${id}.${entradas[i].name}`);
      if (!c) return constantOf(tIn(i), entradas[i].default ?? 0);
      const t = resueltos.salidas.get(`${c.de.nodo}.${c.de.puerto}`) as DataType;
      const v = valor.get(`${c.de.nodo}.${c.de.puerto}`);
      // El nodo de origen ya dio un error: no hay valor, y el OVI no se emitirá.
      if (!v) return [];
      const leer = v.clump === k ? [ins("local.get", v.local)] : readAcrossFunctions(v, t);
      // Un array con otro tipo de arrayElement se convierte entero en un búfer propio:
      // el punto de coerción de LabVIEW (DT-042).
      const into = tIn(i);
      if (esArray(t) && esArray(into) && !iguales(t.array, into.array)) return convertirArray(t, into, leer);
      const from = logicalTypes.salidas.get(`${c.de.nodo}.${c.de.puerto}`);
      return variantCoercion(from, labelAt(id, entradas[i].name), logicalTIn(i), leer, { celda: nuevaCelda, cadena, temporal: nuevoLocal }) ?? daqTaskCoercion(from, logicalTIn(i), leer) ?? [...leer, ...coercion(t, tIn(i))];
    };
    /** Copia el array que deja `origen` a una celda nueva, convirtiendo cada arrayElement de `desde.array` a `hacia.array`. */
    const convertirArray = (desde: ArrayType, hacia: ArrayType, origen: Instruction[]): Instruction[] => {
      const [ed, eh] = [desde.array, hacia.array];
      const conv = convertValue(ed, eh);
      if (isByReference(ed) || isByReference(eh) || conv === null) throw new Error(`An array of ${JSON.stringify(ed)} cannot be converted into one of ${JSON.stringify(eh)}.`);
      const [elD, elH] = [elementByValue(ed), elementByValue(eh)];
      const celda = nuevaCelda();
      const [h, n, o, d, j] = Array.from({ length: 5 }, () => nuevoLocal("i32"));
      const g = (l: number) => ins("local.get", l);
      // The converted array keeps the sizes of the original, whatever its dimensions.
      const tamanos = Array.from({ length: dimensionsOf(desde) }, () => nuevoLocal("i32"));
      return [
        ...origen, ins("local.set", h), ...elementCount(desde, h, nuevoLocal), ins("local.set", n), g(h), callMemory("datos8"), ins("local.set", o),
        ...tamanos.flatMap((tamano, dimension) => [...dimensionSize(h, dimension, nuevoLocal), ins("local.set", tamano)]),
        ...reserveArray(hacia, celda, tamanos, nuevoLocal), ins("local.set", d),
        ins("i32.const", 0), ins("local.set", j), ins("block"), ins("loop"), g(j), g(n), ins("i32.ge_s"), ins("br_if", 1),
        g(d), g(j), ins("i32.const", elH.tam), ins("i32.mul"), ins("i32.add"),
        g(o), g(j), ins("i32.const", elD.tam), ins("i32.mul"), ins("i32.add"), ins(elD.carga), ...conv, ins(elH.guarda),
        g(j), ins("i32.const", 1), ins("i32.add"), ins("local.set", j), ins("br", 0), ins("end"), ins("end"),
        ins("i32.const", celda),
      ];
    };
    const cableada = (i: number) => llegaA.has(`${id}.${entradas[i].name}`);
    return { n, entradas, salidas, tIn, tOut, logicalTIn, logicalTOut, nuevoLocal, entrada, cableada, labelOf: (i: number) => labelAt(id, entradas[i].name), nombre: n.label?.text ?? n.name };
  }

  /**
   * The label of the data that a terminal takes: its control's, when it is wired straight from one. How a label goes on through
   * a tunnel or a function is not measured, and there it has none (DT-147).
   */
  function labelAt(id: NodeId, terminal: string): string {
    const source = llegaA.get(`${id}.${terminal}`)?.de.nodo;
    return source !== undefined && PANEL_CONTROLS.includes(nodeOf(source).tipo) ? labelTextOf(nodeOf(source)) : "";
  }

  /**
   * A cell of the data space for a value that crosses from one clump to another. It is memory and
   * not a WebAssembly global because every thread of the pool has globals of its own but shares
   * the memory (DT-063 §1): the clump that reads the value may run on another thread.
   */
  const crossingCell = (wasmType: ValueType | null | undefined): number => {
    const bytes = wasmType === "i64" || wasmType === "f64" ? 8 : 4;
    return bufer(bytes, bytes);
  };
  /**
   * Reads the value `v`, of type `t`, from a function other than the one that produced it —a clump of a subplan, or
   * the loop that calls it—: it goes through a cell of the data space. It is stored at the end of what its function
   * has emitted so far, which comes before the call to the subplan that reads it. Every reader stores it again unless
   * it was stored where it was produced: the first reader may be inside a frame of a Case, and a store emitted there
   * never runs for a reader in another frame.
   */
  function readAcrossFunctions(v: CarriedValue, t: DataType): Instruction[] {
    v.wasmType ??= wasmTypeOf(t);
    v.cell ??= crossingCell(v.wasmType);
    if (!v.storedWhereProduced) v.clump.cuerpo.push(...storeCrossing(v));
    return loadCrossing(v);
  }
  const storeCrossing = (v: CarriedValue): Instruction[] => [ins("i32.const", v.cell ?? 0), ins("local.get", v.local), ins(opcode(`${v.wasmType}.store`))];
  const loadCrossing = (v: CarriedValue): Instruction[] => [ins("i32.const", v.cell ?? 0), ins(opcode(`${v.wasmType}.load`))];

  /** The value of an output is in the local `l`; if another clump reads it, also in a crossing cell. */
  function dejar(k: FunctionBody, id: NodeId, puerto: string, l: number, vt: ValueType | null): void {
    const v: CarriedValue = { local: l, clump: k, wasmType: vt };
    if (cruzan.has(`${id}.${puerto}`)) {
      v.cell = crossingCell(vt);
      v.storedWhereProduced = true;
      k.cuerpo.push(...storeCrossing(v));
    }
    valor.set(`${id}.${puerto}`, v);
  }

  /**
   * A wired indicator: in the top-level OVI, written into its record of the panel. In a subOVI, a connector indicator
   * leaves its value in its slot for the caller and any other one goes nowhere, unless a local reaches it, which shares
   * its value (DT-111 §3).
   */
  function emitIndicator(id: NodeId, k: FunctionBody, context: NodeContext): void {
    const { n, tIn, logicalTIn, nuevoLocal } = context;
    const kept = () => valueKeptBy(n, context.entrada(0), nuevoLocal);
    if (asSubOVI && ovi.reachedByLocal(id)) {
      k.cuerpo.push(...ovi.writeSubOVIObject(emissionOf(context)));
      return;
    }
    if (asSubOVI) {
      const slot = n.name === undefined ? undefined : asSubOVI.get(n.name);
      if (slot) k.cuerpo.push(...storeInSlot(tIn(0), slot, kept(), nuevoLocal));
      return;
    }
    const historyLength = n.tipo === "waveform-chart" ? Number(n.config?.historyLength ?? DEFAULT_CHART_HISTORY) : null;
    const { record, slot } = registerIndicator(id, tIn(0), logicalTIn(0), historyLength);
    k.cuerpo.push(...writeIndicator(record, slot, tIn(0), kept(), nuevoLocal, historyLength), ...debugHook(id, []));
  }

  /** The emitting context a node emitter is given (compiler-shapes.ts NodeEmission). */
  function emissionOf({ n, tIn, tOut, logicalTIn, logicalTOut, entrada, cableada, labelOf, nuevoLocal }: NodeContext): NodeEmission {
    const firstCallFlag = (flag = bufer(4, 4)): number => {
      module.firstCallFlags.push(flag);
      renewedWith(module, () => [ins("i32.const", flag), ins("i32.const", 0), ins("i32.store")]);
      return flag;
    };
    return { nodo: n, cat, tIn, tOut, logicalTIn, logicalTOut, entrada, cableada, labelOf, temporal: nuevoLocal, celda: nuevaCelda, cadena, bufer, clusterConstante, arrayConstante, chainIndex, stopsRuns: module.references.stoppable !== null, groupReference: (plan) => groupReference(module, plan), firstCallFlag, linkPanelObject, panelValue, registerControlReference, eventStructureAround: () => ovi.eventStructureAround(n.id), reinitialize: ovi.reinitialize, oviReferences: { ...oviReferences, asynchronousCall: () => asynchronousCallOf(n.id) } };
  }

  /** The emitter of node `n`: its own part's for a subOVI call, a Feedback Node, a variable or a subOVI's control; else the table's. */
  function emitterOf(id: NodeId, n: DiagramNode): NodeEmitter | undefined {
    if (n.tipo === "subvi") return (e) => callSubOVI(e, subOVIInstanceOf(id));
    if (n.tipo === FEEDBACK_NODE) return ovi.emitFeedbackRead;
    if (n.tipo === LOCAL_VARIABLE) return ovi.emitLocalVariable;
    if (n.tipo === GLOBAL_VARIABLE) return ovi.emitGlobalVariable;
    if (asSubOVI && PANEL_CONTROLS.includes(n.tipo)) {
      const read = ovi.reachedByLocal(id) ? ovi.readSubOVIObject : (e: NodeEmission) => subOVIControl(e, n.name === undefined ? undefined : asSubOVI.get(n.name));
      return (e) => valueKeptBy(n, read(e), e.temporal);
    }
    return NODE_EMITTERS[n.tipo];
  }

  /** The subOVI instance a subvi node calls: compileOVI compiled each before it emits anything. */
  function subOVIInstanceOf(id: NodeId) {
    const instance = calls.get(id);
    if (!instance) throw new Error(`The subOVI of node ${id} has not been compiled.`);
    return instance;
  }

  /**
   * Whether the Run leaves a panel object as it is. An indicator with no wire is not written, as in LabVIEW, and its type may be unknown (a chart's).
   * A control in a frame of a Disable structure that is not active is not read (DT-150), though the panel still has it.
   */
  function keepsItsValue(id: NodeId, { n, tOut, logicalTOut }: NodeContext): boolean {
    if (INDICATOR_BLOCKS.has(n.tipo)) return !llegaA.has(`${id}.value`);
    if (!n.config?.leftOut) return false;
    if (!asSubOVI && PANEL_CONTROLS.includes(n.tipo) && escalar(tOut(0))) ovi.registerControl(id, tOut(0), logicalTOut(0));
    return true;
  }

  function emitirNodo(id: NodeId, k: FunctionBody): void {
    const context = contexto(id, k);
    const { n, entradas, salidas, tIn, tOut, logicalTOut, nombre } = context;
    const isIndicator = INDICATOR_BLOCKS.has(n.tipo);
    if (keepsItsValue(id, context)) return;
    const tiposNodo = [...entradas.map((_, i) => tIn(i)), ...salidas.map((_, j) => tOut(j))];
    if (tiposNodo.some((t) => !escalar(t))) {
      errores.push({ nodo: id, motivo: `"${nombre}" carries a type the compiler cannot emit yet.` });
      return;
    }
    if (isIndicator) return emitIndicator(id, k, context);
    // VISA and the file functions are served by the same I/O (the editor's I/O process).
    // VISA's Property Node too (DT-072 §5).
    if (VISA_FUNCTIONS.has(n.tipo) || FILE_FUNCTIONS.has(n.tipo) || (n.tipo === "property-node" && n.config?.class === "Instr") || n.tipo === "call-library") module.usesInstrumentIo = true;
    const emitir = emitterOf(id, n);
    if (!emitir) {
      errores.push({ nodo: id, motivo: `The compiler cannot emit "${nombre}" (${n.tipo}) yet.` });
      return;
    }
    const e = emissionOf(context);
    if (!asSubOVI && PANEL_CONTROLS.includes(n.tipo)) e.controlRecord = ovi.registerControl(id, tOut(0), logicalTOut(0));
    try {
      const b = cat.bloque(n.tipo);
      const ie = entradas.findIndex((p) => p.name === "error-in");
      const oe = salidas.findIndex((p) => p.name === "error-out");
      const emitted = emitterFor(e, withTimeStamps(n.tipo, emitir));
      if (b["pasa-error"] && ie >= 0 && oe >= 0) k.cuerpo.push(...pasaError(e, salidas, ie, oe, emitted(e)));
      else k.cuerpo.push(...emitted(e));
    } catch (fallo) {
      errores.push({ nodo: id, motivo: (fallo as Error).message });
      return;
    }
    leaveOutputs(id, k, context);
  }

  /**
   * The node's outputs, on the stack after its code, into locals: left for their wires and reported to the debugger.
   * Automatic error handling (DT-043): an unwired error out that carries an error stops the OVI and counts it.
   */
  function leaveOutputs(id: NodeId, k: FunctionBody, { n, salidas, tOut, nuevoLocal }: NodeContext): void {
    const locs = salidas.map((_, j) => nuevoLocal(valueTypeOf(tOut(j))));
    for (let j = locs.length - 1; j >= 0; j--) k.cuerpo.push(ins("local.set", locs[j]));
    salidas.forEach((p, j) => dejar(k, id, p.name, locs[j], wasmTypeOf(tOut(j))));
    k.cuerpo.push(...debugHook(id, salidas.map((p, j) => ({ port: p.name, type: tOut(j), local: locs[j] }))));
    const oe = salidas.findIndex((p) => p.name === "error-out");
    if (oe >= 0 && autoErrores && !ERROR_HANDLERS.has(n.tipo) && !g.cables.some((c) => c.de.nodo === id && c.de.puerto === "error-out")) {
      k.cuerpo.push(...automaticErrorDialog({ temporal: nuevoLocal, bufer, stopsRuns: module.references.stoppable !== null }, locs[oe], automaticos.push(id) - 1));
    }
  }

  /**
   * El envoltorio de una función con «error in» y «error out» (DT-043, medido en
   * LabVIEW): con status TRUE a la entrada no trabaja, sus salidas dan el valor
   * por defecto y «error out» es el mismo cluster; si no, trabaja (`trabajo`
   * deja sus salidas en la pila, «error out» incluido).
   */
  function pasaError(e: NodeEmission, salidas: Port[], ie: number, oe: number, trabajo: Instruction[]): Instruction[] {
    const locs = salidas.map((_, j) => e.temporal(valueTypeOf(e.tOut(j))));
    const x = e.temporal("i32");
    const c = [...e.entrada(ie), ins("local.tee", x), ins("i32.load", ERROR_FIELDS.status), ins("if")];
    salidas.forEach((_, j) => c.push(...(j === oe ? [ins("local.get", x)] : constantOf(e.tOut(j), 0)), ins("local.set", locs[j])));
    c.push(ins("else"), ...trabajo);
    for (let j = locs.length - 1; j >= 0; j--) c.push(ins("local.set", locs[j]));
    c.push(ins("end"), ...locs.map((l) => ins("local.get", l)));
    return c;
  }

  return { cruzan, contexto, crossingCell, storeCrossing, loadCrossing, dejar, emitirNodo, pasaError };
}
