// The Local Variable (DT-111): a second door to the value of one control or indicator of the OVI. In the top-level OVI
// that value is the object's record in the panel memory (DT-063 §10); in a subOVI, the instance's storage of it. Part of
// compileOVI (compile-ovi.ts): `ovi` is the state of the OVI being compiled, shared by its parts.

import { linkedObject, localVariableProblems, localsOf, writesItsObject } from "../model/local-variable.ts";
import { METHOD, isInvokeOf } from "../model/invoke-node.ts";
import { inMemory } from "../model/types.ts";
import { defaultValueCode } from "./subovi-calls.ts";
import { createSubOVIPanel, readShared, writeShared } from "./subovi-panel.ts";
import { DEFAULT_CHART_HISTORY } from "../model/chart-history.ts";
import { PANEL_RECORD } from "./panel-memory.ts";
import { mechanicalAction, readControl, valueKeptBy, writeIndicator } from "./panel-io.ts";
import { PANEL_CONTROLS } from "./node-kinds.ts";
import { ins } from "./instructions.ts";
import { atomicLoad } from "./memory-ops.ts";
import { valueTypeOf } from "./wasm-types.ts";
import type { Catalog } from "../model/catalog-shapes.ts";
import type { DiagramNode, Graph, NodeId } from "../model/graph-shapes.ts";
import type { DataType } from "../model/types.ts";
import type { CompileError, NodeEmission } from "./compiler-shapes.ts";
import type { OviCompilation } from "./ovi-compilation.ts";
import type { SharedStorage } from "./subovi-panel.ts";
import type { Instruction } from "./wasm-encoder.ts";

/** What createLocalVariables adds to the OVI being compiled. */
export interface LocalVariables {
  emitLocalVariable(node: NodeEmission): Instruction[];
  reachedByLocal(id: NodeId): boolean;
  readSubOVIObject(node: NodeEmission): Instruction[];
  writeSubOVIObject(node: NodeEmission): Instruction[];
  /** Where the subOVI keeps each of its panel objects that somebody else reaches by name (DT-184). */
  reachedStorages(): SharedStorage[];
  /** Gives the panel object `link` its default again: Reinitialize To Default. */
  reinitialize(link: string, node: NodeEmission): Instruction[];
}

const CHART = "waveform-chart";
/** The name LabVIEW gives a VI not saved yet, which a local's error quotes when the OVI has no name. */
const UNTITLED_OVI_NAME = "Untitled 1";

/**
 * What breaks OVI `g` because of its locals (DT-111 §4), as the compiler's errors. They come before the type errors: a
 * local with no item leaves its wire untyped, which would hide why.
 */
export function localVariableErrors(g: Graph, cat: Catalog, oviName: string | undefined): CompileError[] {
  const problems = localVariableProblems(g, {
    oviName: oviName ?? UNTITLED_OVI_NAME,
    mechanicalActionOf: (object) => mechanicalAction(cat, object),
    isWired: (local) => g.cables.some((wire) => wire.de.nodo === local.id || wire.a.nodo === local.id),
  });
  return problems.map((problem) => ({ nodo: problem.node, motivo: problem.text }));
}

