// The panel's records, and the panel objects a Property Node or a control reference links (DT-063 §10, DT-072).
// Part of compileOVI (compile-ovi.ts): `ovi` is the state of the OVI being compiled, shared by its parts; a part
// calls another's functions through it, when they are called.

import { panelObjectType } from "../model/graph.ts";
import { PANEL_CONTROLS, RESOURCE_NAME_PANEL_OBJECTS } from "./node-kinds.ts";
import { panelDataOf, taskPanelData, takenApartData } from "./panel-data.ts";
import { mechanicalAction } from "./panel-io.ts";
import { PATH, esCluster, inMemory } from "../model/types.ts";
import { clusterLayout } from "./wasm-types.ts";
import { recordBytes, slotBytes } from "./panel-memory.ts";
import { LIST_SLOT_BYTES } from "./panel-layout.ts";
import { PANEL_OBJECT_BYTES, PANEL_STATE_BYTES, isMovedFlat, listSlotData, panelObjectData } from "./panel-state.ts";
import { isTab, pagesOf } from "../model/tab-control.ts";
import { listClassOf, listProperties, listPropertyValue } from "../model/list-controls.ts";
import type { DiagramNode, NodeId } from "../model/graph-shapes.ts";
import type { DataType } from "../model/types.ts";
import type { OviCompilation } from "./ovi-compilation.ts";
import type { PanelData } from "./panel-data.ts";
import type { ListClass, ListState } from "../model/list-controls.ts";
import type { ListSlot } from "./panel-state.ts";

/** A panel object's record (DT-063 §10) and the bytes each of its values takes there. */
export interface PanelSlot {
  record: number;
  slot: number;
}

/** A panel object whose Value a Property Node reads and writes inside the module (DT-126 §6). */
export interface PanelValueTarget {
  node: DiagramNode;
  logicalType: DataType | undefined;
  type: DataType | undefined;
  isControl: boolean;
  latch: boolean;
}

/** A control or an indicator of the top-level OVI as the host walks it. The keys are read by the runtime. */
export interface PanelObjectEntry extends PanelData {
  nodo: NodeId;
  name?: string;
  /** Unknown for an unwired chart, whose type comes from its wire. */
  tipo: DataType | undefined;
  record: number;
  mecanica?: string;
  historyLength?: number;
  slot?: number;
  resourceName?: true;
  path?: true;
  /** Its type in the diagram, when it holds a variant (DT-147 §4), a path in a cluster, or a map or a set (DT-179). */
  takenApartAs?: DataType;
  task?: true;
  readByLocal?: true;
  /** Its Value Change is handled by an Event Structure (DT-146): the table of who does. */
  handlers?: number;
  /** One of those events locks the panel, which a viewer expects as soon as its operator changes the control. */
  locksPanel?: true;
  writtenByDiagram?: true;
}

/** Whether the diagram reads and writes a panel object's Value through a Property Node. */
export interface PanelValueAccess {
  readsValue: boolean;
  writesValue: boolean;
}

/** What this part gives compileOVI. */
export interface PanelRegistry {
  panelRecords: Map<NodeId, PanelSlot>;
  panelRecordOf(id: NodeId, type: DataType | undefined, historyLength?: number | null): PanelSlot;
  registerControl(id: NodeId, type: DataType | undefined, logicalType: DataType | undefined, options?: { writtenByDiagram?: boolean; locksPanel?: boolean }): number;
  registerIndicator(id: NodeId, type: DataType | undefined, logicalType: DataType | undefined, historyLength?: number | null, options?: { readByLocal?: boolean }): PanelSlot;
  linkPanelObject(linkName: string | null | undefined, access: PanelValueAccess): number;
  panelValueTarget(linkName: string): PanelValueTarget | null;
  registerPanelValue(target: PanelValueTarget, access: { writes: boolean; reads: boolean }): PanelSlot;
  registerControlReference(linkName: string | null | undefined): number;
}

/** The panel objects whose Value is not their record: a chart's is its history, a graph's its data. */
const HOST_VALUE_OBJECTS = new Set(["waveform-chart", "waveform-graph", "xy-graph"]);