export function createLocalVariables(ovi: OviCompilation): LocalVariables {
  const { g } = ovi;

  /** The panel object a local links; the compiler refuses a local with none before it emits anything. */
  function objectOf(local: DiagramNode): DiagramNode {
    const object = linkedObject(g, local);
    if (!object) throw new Error(`Local Variable "${local.name}" names no control or indicator of the panel.`);
    return object;
  }
  /** The panel object an Invoke Node links; one that is not there breaks the OVI before anything is emitted. */
  function objectNamed(name: string): DiagramNode {
    const object = g.nodos.find((node) => node.name === name);
    if (!object) throw new Error(`The panel has no "${name}".`);
    return object;
  }
  const historyOf = (object: DiagramNode): number | null => (object.tipo === CHART ? Number(object.config?.historyLength ?? DEFAULT_CHART_HISTORY) : null);

  /**
   * A local of the top-level OVI. A control's local reads as its terminal does, and writes into its record, which the
   * host reads back and shows (Q1). An indicator's local writes as its terminal does, a chart's into its history (Q8),
   * and reads the record the host filled with the shown value before the Run (Q2), or a chart's last write.
   */
  function emitTopLevelLocal(e: NodeEmission): Instruction[] {
    const local = e.nodo;
    const object = objectOf(local);
    const isControl = PANEL_CONTROLS.includes(object.tipo);
    const writes = writesItsObject(local);
    const type = writes ? e.tIn(0) : e.tOut(0);
    const logicalType = writes ? e.logicalTIn(0) : e.logicalTOut(0);
    if (isControl) {
      const record = ovi.registerControl(object.id, type, logicalType, { writtenByDiagram: writes });
      if (writes) return writeIndicator(record, ovi.panelRecordOf(object.id, type).slot, type, valueKeptBy(object, e.entrada(0), e.temporal), e.temporal);
      return readControl({ ...e, nodo: object, controlRecord: record });
    }
    const historyLength = historyOf(object);
    const { record, slot } = ovi.registerIndicator(object.id, type, logicalType, historyLength, { readByLocal: !writes });
    if (writes) return writeIndicator(record, slot, type, valueKeptBy(object, e.entrada(0), e.temporal), e.temporal, historyLength);
    if (historyLength) return readLastChartPoint(record, slot, type, historyLength);
    return readControl({ ...e, nodo: object, controlRecord: record });
  }

  // In a subOVI, the objects a local reaches keep the value their terminal and their locals share (subovi-panel.ts).
  const reachedByLocals = new Set(localsOf(g).map((local) => linkedObject(g, local)?.id).filter(Boolean));
  for (const node of g.nodos) if (isInvokeOf(node, METHOD.reinitialize) && node.config?.link) reachedByLocals.add(objectNamed(node.config.link).id);
  const panelObjects = () => g.nodos.filter(({ tipo }) => ovi.cat.bloque(tipo).panel);
  /** The type of a panel object in the diagram: its terminal's, or its own when nothing says it. */
  function typeOfObject(object: DiagramNode): DataType {
    const { in: inputs, out: outputs } = ovi.cat.puertos(object);
    const [port, types] = outputs.length ? [outputs[0], ovi.logicalTypes.salidas] : [inputs[0], ovi.logicalTypes.entradas];
    return (types.get(`${object.id}.${port.name}`) ?? object.config?.type ?? port.type) as DataType;
  }
  const subOVIPanel = createSubOVIPanel(ovi);
  const subOVIStorage = (object: DiagramNode, type: DataType, logicalType: DataType) => subOVIPanel.storageOf(object, { type, logicalType }, object.name === undefined ? undefined : ovi.asSubOVI?.get(object.name));

  /** A local of a subOVI: it reads and writes the storage its object's terminal shares (Q4). */
  function emitSubOVILocal(e: NodeEmission): Instruction[] {
    const object = objectOf(e.nodo);
    if (writesItsObject(e.nodo)) return writeShared(subOVIStorage(object, e.tIn(0), e.logicalTIn(0)), valueKeptBy(object, e.entrada(0), e.temporal), e);
    return valueKeptBy(object, readShared(subOVIStorage(object, e.tOut(0), e.logicalTOut(0)), e), e.temporal);
  }

  return {
    emitLocalVariable: (e) => (ovi.asSubOVI ? emitSubOVILocal(e) : emitTopLevelLocal(e)),
    /** Whether a local of this subOVI reaches panel object `id`, whose terminal then goes through the shared storage. */
    reachedByLocal: (id) => ovi.module.references.reachesPanels || reachedByLocals.has(id),
    reachedStorages: () => (ovi.asSubOVI && ovi.module.references.reachesPanels ? panelObjects().map((object) => { const type = typeOfObject(object); return subOVIStorage(object, inMemory(type), type); }) : []),
    reinitialize(link, e) {
      const object = objectNamed(link);
      const logicalType = typeOfObject(object);
      const [type, value] = [inMemory(logicalType), defaultValueCode(e, logicalType, object.config?.value)];
      if (ovi.asSubOVI) return writeShared(subOVIStorage(object, type, logicalType), value, e);
      if (PANEL_CONTROLS.includes(object.tipo)) return writeIndicator(ovi.registerControl(object.id, type, logicalType, { writtenByDiagram: true }), ovi.panelRecordOf(object.id, type).slot, type, value, e.temporal);
      if (historyOf(object) !== null) throw new Error("Reinitialize To Default of a chart cannot run yet.");
      const { record, slot } = ovi.registerIndicator(object.id, type, logicalType);
      return writeIndicator(record, slot, type, value, e.temporal);
    },
    /** A subOVI control's terminal, reached by a local: its shared value. */
    readSubOVIObject: (e) => readShared(subOVIStorage(e.nodo, e.tOut(0), e.logicalTOut(0)), e),
    /** A subOVI indicator's terminal, reached by a local: written into its shared value, the caller's slot if it has one. */
    writeSubOVIObject: (e) => writeShared(subOVIStorage(e.nodo, e.tIn(0), e.logicalTIn(0)), valueKeptBy(e.nodo, e.entrada(0), e.temporal), e),
  };
}

/**
 * A chart's last point: the slot of its last write in the ring, `(writes − 1) mod history` (Q8: a chart's local reads
 * the last value written, a scalar). A chart with no write yet reads its first slot, zero.
 */
function readLastChartPoint(record: number, slot: number, type: DataType, historyLength: number): Instruction[] {
  const at = (offset: number) => [ins("i32.const", record + offset)];
  const lastSlot = [
    ...at(PANEL_RECORD.version), ins("i32.atomic.load"), ins("i32.const", historyLength - 1), ins("i32.add"),
    ins("i32.const", historyLength), ins("i32.rem_u"), ins("i32.const", slot), ins("i32.mul"),
    ins("i32.const", record + PANEL_RECORD.value), ins("i32.add"),
  ];
  return [...lastSlot, ...atomicLoad(valueTypeOf(type))];
}