export function createPanelRegistry(ovi: OviCompilation): PanelRegistry {
  const { cat, module, asSubOVI, g, nodeOf, controles, indicadores } = ovi;

  // The panel's records, by node id (DT-063 §10): made when a control or a wired indicator is emitted, or
  // earlier by a Property Node linked to it (DT-072), which may come first and may link an unwired indicator.
  const panelRecords = new Map<NodeId, PanelSlot>();
  /** The record of panel object `id`, whose value is of `type` (a chart keeps `historyLength` of them). */
  function panelRecordOf(id: NodeId, type: DataType | undefined, historyLength: number | null = null): PanelSlot {
    const known = panelRecords.get(id);
    if (known) return known;
    const slot = slotBytes(type, esCluster(type) ? clusterLayout(type).tam : undefined);
    const created = { record: module.bufer(recordBytes(slot, historyLength ?? 1), 8), slot };
    panelRecords.set(id, created);
    return created;
  }
  /**
   * An indicator of the top-level OVI, listed once for the host to walk; returns its record. `readByLocal` marks one a
   * Local Variable reads (DT-111), whose record the host fills with the value the panel shows before the Run.
   */
  function registerIndicator(id: NodeId, type: DataType | undefined, logicalType: DataType | undefined, historyLength: number | null = null, { readByLocal = false } = {}): PanelSlot {
    const { record, slot } = panelRecordOf(id, type, historyLength);
    let entry = indicadores.find((indicator) => indicator.nodo === id);
    if (!entry) {
      const n = nodeOf(id);
      entry = { nodo: id, name: n.name, tipo: type, record, ...(historyLength && { historyLength, slot }), ...panelDataOf(type, logicalType), ...(RESOURCE_NAME_PANEL_OBJECTS.has(n.tipo) && { resourceName: true }), ...(logicalType === PATH && { path: true }), ...takenApartData(logicalType), ...taskPanelData(logicalType) };
      indicadores.push(entry);
    }
    if (readByLocal) entry.readByLocal = true;
    return { record, slot };
  }
  /**
   * A control of the top-level OVI, listed once for the host to write what the editor sends into its record; returns the
   * record. `writtenByDiagram` marks a control a Local Variable writes (DT-111), whose record the host also reads back.
   */
  function registerControl(id: NodeId, type: DataType | undefined, logicalType: DataType | undefined, { writtenByDiagram = false, locksPanel = false } = {}): number {
    const { record } = panelRecordOf(id, type);
    let entry = controles.find((control) => control.nodo === id);
    if (!entry) {
      const n = nodeOf(id);
      entry = { nodo: id, name: n.name, tipo: type, mecanica: mechanicalAction(cat, n), record, ...panelDataOf(type, logicalType), ...(RESOURCE_NAME_PANEL_OBJECTS.has(n.tipo) && { resourceName: true }), ...(logicalType === PATH && { path: true }), ...takenApartData(logicalType), ...taskPanelData(logicalType) };
      const handled = ovi.valueChangeOf(id);
      if (handled) entry.handlers = handled.handlers;
      controles.push(entry);
    }
    if (writtenByDiagram) entry.writtenByDiagram = true;
    if (locksPanel) entry.locksPanel = true;
    return record;
  }
  /**
   * Links the panel control or indicator named `linkName` to a Property Node or a control reference and gives the
   * address of its state (panel-state.ts). It is listed for the host as a Local Variable would (DT-111): what the
   * diagram writes to its Value reaches the panel, and an indicator it reads starts the Run with what the panel shows.
   */
  function linkPanelObject(linkName: string | null | undefined, { readsValue, writesValue }: PanelValueAccess): number {
    const node = g.nodos.find((candidate) => candidate.name === linkName);
    if (!node) throw new Error(`The control "${linkName}" this Property Node is linked to is not on the panel.`);
    if (asSubOVI) throw new Error("A Property Node linked to a control of a subOVI cannot run yet.");
    // The object's own type: linkedControlType answers for a Property Node, not for the object it links to.
    const logicalType = panelObjectType(cat, node);
    const type = inMemory(logicalType);
    const isControl = PANEL_CONTROLS.includes(node.tipo);
    const record = isControl ? registerControl(node.id, type, logicalType, { writtenByDiagram: writesValue }) : registerIndicator(node.id, type, logicalType, null, { readByLocal: readsValue }).record;
    return panelObjectState(node, record, type);
  }
  /** The address of the state of the panel object `node`, made the first time it is linked. */
  function panelObjectState(node: DiagramNode, record: number, type: DataType | undefined): number {
    const known = module.panelObjects.find((object) => object.nodo === node.id);
    if (known) return known.address;
    module.panelState ||= module.bufer(PANEL_STATE_BYTES, 4);
    const address = module.bufer(PANEL_OBJECT_BYTES, 4);
    module.datosFijos.push(...panelObjectData(address, { record, latch: !!mechanicalAction(cat, node)?.startsWith("latch"), type, pages: isTab(node) ? pagesOf(node).length : 0, valueChange: ovi.valueChangeOf(node.id) }));
    const listClass = listClassOf(node.tipo);
    module.panelObjects.push({ nodo: node.id, address, record, label: node.label?.text ?? "", position: { Left: node.panel?.x ?? 0, Top: node.panel?.y ?? 0 }, ...(isMovedFlat(type) && { flatType: type }), ...(listClass && { listClass, slots: listSlots(node, address, listClass) }) });
    return address;
  }
  /** The places of the properties of the list `node` (DT-186), whose block is at `object`. */
  function listSlots(node: DiagramNode, object: number, listClass: ListClass): ListSlot[] {
    const properties = listProperties(listClass);
    const table = module.bufer(properties.length * LIST_SLOT_BYTES, 4);
    const slots = properties.map((property, place) => ({ property, address: table + place * LIST_SLOT_BYTES, cell: module.bufer(4, 4) }));
    module.datosFijos.push(...listSlotData(object, slots.map(({ property, address, cell }) => ({ number: property.number, address, cell }))));
    const saved = node.config?.list as ListState | undefined;
    return slots.map(({ property, address, cell }) => ({ property: property.name, type: property.type, address, cell, value: listPropertyValue(property, saved), ...(property.operated && { operated: true as const }) }));
  }
  /**
   * The panel object of the top-level OVI named `linkName` whose Value a Property Node may read and write inside the
   * module (DT-126 §6), with its type in memory, or null when the host must run the node: a subOVI's object, a chart or
   * a graph (whose Value is its history or data, not its record) and an object that is not on the panel.
   */
  function panelValueTarget(linkName: string): PanelValueTarget | null {
    const node = g.nodos.find((candidate) => candidate.name === linkName);
    if (!node || asSubOVI || HOST_VALUE_OBJECTS.has(node.tipo)) return null;
    const logicalType = panelObjectType(cat, node);
    return { node, logicalType, type: inMemory(logicalType), isControl: PANEL_CONTROLS.includes(node.tipo), latch: !!mechanicalAction(cat, node)?.startsWith("latch") };
  }
  /**
   * Lists `target` (panelValueTarget) for the host as a Local Variable would (DT-111): a control the node writes is
   * read back and shown, an indicator it reads starts the Run holding what the panel shows. Returns its record and slot.
   */
  function registerPanelValue({ node, logicalType, type, isControl }: PanelValueTarget, { writes, reads }: { writes: boolean; reads: boolean }): PanelSlot {
    if (isControl) return { record: registerControl(node.id, type, logicalType, { writtenByDiagram: writes }), slot: panelRecordOf(node.id, type).slot };
    return registerIndicator(node.id, type, logicalType, null, { readByLocal: reads });
  }
  /**
   * Records the panel control a control reference names and returns the reference's refnum, never 0 (Not A Refnum). Which
   * rows use the refnum is known only when the OVI runs, so any of them may read and write the control's Value.
   */
  function registerControlReference(linkName: string | null | undefined): number {
    return module.controlReferences.push(linkPanelObject(linkName, { readsValue: true, writesValue: true }));
  }

  return { panelRecords, panelRecordOf, registerControl, registerIndicator, linkPanelObject, panelValueTarget, registerPanelValue, registerControlReference };
}
