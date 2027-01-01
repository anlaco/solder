// An OVI's diagram as data: nodes, wires and the types they carry.
//
// Implements the rules of spec/03-static-semantics.md that the editor needs to
// drag and wire: ports come from the catalog (rules 1 and 3), a valid wire and
// the reason a wire is broken (rule 5 and spec/05-editor.md rule 31), an input
// that already has a wire gets it replaced (spec/05 rule 32), types are resolved
// forward (rule 2c) and cycles are returned as data (rule 9). Controls and
// indicators are nodes with a place on both canvases and a label (spec/05 §7).
// It lives in the core (`core/`) and is shared by the editor and the compiler
// (DT-039).
//
// A pure module with no mutation: every operation returns a new diagram.

import { growingPorts } from "./growing-rows.ts";
import { withPageContents } from "./tab-control.ts";
import { timeStampTypes } from "./time-stamp-functions.ts";
import { ValueNames, elementNamed } from "./value-names.ts";
import { areComparedWhole, isContainer, liftedTypes } from "./lifted-types.ts";
import type { TerminalTypes } from "./lifted-types.ts";
import type { GrowingRows } from "./growing-rows.ts";
import { caseStructureProblems } from "./case-structure-problems.ts";
import { currentPlatform, symbolsFor } from "./conditional-symbols.ts";
import { activeFrameOf, disableStructureProblems, isDisableStructure, withActiveFrames } from "./disable-structure.ts";
import { errorRingParameters } from "./error-ring.ts";
import { formulaFault, formulaPorts, isFormulaNode } from "./formula/formula-node.ts";
import { edgesInCycles, stronglyConnectedComponents } from "./cycles.ts";
import { conditionPort } from "./loop-tunnels.ts";
import { partlyInitializedRegisters } from "./shift-register-elements.ts";
import { SHIFT_REGISTER_LEFT, SHIFT_REGISTER_RIGHT, initialPort, leftRegisterPorts, registerElements } from "./shift-register.ts";
import { bundlePorts, rowsClusterType, unbundlePorts } from "./cluster-node-ports.ts";
import { connectorPattern, connectorTerminals } from "./connector.ts";
import { LINKED_CONTROL_TYPE, PROPERTY_NODE, classOfPanelBlock, isImplicit, loadProperties } from "./property-node.ts";
import { dynamicEventProblems } from "./dynamic-event-problems.ts";
import { EVENT_REGISTRATION_TERMINAL, REGISTER_FOR_EVENTS, REGISTRATION_PORT, isSourcePort, isUserEventRefnum, registerTypes, sourcesOf } from "./dynamic-events.ts";
import { EVENT_DATA_NODE, EVENT_FILTER_NODE, EVENT_STRUCTURE, EVENT_TIMEOUT_TERMINAL, EVENT_TYPE_ITEMS, userEventVariables, eventDataPorts, eventFilterPorts, eventModsType, eventReferenceType, eventStructureProblems, eventValueType, eventValuesDiffer, withoutEventsOf } from "./event-structure.ts";
import { LOCAL_VARIABLE, linkedObject, localVariablePorts } from "./local-variable.ts";
import { GLOBAL_VARIABLE, globalVariablePorts, itemObject } from "./global-variable.ts";
import { callLibraryPorts } from "./call-library.ts";
import { isDaqTask } from "./daq-name.ts";
import { INVOKE_NODE, invokeNodePorts, invokeNodeProblems } from "./invoke-node.ts";
import { STATIC_OVI_REFERENCE, callByReferencePorts, callByReferenceWireReason, isClosedReference, isOviReference, isUnlinkedReference, staticReferenceType } from "./ovi-references.ts";
import { THIS_OVI_TYPE } from "./ovi-server-reference.ts";
import { FEEDBACK_STORE, feedbackTypeHints, loopOfInitializer, withFeedbackHalves, withNodeTerminals, wiredTerminals } from "./feedback-node.ts";
import { DIFFERENT_TYPES_MESSAGE, automaticChoice, isAutomatic, isLoadedOvi, noInstanceFitsDetail, renamedByCell, selectedInstance } from "./polymorphic.ts";

/** The type of every frame's side of a Case output tunnel and of its outside: one type for all, of any class. */
const CASE_TUNNEL_TYPE: Readonly<ScalarPattern> = Object.freeze({ escalar: "C", anyType: true });
import { DBL, ERROR, FILE_REFNUM, NUMERICOS, PATH, TIME_STAMP, VARIANT, arrayOf, comun, convertirValor, conversion, dimensionsOf, esArray, esCluster, esEnum, esEntero, esError, esNumerico, graphAccepts, carriesUndefinedArray, iguales, isUndefinedArray, nombre, representacion, esRefnum, strictRefnum, withoutOneDimension, isNotifierRefnum, isQueueRefnum, notifierRefnum, queueRefnum, isCollection, isMap, isSet, itemOfCollection, USER_EVENT_CLASS } from "./types.ts";
import type { ArrayPattern, Block, Catalog, CatalogData, DoublePattern, FoundOvi, HalfPattern, LoadedOvi, LoadedPolymorphic, NumPattern, Port, PortDeclaration, PortType, Ports, ResolvedTypes, ResolvedWire, ScalarPattern, TypeVariables, VariablePattern } from "./catalog-shapes.ts";
import type { BorderSide, ClusterElement, ConnectedWire, Created, DiagramNode, Direction, Frame, FrameRange, FrameValue, Graph, LooseEnd, NodeConfig, NodeId, Point, Terminal, TerminalEnd, Value, Wire, WireEnd, WireId } from "./graph-shapes.ts";
import type { ConditionalSymbols } from "./conditional-symbols.ts";
import type { ClusterType, DataType, ElementType, EnumType, NumericType, RefnumType, RegisteredSource } from "./types.ts";
import type { ConnectorTerminal } from "./connector.ts";
import type { PropertiesData } from "./property-node.ts";

/** A row of Unbundle By Name or Bundle By Name: the element it names, or null while it names none (DT-050). */
type NamedRow = string | null;

/** Where a node's loose wire end is left when its terminal goes: the editor knows where each terminal is drawn. */
type PlaceOf = (node: DiagramNode, port?: string) => Point;

/** How Build Array's dimensions come out (`salida`), and the type each input is taken as. */
interface BuildArrayDimensions {
  salida: number;
  entrada: (nombrePuerto: string, elemento: DataType | undefined) => DataType | undefined;
}

/**
 * The catalog of blocks, `docs/schema/blocks.json`, and of the Property Node's properties,
 * `docs/schema/properties.json` (DT-072); without the latter a Property Node has only its error terminals.
 */
export function cargarCatalogo(datos: CatalogData, propertiesData?: PropertiesData, symbols: ConditionalSymbols = symbolsFor(currentPlatform())): Catalog {
  const bloques = datos.blocks;
  const properties = propertiesData ? loadProperties(propertiesData) : null;
  // The catalog is a plain object, so a lookup goes to the own properties only: a name of Object.prototype
  // ("toString", "constructor") is a block that does not exist, never the inherited one (issue #12).
  function bloque(tipo: string): Block {
    const b = Object.hasOwn(bloques, tipo) ? bloques[tipo] : undefined;
    if (!b) throw new Error(`the block "${tipo}" is not in the catalog`);
    return b;
  }
  /**
   * Los puertos de un nodo, con su dirección; regla 1: el que no existe es un
   * error. Los dinámicos se resuelven aquí y sólo aquí (spec/03 regla 4).
   */
  function puertos(nodo: DiagramNode): Ports {
    const b = bloque(nodo.tipo);
    const lista = (dir: Direction): Port[] => {
      // The Property Node: its reference, error and one terminal per row (DT-072).
      if (b[dir] === "dynamic:property-rows") return (properties?.ports(nodo) ?? { in: [{ name: "error-in", label: "error in (no error)", type: "error", default: 0 }], out: [{ name: "error-out", label: "error out", type: "error" }] })[dir].map((p) => ({ ...p, dir }));
      // The Call Library Function Node: path, error, the return value and a row per parameter (DT-080).
      if (b[dir] === "dynamic:call-library") return callLibraryPorts(nodo)[dir].map((p) => ({ ...p, dir }));
      // A Call By Reference: a terminal for each of the connector it has adapted to (DT-181).
      if (b[dir] === "dynamic:call-by-reference") return callByReferencePorts(nodo)[dir];
      // An Invoke Node: those of its method (DT-184).
      if (b[dir] === "dynamic:invoke-node") return invokeNodePorts(nodo)[dir];
      // A Local Variable: its one terminal, an input when it writes and an output when it reads (DT-111).
      if (b[dir] === "dynamic:local-variable") return localVariablePorts(nodo, dir).map((p) => ({ ...p, dir }));
      // An event data node: one output per row, the item it shows (DT-146).
      if (b[dir] === "dynamic:event-data") return eventDataPorts(nodo).map((p) => ({ ...p, dir }));
      // An event filter node: one input per row.
      if (b[dir] === "dynamic:event-filter") return eventFilterPorts(nodo).map((p) => ({ ...p, dir }));
      // A Global Variable: the same, its type the item's in its global (DT-116).
      if (b[dir] === "dynamic:global-variable") return globalVariablePorts(nodo, dir).map((p) => ({ ...p, dir }));
      // A shift register's left terminal: one port per stacked element (DT-149).
      if (b[dir] === "dynamic:register-elements") return leftRegisterPorts(nodo, dir);
      // A Formula Node: a terminal for each variable that comes in or goes out (DT-152).
      if (b[dir] === "dynamic:formula-terminals") return formulaPorts(nodo, dir).map((p) => ({ ...p, dir }));
      // Bundle and Unbundle: one row per element of the wired cluster's copied type (DT-098, cluster-node-ports.ts).
      if (b[dir] === "dynamic:bundle-rows") return bundlePorts(nodo, dir).map((p) => ({ ...p, dir }));
      if (b[dir] === "dynamic:unbundle-rows") return unbundlePorts(nodo, dir).map((p) => ({ ...p, dir }));
      // Unbundle By Name: one output per named row; a row not named yet has no terminal (DT-050).
      if (b[dir] === "dynamic:named-fields") {
        const rows = (nodo.config?.items ?? b.config!.items.value) as NamedRow[];
        return rows.flatMap((field, row) => (field === null ? [] : [{ name: `element-${row}`, label: field, type: { fieldOf: "C", field }, dir }]));
      }
      // Bundle By Name: input cluster, then one input per named row; a row not named yet has no terminal (DT-083).
      if (b[dir] === "dynamic:named-field-inputs") {
        const rows = (nodo.config?.items ?? b.config!.items.value) as NamedRow[];
        const cluster: Port = { name: "cluster", label: "input cluster", type: { clusterOf: "C" }, dir };
        return [cluster, ...rows.flatMap((field, row) => (field === null ? [] : [{ name: `element-${row}`, label: field, type: { fieldOf: "C", field }, dir }]))];
      }
      // El túnel de salida de un Case: una entrada por marco, de ese marco (DT-041).
      if (b[dir] === "dynamic:case-frames") {
        const n = (nodo.config?.marcos ?? b.config!.marcos.value) as number;
        const conDefecto = nodo.config?.["use-default"] ? { default: 0 } : {};
        return Array.from({ length: n }, (_, i) => ({ name: `x-${i}`, label: "", type: CASE_TUNNEL_TYPE, lado: "dentro", marco: i, dir, ...conDefecto }));
      }
      if (b[dir] === "dynamic:compound-inputs") {
        const { prefijo, label, type } = b.entradas!;
        const n = (nodo.config?.inputs ?? b.config!.inputs.value) as number;
        // Las de Merge Errors se rotulan «error in 0», «error in 1»… y se pueden dejar sin cablear.
        const extra = b.entradas!.default !== undefined ? { default: b.entradas!.default } : {};
        const rotulo = (i: number): string => (prefijo === "error-in-" ? `${label} ${i}` : label);
        // An input of Merge Errors takes an array of errors too, each by itself (measured, DT-159).
        const typeOf = (i: number): PortType => (type === "error" ? { errorOrErrors: `I${i}` } : type);
        return Array.from({ length: n }, (_, i) => ({ name: `${prefijo}${i}`, label: rotulo(i), type: typeOf(i), dir, ...extra }));
      }
      // Format Into String and Scan From String: fixed terminals and one row per argument, each
      // row with a type of its own (a number, a Boolean or a string); an output row has the type of
      // its default (spec/04 Rule 21j).
      if (b[dir] === "dynamic:format-rows") {
        const rows = (nodo.config?.inputs ?? b.config!.inputs.value) as number;
        const filas = b.filas!;
        // An unwired row keeps the type it has in `config.rowTypes` (a stretched row copies the one
        // above it, labview-captures/format-scan/16-node-stretched.png); DBL when it has none.
        const rowTypes = nodo.config?.rowTypes as DataType[] | undefined;
        const rowType = (k: number): ScalarPattern => ({ escalar: `R${k}`, ...(rowTypes?.[k] !== undefined ? { defecto: rowTypes[k] } : {}) });
        if (dir === "in") {
          const row = (k: number): Port => ({ name: `${filas.prefijo}${k}`, label: `${filas.label} ${k + 1}`, type: rowType(k), dir, ...(filas.obligatoria && k === 0 ? {} : { default: 0 }) });
          return [...filas.fijas.map((p) => ({ ...p, dir })), ...Array.from({ length: rows }, (_, k) => row(k))];
        }
        const row = (k: number): Port => ({ name: `${filas.prefijoSalida}${k}`, label: `${filas.labelSalida} ${k + 1}`, type: rowType(k), dir });
        return [...filas.salidasFijas.map((p) => ({ ...p, dir })), ...Array.from({ length: rows }, (_, k) => row(k))];
      }
      // Error Ring: an input for each format specifier of its description (DT-159).
      if (b[dir] === "dynamic:error-ring-parameters") return errorRingParameters(nodo).map((type, k) => ({ name: `parameter-${k}`, label: `parameter ${k}`, type, dir }));
      // Index Array: the array and one index per dimension, as LabVIEW grows it when an array is wired (DT-044).
      if (b[dir] === "dynamic:array-indices") {
        const dims = (nodo.config?.dims ?? b.config!.dims.value) as number;
        const array: Port = { name: "array", label: "n-dimension array", type: { array: { var: "E" }, dims: "any" }, dir };
        // The first index keeps the name it has always had in the `.ovi`; in 1D it defaults to 0.
        const index = (k: number): Port => ({ name: k === 0 ? "index" : `index-${k}`, label: `index ${k}`, type: "i32", dir, ...(dims === 1 ? { default: 0 } : { optional: true }) });
        return [array, ...Array.from({ length: dims }, (_, k) => index(k))];
      }
      // The array nodes that grow by rows: their fixed ports and one per row (DT-154).
      if (b.growing && dir === (b.growing as GrowingRows).dir) return [...(b[dir] as PortDeclaration[]).map((p) => ({ ...p, dir })), ...growingPorts(b, nodo)];
      // Initialize Array: the element and one size per dimension, as many as the node is stretched to (DT-044).
      if (b[dir] === "dynamic:dimension-sizes") {
        const dims = (nodo.config?.dims ?? b.config!.dims.value) as number;
        const size = (k: number): Port => ({ name: k === 0 ? "size" : `size-${k}`, label: `dimension size ${k}`, type: "i32", dir });
        return [{ name: "element", label: "element", type: { var: "E" }, dir }, ...Array.from({ length: dims }, (_, k) => size(k))];
      }
      // A Disable structure's tunnel that its active frame does not wire gives a default (DT-150).
      if (nodo.tipo === "tunnel-out" && dir === "in" && nodo.config?.["use-default"]) return (b.in as PortDeclaration[]).map((p) => ({ ...p, default: 0, dir }));
      const declared = b[dir];
      return (Array.isArray(declared) ? declared : []).map((p) => ({ ...withTypeOfConfig(p, nodo), dir }));
    };
    // Un puerto de tipo "error" es el cluster de error (DT-043).
    const conError = (l: Port[]): Port[] => l.map((p) => (p.type === "error" ? { ...p, type: ERROR } : p));
    // Un túnel indexado (autoindexado): fuera, un array de lo que hay dentro.
    // With `dims: "any"`, a 2D array outside is a 1D row inside, as in LabVIEW.
    const indexado = (l: Port[], lado: BorderSide | null): Port[] => (nodo.config?.indexado ? l.map((p) => (p.lado === lado ? { ...p, type: { array: p.type!, dims: "any" } } : p)) : l);
    // A conditional output tunnel takes its condition inside the loop (DT-119).
    // A concatenating output tunnel takes an array inside and gives one of as many dimensions (DT-119); a scalar inside
    // breaks its wires (look report L4).
    const concatenating = (l: Port[]): Port[] => (nodo.tipo === "tunnel-out" && nodo.config?.concatenating ? l.map((p) => ({ ...p, type: { array: p.type!, dims: "any" } })) : l);
    const withCondition = (l: Port[]): Port[] => (nodo.tipo === "tunnel-out" && nodo.config?.conditional ? [...l, conditionPort("in")] : l);
    const ins = withCondition(concatenating(indexado(conError(lista("in")), nodo.tipo === "tunnel-in" ? "fuera" : null)));
    const outs = concatenating(indexado(conError(lista("out")), nodo.tipo === "tunnel-out" ? "fuera" : null));
    return { in: ins, out: outs };
  }
  function puerto(nodo: DiagramNode, nombrePuerto: string, dir: Direction): Port {
    const p = puertos(nodo)[dir].find((q) => q.name === nombrePuerto);
    if (!p) throw new Error(`"${nodo.tipo}" has no ${dir === "in" ? "input" : "output"} port "${nombrePuerto}"`);
    return p;
  }
  return { datos, bloque, puertos, puerto, tiene: (tipo: string) => Object.hasOwn(bloques, tipo), properties, symbols };
}

/**
 * A port whose type a node's menu or configuration changes, as Read Lines makes Read from Text File's text an
 * array of strings (measured): `"type-if-config": { "<config key>": <type when it is on> }`, and
 * `"label-if-config"` the same for its label.
 */
function withTypeOfConfig(port: PortDeclaration, nodo: DiagramNode): PortDeclaration {
  const byConfig = port["type-if-config"];
  if (!byConfig) return port;
  const [key, type] = Object.entries(byConfig).find(([configKey]) => nodo.config?.[configKey]) ?? [];
  if (key === undefined) return port;
  // And its label, as File Dialog's "selected path" becomes "selected paths" (measured).
  const label = port["label-if-config"]?.[key];
  return label === undefined ? { ...port, type: type! } : { ...port, type: type!, label };
}

/**
 * The catalog seen from one OVI of a hierarchy (DT-045): the same blocks, and
 * the ports of each `subvi` node taken from the connector of the OVI it calls.
 * `findSubOVI(relativePath)` gives that OVI as `{ g, cat }`, or `null`; without
 * it, a `subvi` node has no ports. `findGlobal(relativePath)` gives a global a Global Variable links (DT-116) the same
 * way, without counting a missing one as a missing subOVI.
 */
export function conSubOVIs(cat: Catalog, findSubOVI: (relativePath: string | undefined) => FoundOvi, findGlobal = findSubOVI): Catalog {
  /** The OVI a `subvi` node calls: the OVI, or for a polymorphic OVI the instance it calls now (DT-074); null if not loaded. */
  const calleeOf = (nodo: DiagramNode): LoadedOvi | null => {
    const callee = findSubOVI(nodo.config?.vi);
    // An OVI found has no `polymorphic`; a polymorphic OVI always has one.
    if (!callee?.polymorphic) return (callee as LoadedOvi | null | undefined) ?? null;
    return (callee as LoadedPolymorphic).instances[selectedInstance(nodo, callee.polymorphic)] ?? null;
  };
  /** The polymorphic OVI a node calls, as `{ key, polymorphic, instances }`, or null when it calls a plain OVI. */
  const polymorphicOf = (nodo: DiagramNode): LoadedPolymorphic | null => {
    const callee = nodo.tipo === "subvi" ? findSubOVI(nodo.config?.vi) : null;
    return callee?.polymorphic ? (callee as LoadedPolymorphic) : null;
  };
  /** A Static OVI Reference: strict, its type is the connector of the OVI it is linked to. */
  const staticReferencePorts = (nodo: DiagramNode): Ports => {
    const linked = typeof nodo.config?.vi === "string" ? findSubOVI(nodo.config.vi) : null;
    const type = staticReferenceType(nodo, isLoadedOvi(linked) ? connectorPorts(linked) : null);
    return { in: [], out: cat.puertos(nodo).out.map((port) => ({ ...port, type })) };
  };
  const puertos = (nodo: DiagramNode): Ports => {
    if (nodo.tipo === STATIC_OVI_REFERENCE) return staticReferencePorts(nodo);
    if (nodo.tipo !== "subvi") return cat.puertos(nodo);
    const callee = calleeOf(nodo);
    if (!callee) return { in: [], out: [] };
    return polymorphicOf(nodo) ? renamedByCell(connectorPorts(callee)) : connectorPorts(callee);
  };
  const offeredInputs = (nodo: DiagramNode): Port[] => {
    const callee = polymorphicOf(nodo);
    if (!callee || !isAutomatic(nodo, callee.polymorphic)) return [];
    const taken = new Set([...puertos(nodo).in, ...puertos(nodo).out].map((port) => port.name));
    const offered = new Map<string, Port>();
    for (const instance of callee.instances) {
      for (const port of instance ? renamedByCell(connectorPorts(instance)).in : []) if (!taken.has(port.name) && !offered.has(port.name)) offered.set(port.name, port);
    }
    return [...offered.values()];
  };
  const puerto = (nodo: DiagramNode, nombrePuerto: string, dir: Direction): Port => {
    const p = puertos(nodo)[dir].find((q) => q.name === nombrePuerto) ?? (dir === "in" ? offeredInputs(nodo).find((q) => q.name === nombrePuerto) : undefined);
    if (!p) throw new Error(`"${nodo.tipo}" has no ${dir === "in" ? "input" : "output"} port "${nombrePuerto}"`);
    return p;
  };
  return { ...cat, puertos, puerto, findSubOVI, findGlobal, calleeOf, polymorphicOf, offeredInputs };
}

const connectorPortsCache = new WeakMap<Graph, Ports>();

/**
 * The ports of a call to an OVI: one input for each control on its connector and
 * one output for each indicator, named after the panel element, labelled with its
 * label and of its type. An input that is not Required may stay unwired: the subOVI then uses
 * its control's default value (DT-045). A terminal is the name of a panel
 * element or `{ name, cell, connection }`; Recommended when not said.
 */
export function connectorPorts({ g, cat }: LoadedOvi): Ports {
  if (connectorPortsCache.has(g)) return connectorPortsCache.get(g)!;
  // A panel object's type is its own, whatever is wired to it, so the diagram is not resolved: it may call this same OVI (DT-180).
  const panelObjects = g.nodos.filter((node) => cat.bloque(node.tipo).panel).map(({ dentro: _structure, marco: _frame, ...node }): DiagramNode => node);
  const resolved = tipos({ ...g, nodos: panelObjects, cables: [] }, cat);
  const panelNode = (name: string): DiagramNode | undefined => g.nodos.find((n) => n.name === name && cat.bloque(n.tipo).panel);
  const port = ({ name, dir, cell, connection }: ConnectorTerminal): Port | null => {
    const required = dir === "in" && connection === "required";
    const node = panelNode(name);
    if (!node) return null;
    const own = cat.puertos(node)[dir === "in" ? "out" : "in"][0];
    const type = dir === "in" ? resolved.salidas.get(`${node.id}.${own.name}`) : resolved.entradas.get(`${node.id}.${own.name}`);
    const defaultValue = dir === "in" ? node.config?.value : undefined;
    // A control with no label shows no name on the caller's node, as LabVIEW shows none for an empty label (measured:
    // reports/2026-11-19-subvi-checks-0.14-labview.md §2); its internal name is never the user's.
    return { name, label: node.label?.text ?? "", type, dir, cell, pattern, connection, nodo: node.id, defaultValue, ...(dir === "in" && !required ? { optional: true } : {}) };
  };
  const pattern = connectorPattern(g.vi?.connector);
  const terminals = connectorTerminals(g.vi?.connector);
  const ports = {
    in: terminals.filter((t) => t.dir === "in").map(port).filter((p) => p !== null),
    out: terminals.filter((t) => t.dir === "out").map(port).filter((p) => p !== null),
  };
  connectorPortsCache.set(g, ports);
  return ports;
}

export const nuevo = (): Graph => ({ nodos: [], cables: [], siguiente: 1 });

// ——— Broken wires with a loose end (DT-046) ———
//
// One end of a wire may be a point of the diagram instead of a terminal:
// `{ suelto: [x, y] }`, where the terminal was. Such a wire is broken: the OVI
// does not run until it is removed (Ctrl+B) or wired again.

/**
 * Why a wire with a loose end is broken. LabVIEW tells apart a wire that lost
 * its source and one that has a source but goes nowhere at the other end
 * (labview-captures/broken-wires/REPORT.md §6); the wording here is our own.
 */
export const LOOSE_WIRE_REASONS = {
  noSource: "This wire has no source: nothing feeds it data. Wire a source to it or remove it (Ctrl+B).",
  looseEnd: "This wire has a loose end: it does not reach any terminal. Wire it to one or remove it (Ctrl+B).",
};

/** Is this end of a wire a loose point rather than a terminal? */
export const esSuelto = (extremo: WireEnd | undefined): extremo is LooseEnd => Array.isArray(extremo?.suelto);

/** Does the wire join two terminals? */
export const conectado = (c: Wire): c is ConnectedWire => !esSuelto(c.de) && !esSuelto(c.a);

/**
 * Deletes the nodes `ids` but keeps their wires to the rest, broken, with a
 * loose end where each node was: what LabVIEW does when a control is deleted
 * on the front panel (DT-046). `placeOf(node)` gives that point (the editor
 * knows where each terminal is drawn); by default, the node's position.
 */
export function borrarDejandoCables(g: Graph, ids: Iterable<NodeId>, placeOf: PlaceOf = (n) => [n.x ?? 0, n.y ?? 0]): Graph {
  const fuera = withAllItHolds(g, ids);
  const loosen = (extremo: WireEnd): WireEnd => (fuera.has(extremo.nodo!) ? { suelto: placeOf(nodoDe(g, extremo.nodo)!, extremo.puerto) } : extremo);
  // An input tunnel's wire to a node that goes disappears with it; the tunnel stays, unwired (measured in
  // LabVIEW 2026 Q3, 2026-11-15-delete-replace.md §B). The wire from a node to an output tunnel stays broken.
  const feedsDeletedNode = (c: Wire): boolean => fuera.has(c.a.nodo!) && !fuera.has(c.de.nodo!) && nodoDe(g, c.de.nodo)?.tipo === "tunnel-in";
  const cables = g.cables
    .filter((c) => !(fuera.has(c.de.nodo!) && fuera.has(c.a.nodo!)) && !feedsDeletedNode(c))
    .map((c) => ({ ...c, de: loosen(c.de), a: loosen(c.a) }))
    .filter((c) => !(esSuelto(c.de) && esSuelto(c.a)));
  return withoutEventsOf({ ...g, nodos: g.nodos.filter((n) => !fuera.has(n.id)), cables }, namesOf(g, fuera));
}

/** The node names of `ids`, which an Event Structure's events call their controls by. */
const namesOf = (g: Graph, ids: ReadonlySet<NodeId>): Set<string> => new Set(g.nodos.flatMap((node) => (ids.has(node.id) && node.name !== undefined ? [node.name] : [])));

/**
 * The wires whose terminal no longer exists —a subOVI that lost a connector
 * terminal— become broken, with a loose end at that node, instead of making
 * the OVI impossible to open (DT-046).
 */
export function aflojarCablesHuerfanos(g: Graph, cat: Catalog, placeOf: PlaceOf = (n) => [n.x ?? 0, n.y ?? 0]): Graph {
  const existe = (extremo: WireEnd, dir: Direction): boolean => {
    if (esSuelto(extremo)) return true;
    const n = nodoDe(g, extremo.nodo);
    return !!n && cat.puertos(n)[dir].some((p) => p.name === extremo.puerto);
  };
  // Only a terminal end can be missing: a loose one always exists.
  const loosen = (extremo: WireEnd, dir: Direction): WireEnd => (existe(extremo, dir) ? extremo : { suelto: placeOf(nodoDe(g, extremo.nodo!) ?? ({} as DiagramNode), extremo.puerto) });
  const cables = g.cables.map((c) => ({ ...c, de: loosen(c.de, "out"), a: loosen(c.a, "in") })).filter((c) => !(esSuelto(c.de) && esSuelto(c.a)));
  return { ...g, cables };
}

/**
 * Edit ▸ Remove Broken Wires (Ctrl+B): removes every broken wire —loose ends,
 * mismatched types, two sources— or, with a selection, only the broken wires in
 * `ids` (selecting a node does not take its wires; measured,
 * labview-captures/broken-wires/REPORT.md §4).
 */
export function quitarCablesRotos(g: Graph, cat: Catalog, ids?: Iterable<WireId>): Graph {
  const resolved = tipos(g, cat);
  const elegidos = ids ? new Set(ids) : null;
  return { ...g, cables: g.cables.filter((c) => !resolved.cables.get(c.id)?.roto || (elegidos && !elegidos.has(c.id))) };
}

/**
 * Pone un bloque en el diagrama. El `name` es `tipo_N`, único en el OVI (regla
 * 6); la etiqueta, libre, empieza vacía.
 */
export function crearNodo(g: Graph, cat: Catalog, tipo: string, x: number | undefined, y: number | undefined): Created {
  const b = cat.bloque(tipo);
  const id = `n${g.siguiente}`;
  const usados = new Set(g.nodos.map((n) => n.name));
  let k = 1;
  while (usados.has(`${tipo}_${k}`)) k++;
  const nodo: DiagramNode = { id, tipo, name: `${tipo}_${k}`, x, y };
  if (b.config) {
    const config: NodeConfig = {};
    nodo.config = config;
    for (const [clave, c] of Object.entries(b.config)) {
      if (clave === "default") config.value = c.value;
      // A block's `type` entry holds a type as its value.
      else if (clave === "type") config.type = b.config.default?.type ?? (c.value as DataType);
      else config[clave] = c.value;
    }
  }
  return { g: { ...g, nodos: [...g.nodos, nodo], siguiente: g.siguiente + 1 }, id };
}

/**
 * La etiqueta que LabVIEW da a un control nuevo: la de su clase («Numeric») y,
 * si ya hay una igual en el OVI, con un número detrás («Numeric 2»).
 */
export function etiquetaLibre(g: Graph, base: string): string {
  const usadas = new Set(g.nodos.map((n) => n.label?.text));
  if (!usadas.has(base)) return base;
  let k = 2;
  while (usadas.has(`${base} ${k}`)) k++;
  return `${base} ${k}`;
}

/** The room a terminal of the panel takes on the diagram, with its label and some air. */
const TERMINAL_ROOM = { width: 60, height: 60 };

/**
 * Where the terminal of an object placed on the panel goes: at the same place, unless a structure is there. A terminal drawn over a loop
 * and not in it would look as if it were read at each turn, so it goes under the structure (where LabVIEW puts it is not measured).
 */
function outsideStructures(g: Graph, place: { x: number; y: number }): { x: number; y: number } {
  const covers = ({ x = 0, y = 0, tam }: DiagramNode): boolean =>
    !!tam && place.x + TERMINAL_ROOM.width > x && place.x < x + tam.ancho && place.y + TERMINAL_ROOM.height > y && place.y < y + tam.alto;
  const over = g.nodos.find(covers);
  return over ? outsideStructures(g, { x: place.x, y: (over.y ?? 0) + over.tam!.alto + TERMINAL_ROOM.height / 3 }) : place;
}

/**
 * Pone un control o un indicador: el objeto en el panel, en (px, py), y su
 * terminal en el diagrama, en el mismo sitio (spec/05 regla 38). Son un solo
 * nodo con una posición en cada lienzo y una sola etiqueta, que es la de los
 * dos.
 */
export function crearEnPanel(g: Graph, cat: Catalog, tipo: string, px: number, py: number, etiqueta: string, config?: NodeConfig): Created {
  if (!cat.bloque(tipo).panel) throw new Error(`"${tipo}" is neither a control nor an indicator`);
  const terminal = outsideStructures(g, { x: px, y: py });
  const r = crearNodo(g, cat, tipo, terminal.x, terminal.y);
  const texto = etiquetaLibre(g, etiqueta);
  // `config`: con la que lo pone el elemento de la paleta (el Stop Button es un
  // bool-control con otro estilo). Lo que depende del estilo —la acción mecánica
  // de fábrica: Latch When Released en Stop, OK y Cancel— se toma del suyo.
  const porEstilo = (c: NodeConfig): NodeConfig => {
    const r2 = { ...c };
    for (const [clave, d] of Object.entries(cat.bloque(tipo).config ?? {})) {
      if (d["by-style"] && !(config && clave in config)) r2[clave] = d["by-style"][c.style as string] ?? d.value;
    }
    return r2;
  };
  return { g: cambiarNodo(r.g, r.id, (n) => ({ ...n, config: config ? porEstilo({ ...n.config, ...config }) : n.config, label: { text: texto }, panel: { x: px, y: py } })), id: r.id };
}

/** Mueve objetos del panel: su terminal en el diagrama no se mueve. */
export function moverEnPanel(g: Graph, ids: Iterable<NodeId>, dx: number, dy: number): Graph {
  const mueve = new Set(ids);
  return { ...g, nodos: g.nodos.map((n) => (mueve.has(n.id) && n.panel ? { ...n, panel: { ...n.panel, x: n.panel.x + dx, y: n.panel.y + dy } } : n)) };
}

/** Cambia el texto de la etiqueta de un nodo: se ve igual en los dos lienzos. */
export const fijarEtiqueta = (g: Graph, id: NodeId, text: string): Graph => cambiarNodo(g, id, (n) => ({ ...n, label: { ...n.label, text } }));

/**
 * Fija dónde va la etiqueta respecto a su objeto en un lienzo, `"panel"` o
 * `"diagrama"`: en cada uno se mueve por separado, como en el vídeo.
 */
export const fijarSitioEtiqueta = (g: Graph, id: NodeId, lienzo: "panel" | "diagrama", dx: number, dy: number): Graph =>
  // A label is placed on the panel only for a node that has a place there.
  cambiarNodo(g, id, (n) => (lienzo === "panel" ? { ...n, panel: { ...n.panel!, etiqueta: [dx, dy] } } : { ...n, etiqueta: [dx, dy] }));

/** View As Icon: el terminal de un control se ve con el icono del control o como una caja compacta. */
export const alternarIcono = (g: Graph, id: NodeId): Graph => cambiarNodo(g, id, (n) => ({ ...n, vista: { ...n.vista, compacto: !n.vista?.compacto } }));

/** `bends` moved by (dx, dy): they alternate an x and a y. */
export const shiftedBends = (bends: number[], dx: number, dy: number): number[] => bends.map((value, index) => value + (index % 2 === 0 ? dx : dy));

/** Moves nodes: only the presentation changes (spec/05 rule 25). A structure and a region take what they hold, and a wire between two that move goes with them, with its bends. */
export function mover(g: Graph, ids: Iterable<NodeId>, dx: number, dy: number): Graph {
  const mueve = conContenido(g, ids);
  const goes = (wire: Wire): boolean => !!wire.codos && mueve.has(wire.de.nodo!) && mueve.has(wire.a.nodo!);
  return {
    ...g,
    nodos: g.nodos.map((n) => (mueve.has(n.id) ? { ...n, x: n.x! + dx, y: n.y! + dy } : n)),
    cables: g.cables.some(goes) ? g.cables.map((wire) => (goes(wire) ? { ...wire, codos: shiftedBends(wire.codos!, dx, dy) } : wire)) : g.cables,
  };
}

/**
 * Borra nodos y cables; los cables de un nodo borrado se van con él (spec/05
 * regla 28). Una estructura se va con todo lo suyo, como Delete en LabVIEW.
 */
export function borrar(g: Graph, ids: Iterable<NodeId>): Graph {
  const fuera = withAllItHolds(g, ids);
  const nodos = g.nodos.filter((n) => !fuera.has(n.id));
  const cables = g.cables.filter((c) => !fuera.has(c.id) && !fuera.has(c.de.nodo!) && !fuera.has(c.a.nodo!));
  return withoutEventsOf({ ...g, nodos, cables }, namesOf(g, fuera));
}

const nodoDe = (g: Graph, id: NodeId | undefined): DiagramNode | undefined => g.nodos.find((n) => n.id === id);

// ——— Estructuras (DT-041) ———
//
// Una estructura es un nodo con tamaño (`tam`); lo de su cuerpo lleva `dentro`
// = su id, y también lo de su borde: terminales, túneles y shift registers,
// nodos con un puerto que mira fuera y otro dentro (el `lado` del catálogo).

/**
 * The ids asked for and everything they hold, at any depth: what is inside each structure among them, and the members
 * of each Context Region among them (DT-131 §4).
 */
export const conContenido = (g: Graph, ids: Iterable<NodeId>): Set<NodeId> => closure(g, ids, (node, taken) => (!!node.dentro && taken.has(node.dentro)) || (!!node.region && taken.has(node.region)));

/** What copying or deleting `ids` takes: what they hold on the diagram and, of a Tab Control, what is on its pages (DT-188). */
export const withAllItHolds = (g: Graph, ids: Iterable<NodeId>): Set<NodeId> => withPageContents(g, conContenido(g, ids));

/** The ids asked for and the members of each Context Region among them, at any depth, but not what structures hold. */
export const withRegionMembers = (g: Graph, ids: Iterable<NodeId>): Set<NodeId> => closure(g, ids, (node, taken) => !!node.region && taken.has(node.region));

/** `ids` and every node that `belongs` to one already taken, until nothing more is added. */
function closure(g: Graph, ids: Iterable<NodeId>, belongs: (node: DiagramNode, taken: Set<NodeId>) => boolean): Set<NodeId> {
  const taken = new Set(ids);
  for (let grew = true; grew; ) {
    grew = false;
    for (const node of g.nodos) {
      if (taken.has(node.id) || !belongs(node, taken)) continue;
      taken.add(node.id);
      grew = true;
    }
  }
  return taken;
}

/**
 * El ámbito de un puerto: la estructura en cuyo cuerpo está, o `undefined` en
 * el diagrama del OVI. Un puerto que mira fuera del borde está en el ámbito de
 * la estructura misma.
 */
export function ambitoDe(g: Graph, cat: Catalog, nodo: NodeId | undefined, puerto: string | undefined, dir: Direction): NodeId | undefined {
  const n = nodoDe(g, nodo)!;
  return scopeOfPort((id) => nodoDe(g, id), n, cat.puertos(n)[dir].find((q) => q.name === puerto));
}

/** The structure whose body `port` of `node` is in, as `ambitoDe`. */
const scopeOfPort = (find: FindNode, node: DiagramNode, port: Port | undefined): NodeId | undefined => (port?.lado === "fuera" ? find(node.dentro)?.dentro : node.dentro);

/** Whether a structure runs one of its frames: a Case or an Event Structure (DT-146) each time, a Disable structure always the same (DT-150). */
export const hasExclusiveFrames = (node: DiagramNode | undefined): boolean => node?.tipo === "case-structure" || node?.tipo === EVENT_STRUCTURE || isDisableStructure(node);

/** ¿Es una Flat o una Stacked Sequence? */
export const esSecuencia = (n: DiagramNode | undefined): boolean => n?.tipo === "flat-sequence" || n?.tipo === "stacked-sequence";

/** El marco de un Case en que está un puerto, o `undefined` si no es de ningún marco (DT-041). */
export function marcoDe(g: Graph, cat: Catalog, nodo: NodeId | undefined, puerto: string | undefined, dir: Direction): number | undefined {
  const n = nodoDe(g, nodo)!;
  if (n.marco !== undefined) return n.marco;
  return cat.puertos(n)[dir].find((q) => q.name === puerto)?.marco;
}

/**
 * Pone una estructura en (x, y) con su tamaño, y dentro sus terminales: el de
 * iteración abajo a la izquierda, el de condición abajo a la derecha y el de
 * cuenta arriba a la izquierda, como en LabVIEW. El sitio exacto lo afina el
 * editor.
 */
export function crearEstructura(g: Graph, cat: Catalog, tipo: string, x: number, y: number, ancho: number, alto: number): Created {
  const b = cat.bloque(tipo);
  if (!b.estructura) throw new Error(`"${tipo}" is not a structure`);
  let r = crearNodo(g, cat, tipo, x, y);
  const id = r.id;
  r = { g: cambiarNodo(r.g, id, (n) => ({ ...n, tam: { ancho, alto } })), id };
  const sitio: Record<string, Point> = { "loop-iteration": [x + 8, y + alto - 24], "loop-condition": [x + ancho - CONDITION_INSET, y + alto - CONDITION_INSET], "loop-count": [x + 8, y + 8], "case-selector": [x, y + alto / 2], [EVENT_TIMEOUT_TERMINAL]: [x, y] };
  let g2 = r.g;
  for (const t of b.terminales ?? []) {
    const k = crearNodo(g2, cat, t, ...sitio[t]);
    g2 = cambiarNodo(k.g, k.id, (n) => ({ ...n, dentro: id }));
  }
  return { g: g2, id };
}

/** The conditional terminal of the loop `loopId`, or undefined: a While Loop always has one, a For Loop when added. */
export const conditionalTerminalOf = (g: Graph, loopId: NodeId): DiagramNode | undefined => g.nodos.find((node) => node.dentro === loopId && node.tipo === "loop-condition");

/**
 * The For Loop `forId` with its conditional terminal (`on`) or without it, as its border's Conditional Terminal row
 * toggles it in LabVIEW (reports/2026-12-03-for-loop-conditional-run.md). Added, it sits at the bottom right inside
 * the loop, Stop if True, unwired; removed, its wires go with it.
 */
export function setConditionalTerminal(g: Graph, cat: Catalog, forId: NodeId, on: boolean): Graph {
  const terminal = conditionalTerminalOf(g, forId);
  if (!on) return terminal ? borrar(g, [terminal.id]) : g;
  if (terminal) return g;
  const loop = nodoDe(g, forId)!;
  const { ancho, alto } = loop.tam!;
  const created = crearNodo(g, cat, "loop-condition", loop.x! + ancho - CONDITION_INSET, loop.y! + alto - CONDITION_INSET);
  return cambiarNodo(created.g, created.id, (node) => ({ ...node, dentro: forId }));
}

/** How far a new conditional terminal sits from a loop's bottom right corner, as crearEstructura places a While's. */
const CONDITION_INSET = 24;

/**
 * Mete nodos en el cuerpo de una estructura, o los saca al diagrama con
 * `undefined`. En un Case, en el marco `marco` (de fábrica, el que se ve). Lo
 * del borde no se mueve de la suya.
 */
export function meter(g: Graph, cat: Catalog, ids: Iterable<NodeId>, estructura: NodeId | undefined, marco?: number): Graph {
  // A Context Region's members live in its scope, so they go wherever it goes (DT-131 §3).
  const mete = withRegionMembers(g, ids);
  const s = (estructura && nodoDe(g, estructura)) as DiagramNode | undefined;
  const conMarcos = hasExclusiveFrames(s) || esSecuencia(s);
  const k = conMarcos ? (marco ?? s!.config?.activo ?? 0) : undefined;
  return {
    ...g,
    nodos: g.nodos.map((n) => {
      // An event data or filter node belongs to its case, as what is on a border does to its structure (DT-146).
      if (!mete.has(n.id) || cat.bloque(n.tipo).borde || n.id === estructura || ([EVENT_DATA_NODE, EVENT_FILTER_NODE].includes(n.tipo) && n.dentro)) return n;
      const { dentro, marco: _, ...resto } = n;
      // A node that leaves its region's scope without the region leaves the region.
      if (resto.region && !mete.has(resto.region)) delete resto.region;
      if (!estructura) return resto;
      return k === undefined ? { ...resto, dentro: estructura } : { ...resto, dentro: estructura, marco: k };
    }),
  };
}

/**
 * Cambia los marcos de un Case (`marcos`: la lista nueva, cada uno con su
 * índice anterior en `de`, o sin él si es nuevo). Lo de un marco quitado se
 * borra; los túneles de salida ganan o pierden sus entradas, que siguen a su
 * marco.
 */
export function fijarMarcos(g: Graph, cat: Catalog, caso: NodeId, marcos: Frame[]): Graph {
  const antes = new Map(marcos.map((m, i): [number | undefined, number] => [m.de, i]).filter(([d]) => d !== undefined));
  const quitar = g.nodos.filter((n) => n.dentro === caso && n.marco !== undefined && !antes.has(n.marco)).map((n) => n.id);
  g = borrar(g, quitar);
  const limpios = marcos.map(({ de, ...m }) => m);
  const tuneles = new Set(g.nodos.filter((n) => n.dentro === caso && n.tipo === "case-tunnel-out").map((n) => n.id));
  return {
    ...g,
    nodos: g.nodos.map((n) => {
      if (n.id === caso) return { ...n, config: { ...n.config, marcos: limpios, activo: Math.min(n.config?.activo ?? 0, limpios.length - 1) } };
      if (n.dentro === caso && n.marco !== undefined) return { ...n, marco: antes.get(n.marco) };
      if (tuneles.has(n.id)) return { ...n, config: { ...n.config, marcos: limpios.length } };
      return n;
    }),
    cables: g.cables
      .filter((c) => !tuneles.has(c.a.nodo!) || antes.has(Number(c.a.puerto!.slice(2))))
      .map((c) => (tuneles.has(c.a.nodo!) ? { ...c, a: { ...c.a, puerto: `x-${antes.get(Number(c.a.puerto!.slice(2)))}` } as TerminalEnd } : c)),
  };
}

/**
 * Whether the value that comes out of `nodoId` can come from the node `id`: the
 * node itself, or a border node that only passes a value through (tunnels, shift
 * registers, Case output tunnels). The trace stops at anything that computes — a
 * function, a subOVI — so a rename never travels through it.
 */
function llegaDe(g: Graph, id: NodeId, nodoId: NodeId | undefined, vistos = new Set<NodeId | undefined>()): boolean {
  if (nodoId === id) return true;
  if (vistos.has(nodoId)) return false;
  vistos.add(nodoId);
  const n = nodoDe(g, nodoId)!;
  const vieneDe = (puerto: string): boolean => {
    const cable = g.cables.find((c) => c.a.nodo === nodoId && c.a.puerto === puerto);
    return cable ? llegaDe(g, id, cable.de.nodo, vistos) : false;
  };
  // The wire into the other side of a plain tunnel.
  if (n.tipo === "tunnel-in" || n.tipo === "tunnel-out") return vieneDe("x");
  // A Case output tunnel: the value of the frame that ran, whichever it was.
  if (n.tipo === "case-tunnel-out") return Array.from({ length: (n.config?.marcos as number | undefined) ?? 0 }, (_, i) => i).some((i) => vieneDe(`x-${i}`));
  // A shift register: the first iteration carries the initial value, the rest what the
  // pair received; the outer output of the right one may give either.
  if (n.tipo === SHIFT_REGISTER_LEFT) return initialPorts(n).some(vieneDe) || vieneDelPar(g, id, n.config?.par, "value", vistos);
  if (n.tipo === SHIFT_REGISTER_RIGHT) return vieneDe("value") || initialPorts(nodoDe(g, n.config?.par)).some((port) => vieneDelPar(g, id, n.config?.par, port, vistos));
  return false;
}

/** The inputs of a left shift register's initial values; none when there is no such node. */
const initialPorts = (left: DiagramNode | undefined): string[] => (left ? Array.from({ length: registerElements(left) }, (_, element) => initialPort(element)) : []);

const vieneDelPar = (g: Graph, id: NodeId, parId: NodeId | undefined, puerto: string, vistos: Set<NodeId | undefined>): boolean => {
  const cable = parId && g.cables.find((c) => c.a.nodo === parId && c.a.puerto === puerto);
  return cable ? llegaDe(g, id, cable.de.nodo, vistos) : false;
};

/**
 * Edits the items of an enum — its type (DT-049) — on the constant, control or
 * indicator `id`: it keeps `{ enum: items }`. The value stays; it only falls back
 * into range when it no longer names an item (measured in LabVIEW: a value out of
 * range after deleting the last item shows item 0). `renombres` (old name → new
 * name, from the rows the dialog saw being edited) is applied to the frames of the
 * Case structures whose selector this enum feeds. A deleted item is not renamed:
 * its frames keep the stale name, are drawn in red and break the Case, as in
 * LabVIEW; the wire stays whole (measured).
 */
export function editarItemsEnum(g: Graph, id: NodeId, items: string[], renombres: Record<string, string> = {}): Graph {
  g = cambiarNodo(g, id, (n) => {
    // An enum's value is an item's index.
    const intoRange = (index: Value): Value => (index === undefined || !items.length ? index : Math.max(0, Math.min(index as number, items.length - 1)));
    const value = intoRange(n.config?.value);
    const currentValue = intoRange(n.currentValue);
    return { ...n, config: { ...n.config, type: { enum: items }, ...(value !== undefined && { value }) }, ...(currentValue !== undefined && { currentValue }) };
  });
  if (!Object.keys(renombres).length) return g;
  const renombrado = (v: FrameValue): FrameValue =>
    typeof v === "string"
      ? renombres[v] ?? v
      : v && typeof v === "object"
        ? { ...v, ...((v as FrameRange).min !== undefined && { min: renombres[(v as FrameRange).min as string] ?? (v as FrameRange).min }), ...((v as FrameRange).max !== undefined && { max: renombres[(v as FrameRange).max as string] ?? (v as FrameRange).max }) }
        : v;
  return {
    ...g,
    nodos: g.nodos.map((n) => {
      if (n.tipo !== "case-structure") return n;
      const selector = g.nodos.find((m) => m.dentro === n.id && m.tipo === "case-selector");
      const cable = selector && g.cables.find((c) => c.a.nodo === selector.id);
      if (!cable || !llegaDe(g, id, cable.de.nodo)) return n;
      return { ...n, config: { ...n.config, marcos: ((n.config?.marcos as Frame[] | undefined) ?? []).map((m) => ({ ...m, ...(m.valores && { valores: m.valores.map(renombrado) }) })) } };
    }),
  };
}

/** Un túnel en el borde de una estructura: de entrada en el izquierdo, de salida en el derecho, a la altura `y`. */
export function crearTunel(g: Graph, cat: Catalog, estructura: NodeId, dir: Direction, y: number): Created {
  const s = nodoDe(g, estructura)!;
  const caso = hasExclusiveFrames(s);
  // A new output tunnel of an Event Structure gives the default of its type from a case that does not wire it, and so does one of a Disable structure (both measured).
  const useDefault = s.tipo === EVENT_STRUCTURE || isDisableStructure(s) ? { "use-default": true } : {};
  const r = crearNodo(g, cat, dir === "in" ? "tunnel-in" : caso ? "case-tunnel-out" : "tunnel-out", dir === "in" ? s.x : s.x! + s.tam!.ancho, y);
  return { g: cambiarNodo(r.g, r.id, (n) => ({ ...n, dentro: estructura, ...(caso && dir !== "in" ? { config: { ...n.config, marcos: (s.config!.marcos as Frame[]).length, ...useDefault } } : {}) })), id: r.id };
}

/** Un shift register: su par de nodos en los bordes izquierdo y derecho, a la altura `y`. */
export function crearRegistro(g: Graph, cat: Catalog, estructura: NodeId, y: number): { g: Graph; izquierdo: NodeId; derecho: NodeId } {
  const s = nodoDe(g, estructura)!;
  const izq = crearNodo(g, cat, "shift-register-left", s.x, y);
  const der = crearNodo(izq.g, cat, "shift-register-right", s.x! + s.tam!.ancho, y);
  let g2 = cambiarNodo(der.g, izq.id, (n) => ({ ...n, dentro: estructura, config: { ...n.config, par: der.id } }));
  g2 = cambiarNodo(g2, der.id, (n) => ({ ...n, dentro: estructura, config: { ...n.config, par: izq.id } }));
  return { g: g2, izquierdo: izq.id, derecho: der.id };
}

/** Las estructuras que hay entre el diagrama del OVI y un ámbito, de fuera a dentro. */
function cadena(g: Graph, ambito: NodeId | undefined): NodeId[] {
  const r: NodeId[] = [];
  for (let a = ambito; a; a = nodoDe(g, a)?.dentro) r.unshift(a);
  return r;
}

/**
 * Une dos terminales de ámbitos distintos como LabVIEW: el cable pasa por un
 * túnel en el borde de cada estructura que cruza, de salida al subir y de
 * entrada al bajar. Devuelve el diagrama y los ids de los cables, o el motivo.
 */
export function conectarCruzando(g: Graph, cat: Catalog, t1: Terminal, t2: Terminal): { g: Graph; ids?: WireId[]; motivo?: string } {
  const [de, a] = t1.dir === "out" ? [t1, t2] : [t2, t1];
  const desde = cadena(g, ambitoDe(g, cat, de.nodo, de.puerto, "out"));
  const hasta = cadena(g, ambitoDe(g, cat, a.nodo, a.puerto, "in"));
  let comun = 0;
  while (comun < desde.length && comun < hasta.length && desde[comun] === hasta[comun]) comun++;
  const yDe = nodoDe(g, de.nodo)!.y!;
  const ids: WireId[] = [];
  let actual: Terminal = de;
  // Subir: un túnel de salida en cada estructura que se deja.
  // Como LabVIEW: en un For, un túnel de salida nace indexado y uno de entrada
  // también si lo que entra es un array; en un While, no (sin comprobar en la VM).
  const esFor = (s: NodeId): boolean => nodoDe(g, s)?.tipo === "for-loop";
  const tipoDe = (t: TerminalEnd): DataType | undefined => tipos(g, cat).salidas.get(`${t.nodo}.${t.puerto}`);
  for (const s of desde.slice(comun).reverse()) {
    let t = crearTunel(g, cat, s, "out", yDe);
    if (esFor(s)) t = { g: cambiarNodo(t.g, t.id, (n) => ({ ...n, config: { ...n.config, indexado: true } })), id: t.id };
    // En un Case, el cable entra por la entrada del marco de donde sale.
    const k = marcoDe(t.g, cat, actual.nodo, actual.puerto, "out");
    const puerto = nodoDe(t.g, t.id)!.tipo === "case-tunnel-out" ? `x-${k ?? 0}` : "x";
    const c = conectar(t.g, cat, actual, { nodo: t.id, puerto, dir: "in" });
    if (c.motivo) return c;
    g = c.g;
    ids.push(c.id!);
    actual = { nodo: t.id, puerto: "y", dir: "out" };
  }
  // Bajar: uno de entrada en cada estructura en la que se entra.
  for (const s of hasta.slice(comun)) {
    let t = crearTunel(g, cat, s, "in", nodoDe(g, a.nodo)!.y!);
    if (esFor(s) && isIndexed(tipoDe(actual))) t = { g: cambiarNodo(t.g, t.id, (n) => ({ ...n, config: { ...n.config, indexado: true } })), id: t.id };
    const c = conectar(t.g, cat, actual, { nodo: t.id, puerto: "x", dir: "in" });
    if (c.motivo) return c;
    g = c.g;
    ids.push(c.id!);
    actual = { nodo: t.id, puerto: "y", dir: "out" };
  }
  const c = conectar(g, cat, actual, a);
  if (c.motivo) return c;
  return { g: c.g, ids: [...ids, c.id!] };
}

/** The graph with the node `id` replaced by `change(node)`. */
export const cambiarNodo = (g: Graph, id: NodeId, f: (node: DiagramNode) => DiagramNode): Graph => ({ ...g, nodos: g.nodos.map((n) => (n.id === id ? f(n) : n)) });

/**
 * Los codos de un cable: dónde gira, en la capa de presentación. Una lista que
 * alterna x e y y empieza y acaba en x: el cable sale en horizontal, gira en
 * cada x hacia la y siguiente y entra en horizontal. Moverlos no cambia el
 * programa (spec/05 regla 25).
 */
export const fijarCodos = (g: Graph, id: WireId, codos: number[]): Graph => ({ ...g, cables: g.cables.map((c) => (c.id === id ? { ...c, codos } : c)) });

/** El valor de una constante y, si cambia, su tipo (una I32 que recibe un decimal pasa a DBL). */
export const fijarValor = (g: Graph, id: NodeId, value: Value, type?: DataType): Graph =>
  cambiarNodo(g, id, (n) => ({ ...n, config: { ...n.config, value, ...(type !== undefined ? { type } : {}) } }));

/**
 * Representation: changes the numeric type of a constant, a control or an
 * indicator and converts its values (the default and the current one) to it.
 * The palette's DBL constant is the general numeric one with the representation
 * set, so changing it makes it one. Wires are kept: whatever no longer fits
 * breaks or gets a coercion dot when the types are resolved.
 */
export const fijarRepresentacion = (g: Graph, id: NodeId, tipo: DataType): Graph =>
  cambiarNodo(g, id, (n) => {
    if (n.tipo === "const" && tipo === DBL) return n;
    return {
      ...n,
      tipo: n.tipo === "const" ? "num-const" : n.tipo,
      config: { ...n.config, type: tipo, value: convertirValor(n.config?.value ?? 0, tipo) },
      ...(n.currentValue !== undefined && { currentValue: convertirValor(n.currentValue, tipo) }),
    };
  });

/** Cambia campos de la configuración de un nodo: el modo de Compound Arithmetic, sus entradas invertidas… */
export const fijarConfig = (g: Graph, id: NodeId, cambios: NodeConfig): Graph => cambiarNodo(g, id, (n) => ({ ...n, config: { ...n.config, ...cambios } }));

const indice = (puerto: string): number => Number(puerto.slice(puerto.lastIndexOf("-") + 1));
const conIndice = (puerto: string, i: number): string => `${puerto.slice(0, puerto.lastIndexOf("-") + 1)}${i}`;

/**
 * Renumera las entradas de un nodo con entradas variables: `f` da el índice
 * nuevo de cada una, o -1 si desaparece. Sus cables y sus marcas de invertida
 * la siguen; los de las que desaparecen se borran (spec/05 regla 30).
 */
function renumerar(g: Graph, id: NodeId, n: number, f: (index: number) => number): Graph {
  const cables: Wire[] = [];
  for (const c of g.cables) {
    if (c.a.nodo !== id || !/-\d+$/.test(c.a.puerto)) {
      cables.push(c);
      continue;
    }
    const nuevo = f(indice(c.a.puerto));
    if (nuevo >= 0) cables.push({ ...c, a: { ...c.a, puerto: conIndice(c.a.puerto, nuevo) } });
  }
  const g2 = cambiarNodo({ ...g, cables }, id, (nodo) => ({
    ...nodo,
    config: {
      ...nodo.config,
      inputs: n,
      inverted: (nodo.config?.inverted ?? []).flatMap((p) => (p === "result" ? [p] : f(indice(p)) >= 0 ? [conIndice(p, f(indice(p)))] : [])),
    },
  }));
  return g2;
}

/** Fija cuántas entradas tiene el nodo: se añaden o se quitan por abajo, como al estirarlo. */
export function fijarEntradas(g: Graph, cat: Catalog, id: NodeId, n: number): Graph {
  const nodo = g.nodos.find((k) => k.id === id)!;
  const n2 = Math.max(cat.bloque(nodo.tipo).entradas!.minimo, n);
  return renumerar(g, id, n2, (i) => (i < n2 ? i : -1));
}

/**
 * Estirar por arriba: `extra` entradas nuevas encima (negativo: se quitan las
 * de arriba), y las que había bajan de índice con sus cables.
 */
export function desplazarEntradas(g: Graph, cat: Catalog, id: NodeId, extra: number): Graph {
  const nodo = g.nodos.find((k) => k.id === id)!;
  const n = cat.puertos(nodo).in.length;
  return renumerar(g, id, n + extra, (k) => (k + extra >= 0 ? k + extra : -1));
}

/** Add Input sobre una entrada: la nueva va justo debajo. */
export function anadirEntrada(g: Graph, cat: Catalog, id: NodeId, puerto: string): Graph {
  const nodo = g.nodos.find((k) => k.id === id)!;
  const n = cat.puertos(nodo).in.length;
  const i = indice(puerto);
  return renumerar(g, id, n + 1, (k) => (k > i ? k + 1 : k));
}

/** Remove Input sobre una entrada: se va ella, con su cable, y las de debajo suben. */
export function quitarEntrada(g: Graph, cat: Catalog, id: NodeId, puerto: string): Graph {
  const nodo = g.nodos.find((k) => k.id === id)!;
  const n = cat.puertos(nodo).in.length;
  if (n <= cat.bloque(nodo.tipo).entradas!.minimo) return g;
  const i = indice(puerto);
  return renumerar(g, id, n - 1, (k) => (k === i ? -1 : k > i ? k - 1 : k));
}

/** Invert: la entrada o la salida se invierte; en el diagrama lleva un circulito. */
export const alternarInvertida = (g: Graph, id: NodeId, puerto: string): Graph =>
  cambiarNodo(g, id, (n) => {
    const inv = n.config?.inverted ?? [];
    return { ...n, config: { ...n.config, inverted: inv.includes(puerto) ? inv.filter((p) => p !== puerto) : [...inv, puerto] } };
  });

/** Visible Items ▸ Terminals: el nodo enseña sus terminales en vez de su icono. */
export const alternarTerminales = (g: Graph, id: NodeId): Graph =>
  cambiarNodo(g, id, (n) => ({ ...n, vista: { ...n.vista, terminales: !n.vista?.terminales } }));

/** How a check finds a node by its id: one that goes over every wire brings an index, since a search for each is slow in a large diagram. */
type FindNode = (id: NodeId | undefined) => DiagramNode | undefined;

/**
 * Why a wire from the output `from` to the input `to` crosses a structure's border, or passes between two of its frames, as no
 * wire may (DT-041, spec/03 Rule 5b): what crosses a border goes through a tunnel. Undefined when it does not.
 */
function borderFault(g: Graph, find: FindNode, cat: Catalog, from: TerminalEnd, to: TerminalEnd): string | undefined {
  const source = find(from.nodo)!;
  const output = cat.puertos(source).out.find((port) => port.name === from.puerto);
  const scope = scopeOfPort(find, source, output);
  const loop = find(loopOfInitializer(g, find(to.nodo)!, to.puerto));
  // The initializer of a Feedback Node moved out of a loop is on that loop's border: what reaches it is wired to the loop (DT-109 §6).
  const sink = loop && loop.dentro === scope ? loop : find(to.nodo)!;
  const input = cat.puertos(sink).in.find((port) => port.name === to.puerto);
  if (scope !== scopeOfPort(find, sink, input)) return "The two terminals are on different sides of a structure's border: the wire has to go through a tunnel.";
  const [fromFrame, toFrame] = [source.marco ?? output?.marco, sink.marco ?? input?.marco];
  if (fromFrame === undefined || toFrame === undefined || fromFrame === toFrame) return undefined;
  // A sequence's frame passes data to a later one, never to an earlier one.
  if (!esSecuencia(find(scope))) return "The two terminals are in different frames of the Case.";
  return fromFrame > toFrame ? "A sequence frame only passes data to the frames after it." : undefined;
}

/**
 * Une dos terminales, en el orden en que se pulsaron. Devuelve el diagrama y,
 * si no se pudo, el motivo (spec/05 regla 31). Un cable entre tipos que no
 * convierten sí se crea, roto, como en LabVIEW (spec/06-visual.md §5.1): lo
 * dice `tipos()`. Lo que no se crea es lo que no tiene sentido como cable.
 */
export function conectar(g: Graph, cat: Catalog, t1: Terminal, t2: Terminal, codos?: number[]): { g: Graph; id?: WireId; motivo?: string } {
  if (t1.dir === t2.dir) {
    const motivo = t1.dir === "out" ? "Both terminals are outputs: a wire goes from an output to an input." : "Both terminals are inputs: a wire needs an output to feed it.";
    return { g, motivo };
  }
  const [de, a] = t1.dir === "out" ? [t1, t2] : [t2, t1];
  cat.puerto(nodoDe(g, de.nodo)!, de.puerto, "out");
  cat.puerto(nodoDe(g, a.nodo)!, a.puerto, "in");
  const motivo = borderFault(g, (id) => nodoDe(g, id), cat, de, a);
  if (motivo) return { g, motivo };
  const ya = g.cables.find((c) => c.de.nodo === de.nodo && c.de.puerto === de.puerto && c.a.nodo === a.nodo && c.a.puerto === a.puerto);
  if (ya) return { g, id: ya.id };
  // Regla 32: la entrada ocupada se queda con el cable nuevo.
  const cables = g.cables.filter((c) => !(c.a.nodo === a.nodo && c.a.puerto === a.puerto));
  const id = `c${g.siguiente}`;
  const cable: Wire = { id, de: { nodo: de.nodo, puerto: de.puerto }, a: { nodo: a.nodo, puerto: a.puerto } };
  if (codos) cable.codos = codos;
  const conCable = { ...g, cables: [...cables, cable], siguiente: g.siguiente + 1 };
  return { g: nameUnbundleRows(ajustarIndices(conCable, cat, a), cat, a), id };
}

/** The nodes whose rows name elements of the cluster wired in: Unbundle By Name (DT-050) and Bundle By Name (DT-083). */
const NAMED_ROW_BLOCKS = new Set(["unbundle-by-name", "bundle-by-name"]);
export const hasNamedRows = (node: DiagramNode | undefined): node is DiagramNode => NAMED_ROW_BLOCKS.has(node?.tipo as string);

/** A row's terminal: an output of Unbundle By Name, an input of Bundle By Name. */
const rowWireEnd = (node: DiagramNode): "a" | "de" => (node.tipo === "bundle-by-name" ? "a" : "de");

/**
 * Unbundle By Name and Bundle By Name give each row that has no name yet the
 * element after the row above it (the first row, the first element; past the
 * last element, the last again), as LabVIEW does when a cluster is wired or the
 * node grows (labview-captures/reports/2026-10-15-unbundle-by-name.md, Q1 and Q2;
 * 2026-11-06-bundle-by-name.md, Q2). Rows that already have a name keep it (DT-050).
 */
function nameUnbundleRows(g: Graph, cat: Catalog, destino: { nodo: NodeId }): Graph {
  const node = nodoDe(g, destino.nodo);
  if (!hasNamedRows(node)) return g;
  const fields = unbundleInput(g, cat, node.id)?.cluster.map((f) => f.name);
  if (!fields?.length) return g;
  const rows = (node.config?.items ?? cat.bloque(node.tipo).config!.items.value) as NamedRow[];
  if (!rows.includes(null)) return g;
  const named: NamedRow[] = [];
  for (const field of rows) {
    const previous = named.length ? fields.indexOf(named[named.length - 1]!) : -1;
    named.push(field ?? fields[Math.min(previous + 1, fields.length - 1)]);
  }
  return cambiarNodo(g, node.id, (n) => ({ ...n, config: { ...n.config, items: named } }));
}

/** The cluster wired into an Unbundle By Name or a Bundle By Name, or undefined when nothing is wired. */
function unbundleInput(g: Graph, cat: Catalog, nodeId: NodeId): ClusterType | undefined {
  const wire = g.cables.find((c) => c.a.nodo === nodeId && c.a.puerto === "cluster" && conectado(c));
  const type = wire && tipos(g, cat).salidas.get(`${wire.de.nodo}.${wire.de.puerto}`);
  return esCluster(type) ? type : undefined;
}

/**
 * Grows or shrinks an Unbundle By Name or a Bundle By Name to `count` rows, as dragging its bottom
 * handle does: new rows are named after the row above them (measured), and the
 * wires of the rows that go away are deleted (shrinking is unverified in LabVIEW).
 */
export function resizeUnbundleRows(g: Graph, cat: Catalog, nodeId: NodeId, count: number): Graph {
  const node = nodoDe(g, nodeId)!;
  const rows = (node.config?.items ?? cat.bloque(node.tipo).config!.items.value) as NamedRow[];
  const items = count > rows.length ? [...rows, ...Array(count - rows.length).fill(null)] : rows.slice(0, Math.max(1, count));
  const resized = cambiarNodo(g, nodeId, (n) => ({ ...n, config: { ...n.config, items } }));
  const end = rowWireEnd(node);
  const ports = cat.puertos(nodoDe(resized, nodeId)!);
  const kept = new Set((end === "a" ? ports.in : ports.out).map((p) => p.name));
  const pruned = { ...resized, cables: resized.cables.filter((c) => c[end].nodo !== nodeId || kept.has(c[end].puerto)) };
  return nameUnbundleRows(pruned, cat, { nodo: nodeId });
}

/** Select Item: the row shows another element; its wire stays and takes the new type (measured). */
export function selectUnbundleItem(g: Graph, nodeId: NodeId, row: number, field: string): Graph {
  return cambiarNodo(g, nodeId, (n) => ({ ...n, config: { ...n.config, items: n.config!.items!.map((f, k) => (k === row ? field : f)) } }));
}

/**
 * Remove Element: the row goes with its wire, and the rows below move up with
 * theirs (measured on the last row; on another row, unverified). The last row
 * left is never removed.
 */
export function removeUnbundleRow(g: Graph, cat: Catalog, nodeId: NodeId, row: number): Graph {
  const node = nodoDe(g, nodeId)!;
  const rows = (node.config?.items ?? cat.bloque(node.tipo).config!.items.value) as NamedRow[];
  if (rows.length <= 1) return g;
  const port = (k: number): string => `element-${k}`;
  const end = rowWireEnd(node);
  const rowOf = (c: Wire): number => (c[end].nodo === nodeId && c[end].puerto!.startsWith("element-") ? Number(c[end].puerto!.slice("element-".length)) : -1);
  const cables = g.cables
    .filter((c) => rowOf(c) !== row)
    .map((c) => (rowOf(c) > row ? { ...c, [end]: { ...c[end], puerto: port(rowOf(c) - 1) } } : c));
  return cambiarNodo({ ...g, cables }, nodeId, (n) => ({ ...n, config: { ...n.config, items: rows.filter((_, k) => k !== row) } }));
}

/**
 * Index Array shows one index per dimension of the array wired to it, as
 * LabVIEW does by itself (DT-044); the wires of indices that disappear go away.
 */
function ajustarIndices(g: Graph, cat: Catalog, destino: TerminalEnd): Graph {
  const nodo = nodoDe(g, destino.nodo)!;
  if (nodo.tipo !== "index-array" || destino.puerto !== "array") return g;
  const cable = g.cables.find((c) => c.a.nodo === nodo.id && c.a.puerto === "array")!;
  const dims = dimensionsOf(tipos(g, cat).salidas.get(`${cable.de.nodo}.${cable.de.puerto}`));
  if (!dims || dims === (nodo.config?.dims ?? 1)) return g;
  const conDims = cambiarNodo(g, nodo.id, (n) => ({ ...n, config: { ...n.config, dims } }));
  const quedan = new Set(cat.puertos(nodoDe(conDims, nodo.id)!).in.map((p) => p.name));
  return { ...conDims, cables: conDims.cables.filter((c) => c.a.nodo !== nodo.id || quedan.has(c.a.puerto)) };
}

/**
 * The nodes in topological order (Kahn), and those in a cycle, returned as data (Rule 9): only the ones that depend on
 * their own output, not those that come after them (issue #17). With a cycle, what it holds back goes at the end of
 * `orden`, each cycle before what it feeds.
 */
export function orden(g: Graph): { orden: NodeId[]; ciclo: NodeId[] } {
  const edges = [...g.cables.filter(conectado).map((c) => ({ de: c.de.nodo, a: c.a.nodo })), ...registrationsBeforeTheirEvents(g)];
  const waitsFor = new Map(g.nodos.map((n) => [n.id, 0]));
  const feeds = new Map(g.nodos.map((n): [NodeId, NodeId[]] => [n.id, []]));
  for (const { de, a } of edges) {
    waitsFor.set(a, waitsFor.get(a)! + 1);
    feeds.get(de)!.push(a);
  }
  const ordered = g.nodos.filter((n) => waitsFor.get(n.id) === 0).map((n) => n.id);
  // The list grows while it is walked: a node goes in when everything it waits for is in.
  for (const id of ordered) {
    for (const fed of feeds.get(id)!) {
      waitsFor.set(fed, waitsFor.get(fed)! - 1);
      if (waitsFor.get(fed) === 0) ordered.push(fed);
    }
  }
  if (ordered.length === g.nodos.length) return { orden: ordered, ciclo: [] };
  const heldBack = new Set(g.nodos.map((n) => n.id).filter((id) => waitsFor.get(id)! > 0));
  const heldEdges = edges.filter(({ de, a }) => heldBack.has(de) && heldBack.has(a));
  const inCycle = new Set(edgesInCycles(heldEdges).flatMap(({ de, a }) => [de, a]));
  return { orden: [...ordered, ...stronglyConnectedComponents([...heldBack], heldEdges).reverse().flat()], ciclo: [...heldBack].filter((id) => inCycle.has(id)) };
}

/** The terminal of a registration refnum that the structure `id` has, if any (DT-185). */
export const registrationTerminalOf = (g: Graph, id: NodeId | undefined): DiagramNode | undefined => (id === undefined ? undefined : g.nodos.find((node) => node.tipo === EVENT_REGISTRATION_TERMINAL && node.dentro === id));

/** What the registration wired to the Event Structure `id` is registered for, by the inputs' types already resolved; none with nothing wired. */
export const registeredSourcesIn = (g: Graph, id: NodeId | undefined, inputTypes: ReadonlyMap<string, DataType | undefined>): RegisteredSource[] => sourcesOf(inputTypes.get(`${registrationTerminalOf(g, id)?.id}.${REGISTRATION_PORT}`));

/** An event data node gives what the registration wired to its structure says, with no wire between the two: it comes after that terminal. */
function registrationsBeforeTheirEvents(g: Graph): { de: NodeId; a: NodeId }[] {
  const terminals = g.nodos.filter((node) => node.tipo === EVENT_REGISTRATION_TERMINAL);
  return terminals.flatMap((terminal) => g.nodos.filter((node) => node.tipo === EVENT_DATA_NODE && node.dentro === terminal.dentro).map((node) => ({ de: terminal.id, a: node.id })));
}

/** The inputs of a node; a Disable structure's output tunnel has the active frame's first, since it is the one that gives the tunnel its type. */
function activeFrameFirst(g: Graph, cat: Catalog, node: DiagramNode, inputs: Port[]): Port[] {
  const structure = node.tipo === "case-tunnel-out" ? nodoDe(g, node.dentro) : undefined;
  if (!isDisableStructure(structure)) return inputs;
  const active = activeFrameOf(structure, cat.symbols);
  return [...inputs.filter((port) => port.marco === active), ...inputs.filter((port) => port.marco !== active)];
}

/** The wires that close a cycle among `cycleNodes`; one that joins two cycles is not in either. */
function wiresOfCycles(g: Graph, cycleNodes: NodeId[]): Set<WireId> {
  const nodes = new Set(cycleNodes);
  const candidates = g.cables.filter(conectado).filter((c) => nodes.has(c.de.nodo) && nodes.has(c.a.nodo));
  return new Set(edgesInCycles(candidates.map((c) => ({ id: c.id, de: c.de.nodo, a: c.a.nodo }))).map(({ id }) => id));
}

/** The element of an array type, or none. */
const elementTypeOf = (type: DataType | undefined): ElementType | undefined => (esArray(type) ? type.array : undefined);

/** Whether all the elements of a cluster are of one type, and there is one: what Cluster To Array takes (an I32 with a DBL does not go, measured). */
function isUniformCluster(type: DataType | undefined): type is ClusterType {
  if (!esCluster(type) || !type.cluster.length || type.cluster.some((field) => esArray(field.type))) return false;
  return type.cluster.every((field) => iguales(field.type, type.cluster[0].type));
}
const elementsOfCluster = (type: DataType | undefined): DataType | undefined => (isUniformCluster(type) ? arrayOf(type.cluster[0].type as ElementType) : undefined);

/** Whether an element is a number or a point, a cluster of two (Interpolate and Threshold 1D Array). */
const isNumberOrPoint = (type: DataType): boolean => esNumerico(type) || (esCluster(type) && type.cluster.length === 2 && type.cluster.every((field) => esNumerico(field.type)));

const DEFAULT_CLUSTER_SIZE = 9;
/** The names of Array To Cluster's elements are their places (measured: the array's label and "[k]"). */
const repeatedCluster = (element: ElementType, node: DiagramNode): ClusterType => ({ cluster: Array.from({ length: node.config?.["cluster-size"] ?? DEFAULT_CLUSTER_SIZE }, (_, index) => ({ name: `[${index}]`, type: element })) });

/** Replaces the variables of a declared type. */
function sustituir(t: PortType | undefined, vars: TypeVariables): DataType | undefined {
  if (t && typeof t === "object") {
    if ("num" in t) {
      const v = vars[t.num] ?? DBL;
      return t.flotante && esEntero(v) ? DBL : v;
    }
    // The functions that split or join numbers: half or double the bits, unsigned. An enum counts as its U16.
    if ("mitad" in t || "doble" in t) {
      const v = vars[(t as Partial<HalfPattern & DoublePattern>).mitad ?? (t as DoublePattern).doble];
      if (!esNumerico(v)) return undefined;
      return `u${Math.min(64, Math.max(8, NUMERICOS[representacion(v)].bits * ("mitad" in t ? 0.5 : 2)))}` as NumericType;
    }
    if ("elemOArray" in t) return vars[t.elemOArray] ?? DBL;
    if ("logico" in t) {
      // Sin nada cableado, booleano; con coma flotante, el entero de sus mismos bits.
      const v = vars[t.logico] ?? "boolean";
      return esNumerico(v) && !esEntero(v) ? (v === "sgl" ? "i32" : "i64") : v;
    }
    // Comparison: un booleano, un número o una cadena; sin nada cableado, DBL.
    if ("escalar" in t) return vars[t.escalar] ?? t.defecto ?? DBL;
    // Las funciones de carácter (Decimal Digit?…): una cadena o un número; sin nada cableado, una cadena.
    if ("texto" in t) return vars[t.texto] ?? "string";
    // A path or a string: Build Path's name, which with nothing wired is a path (as since LabVIEW 2020),
    // and Empty String/Path?, which is a string.
    if ("oviReference" in t) return vars[t.oviReference] ?? THIS_OVI_TYPE;
    if ("anyReference" in t) return vars[t.anyReference] ?? THIS_OVI_TYPE;
    if ("pathOrString" in t) return vars[t.pathOrString] ?? t.defecto ?? PATH;
    // A file function's `file`: a path or a file refnum; with nothing wired, a path (the dialog).
    if ("pathOrRefnum" in t) return vars[t.pathOrRefnum] ?? PATH;
    // The moment of a function of dates: a time stamp, or a number of seconds, which with nothing wired is now.
    if ("stampOrNumber" in t) return vars[t.stampOrNumber] ?? TIME_STAMP;
    if ("errorOrErrors" in t) return vars[t.errorOrErrors] ?? ERROR;
    // A Call Library Function Node's pointer-sized integer: a number, or the DAQ task wired to it.
    if ("numberOrTask" in t) return vars[t.numberOrTask] ?? t.number;
    // Write to Text File's text: a string, or a 1D array of strings written as lines; a string unwired.
    if ("textOrLines" in t) return vars[t.textOrLines] ?? "string";
    // The spreadsheet functions' array: one or two dimensions of numbers or strings; unwired, its default (DT-067).
    if ("spreadsheetArray" in t) return vars[t.spreadsheetArray] ?? t.defecto;
    // An input that says whether it is wired, and an output whose type follows it: Read Lines gives an
    // array of strings with count wired and a string, the next line, without it (measured).
    if ("marksWired" in t) return t.is;
    if ("ifWired" in t) return sustituir(vars[t.ifWired] ? t.then : t.else, vars);
    if ("var" in t) return vars[t.var] ?? t.defecto;
    if ("collection" in t) return vars[t.collection];
    if ("set" in t) {
      const element = sustituir(t.set, vars);
      return element === undefined ? undefined : { set: element };
    }
    if ("map" in t) {
      const [key, value] = [sustituir(t.map.key, vars), sustituir(t.map.value, vars)];
      return key === undefined || value === undefined ? undefined : { map: { key, value } };
    }
    if ("wholeArray" in t) return vars[t.wholeArray] ?? t.defecto;
    if ("elementOf" in t) return elementTypeOf(vars[t.elementOf]);
    if ("uniformCluster" in t) return vars[t.uniformCluster];
    if ("elementsOf" in t) return elementsOfCluster(vars[t.elementsOf]);
    // A queue's refnum, of the element type its variable holds (DT-130).
    if ("queueOf" in t) return vars[t.queueOf] === undefined ? undefined : queueRefnum(vars[t.queueOf]!);
    // A notifier's, of its notification's (DT-170).
    if ("notifierOf" in t) return vars[t.notifierOf] === undefined ? undefined : notifierRefnum(vars[t.notifierOf]!);
    if ("userEventOf" in t) return vars[t.userEventOf] === undefined ? undefined : strictRefnum(USER_EVENT_CLASS, vars[t.userEventOf]);
    if ("refnumOfClass" in t) return vars[t.refnumOfClass];
    if ("dataOf" in t) return (vars[t.dataOf] as RefnumType | undefined)?.of;
    if ("eventChoice" in t) return vars[t.eventChoice] ?? { enum: [...EVENT_TYPE_ITEMS] };
    if ("clusterOf" in t) return vars[t.clusterOf];
    // An unwired Bundle's output: the cluster of its rows' types (DT-098).
    if ("rowsCluster" in t) return rowsClusterType(t.rowsCluster, vars);
    // An element looked up by name in the cluster wired in; none of that name, no type (DT-050).
    // Only `clusterOf` binds the variable a `fieldOf` reads, and only to a cluster.
    if ("fieldOf" in t) return elementNamed((vars[t.fieldOf] as ClusterType | undefined)?.cluster ?? [], t.field)?.type;
    if ("array" in t) {
      const e = sustituir(t.array, vars);
      // A dimension count written as a number stays: a Call Library parameter of a 2D array is a 2D array, not a 1D one.
      // Blocks also write `dims` as a word ("any", "config") that other code reads; those are left to it.
      return e === undefined ? undefined : arrayOf(e, Number.isInteger(t.dims) ? (t.dims as number) : 1);
    }
  }
  // What is left is a type itself: a scalar, an enum, a cluster or a refnum ("error" was made the error cluster before).
  return t as DataType | undefined;
}

/**
 * The dimensions of Build Array (DT-044, measured in LabVIEW 2026 Q3): inputs
 * that all have the same dimensions are stacked into one more (two 1D give a
 * 2D, two 2D a 3D); otherwise the largest ones are appended to (a 2D and a 1D
 * give a 2D with one more row, an element and a 1D a longer 1D). With
 * Concatenate Inputs, arrays are joined without adding a dimension. An input
 * with fewer than one dimension less breaks its wire. `null` if the node is
 * not a Build Array.
 */
function dimensionesDeBuildArray(n: DiagramNode, ins: Port[], tipoQueLlega: (puerto: string) => DataType | undefined): BuildArrayDimensions | null {
  if (n.tipo !== "build-array") return null;
  const entradas = ins.filter((p) => p.type && typeof p.type === "object" && "elemOArray" in p.type);
  const dims = entradas.map((p) => tipoQueLlega(p.name)).filter((t) => t !== undefined).map(dimensionsOf);
  const mayor = Math.max(0, ...dims);
  const todasIguales = dims.length > 0 && dims.every((d) => d === mayor);
  const salida = n.config?.concatenate ? Math.max(mayor, 1) : todasIguales ? mayor + 1 : mayor;
  return {
    salida,
    entrada: (nombrePuerto: string, elemento: DataType | undefined): DataType | undefined => {
      if (elemento === undefined || !entradas.some((p) => p.name === nombrePuerto)) return elemento;
      const llega = dimensionsOf(tipoQueLlega(nombrePuerto));
      const esperado = llega >= salida - 1 ? llega : salida - 1;
      return esperado === 0 ? elemento : arrayOf(elemento, esperado);
    },
  };
}

/** The element of each instance of Read Delimited Spreadsheet: Double, Integer (I64), System String and UTF-8 String (measured). */
export const DELIMITED_INSTANCE_ELEMENTS: Readonly<Record<string, ElementType>> = Object.freeze({ double: DBL, integer: "i64", string: "string", "utf-8-string": "string" });

/**
 * The type of an output that depends on what is wired, not only on the
 * variables (DT-044, measured in LabVIEW 2026 Q3):
 * - `sizesOf`: Array Size gives an I32 for a 1D array and a 1D array of I32,
 *   one size per dimension, for more.
 * - `indexedFrom`: Index Array takes one dimension away for each wired index; in
 *   1D the index defaults to 0 and gives the element.
 */
function tipoDeSalida(declarado: PortType | undefined, vars: TypeVariables, nodo: DiagramNode, ins: Port[], tipoEntrada: (puerto: string) => DataType | undefined, cableada: (puerto: string) => boolean): DataType | undefined {
  if (declarado && typeof declarado === "object" && "sizesOf" in declarado) {
    const array = tipoEntrada(declarado.sizesOf);
    return esArray(array) && dimensionsOf(array) > 1 ? { array: "i32" } : "i32";
  }
  if (declarado && typeof declarado === "object" && "indexedFrom" in declarado) {
    const array = tipoEntrada(declarado.indexedFrom);
    if (!esArray(array)) return undefined;
    const dims = dimensionsOf(array);
    if (dims === 1) return array.array;
    const indices = ins.filter((p) => p.name.startsWith("index"));
    const unwired = indices.filter((p) => !cableada(p.name)).length;
    return unwired === 0 ? array.array : arrayOf(array.array, unwired);
  }
  // Read Delimited Spreadsheet: its instance, chosen on the node, gives the element of its arrays (DT-067 §9).
  if (declarado && typeof declarado === "object" && "delimitedInstance" in declarado) {
    const element = DELIMITED_INSTANCE_ELEMENTS[(nodo.config?.instance as string | undefined) ?? "double"];
    return declarado.dims === 1 ? { array: element } : arrayOf(element, declarado.dims);
  }
  if (declarado && typeof declarado === "object" && "repeated" in declarado) {
    const element = elementTypeOf(vars[declarado.repeated]);
    return element === undefined ? undefined : repeatedCluster(element, nodo);
  }
  // Initialize Array: as many dimensions as size inputs.
  if (declarado && typeof declarado === "object" && (declarado as Partial<ArrayPattern>).dims === "config") {
    const e = sustituir((declarado as ArrayPattern).array, vars);
    return e === undefined ? undefined : arrayOf(e, nodo.config?.dims ?? 1);
  }
  return sustituir(declarado, vars);
}

/**
 * Takes a type to what the variable that declares it admits: `entero` (a float goes to `float-as`, or to the integer of
 * its own bits, as in the bitwise modes), and `min` and `max` (the bits, for Join Numbers).
 */
function restringir(t: DataType, decl: NumPattern): DataType {
  if (!esNumerico(t)) return t;
  if (decl.entero && !esEntero(t)) t = decl["float-as"] ?? (t === "sgl" ? "i32" : "i64");
  const { bits, signo } = NUMERICOS[typeof t === "string" ? t : "u16"];
  const con = (n: number): NumericType => `${signo ? "i" : "u"}${n}` as NumericType;
  if (decl.min && bits < decl.min) return con(decl.min);
  if (decl.max && bits > decl.max) return con(decl.max);
  return t;
}

/**
 * The type of a variable bound to `bound` when `arriving` comes too: numbers go to their common type, a variant takes in
 * anything, in either order (DT-147 §5), and of two other kinds the first stays, so the second wire breaks.
 */
function joined(bound: DataType | undefined, arriving: DataType): DataType {
  if (bound === undefined || arriving === VARIANT) return arriving;
  return esNumerico(bound) && esNumerico(arriving) ? comun(bound, arriving) : bound;
}

/** Whether a wire of `type` that enters a For Loop is indexed from the start: an array's, a map's or a set's (measured, DT-179). */
const isIndexed = (type: DataType | undefined): boolean => esArray(type) || isCollection(type);

/** Whether Flatten To String and To XML take a value of `type`, or, with "json", Flatten To JSON: a cluster or an array, with neither paths nor enums in it nor two elements of one name (measured). */
function canBeFlattened(type: DataType, as: "flat" | "json", isInside = false): boolean {
  if (esCluster(type)) {
    const names = type.cluster.map((field) => field.name);
    return (as === "flat" || new Set(names).size === names.length) && type.cluster.every((field) => canBeFlattened(field.type, as, true));
  }
  if (esArray(type)) return canBeFlattened(type.array, as, true);
  if (as === "json" && !isInside) return false;
  if (type === PATH || esEnum(type)) return as === "flat";
  return esNumerico(type) || type === "boolean" || type === "string";
}

/** Why a value of type `arriving` does not go into an input of the functions that flatten (`only`), in words that say what does. */
function flattenedWireReason(expected: PortType | undefined, arriving: DataType): string | null {
  const only = typeof expected === "object" && "var" in expected ? expected.only : undefined;
  if (!only || canBeFlattened(arriving, only)) return null;
  const takes = only === "json" ? "a cluster whose elements have different names, or an array, with neither paths nor enums in it" : "numbers, Booleans, strings, paths, enums, and arrays and clusters of them";
  return `This input takes ${takes}: the wire carries ${nombre(arriving)}.`;
}

/** The types of the function `node` on values that are neither arrays nor clusters (undefined, a terminal with no wire); null when one of them does not go into it. */
export function typesOnValues(cat: Catalog, node: DiagramNode, types: (DataType | undefined)[]): TerminalTypes | null {
  const withStamps = timeStampTypes(node.tipo, types);
  if (withStamps !== undefined) return withStamps;
  const { in: ins, out: outs } = cat.puertos(node);
  const vars: TypeVariables = {};
  ins.forEach((p, input) => ligar(p.type, types[input], vars));
  for (const { type } of ins) if (type && typeof type === "object" && "num" in type && type.defecto) vars[type.num] ??= type.defecto;
  const expected = ins.map((p) => sustituir(p.type, vars));
  const goesIn = (type: DataType | undefined, input: number): boolean => type === undefined || iguales(expected[input], type) || (esNumerico(type) && esNumerico(expected[input]));
  return types.every(goesIn) ? { ins: expected, outs: outs.map((p) => sustituir(p.type, vars)) } : null;
}

/**
 * The types of a function of one value that has arrays or clusters wired (DT-155), or null when it has none, or they do not go together: it is then resolved as any other and its wires break. In the mode
 * Compare Aggregates both sides are compared whole.
 */
function overContainers(cat: Catalog, node: DiagramNode, types: (DataType | undefined)[]): TerminalTypes | null {
  if (!cat.bloque(node.tipo).elementwise || !types.some(isContainer)) return null;
  if (node.config?.["compare-aggregates"]) return comparedWhole(cat, node, types);
  const onValues = (values: (DataType | undefined)[]): TerminalTypes | null => typesOnValues(cat, node, values);
  const lifted = liftedTypes(types, onValues);
  if (!lifted) return withoutOne(types, onValues);
  // A wire's own type stays, whose values are converted one by one, but for an array of numbers, which has its coercion dot.
  return { ...lifted, ins: types.map((type, input) => (type === undefined || !isContainer(type) || (esArray(type) && !isContainer(type.array)) ? lifted.ins[input] : type)) };
}

/** The types without the last wire that keeps the others from going together, whose terminal then waits for what the first has: only that wire breaks. */
function withoutOne(types: (DataType | undefined)[], onValues: (types: (DataType | undefined)[]) => TerminalTypes | null): TerminalTypes | null {
  const wired = types.flatMap((type, input) => (type === undefined ? [] : [input]));
  for (const left of wired.slice(1).reverse()) {
    const rest = liftedTypes(types.map((type, input) => (input === left ? undefined : type)), onValues);
    if (rest) return { ...rest, ins: rest.ins.map((type, input) => (input === left ? types[wired[0]] : type)) };
  }
  return null;
}

/** The types of a comparison of wholes: its Booleans are scalars and the other outputs are as what they come from. */
function comparedWhole(cat: Catalog, node: DiagramNode, types: (DataType | undefined)[]): TerminalTypes | null {
  const [first] = types.filter((type) => type !== undefined);
  if (!types.every((type) => type === undefined || areComparedWhole(first, type))) return null;
  // Max & Min and In Range and Coerce give one of their inputs back, so these are all of one type.
  const outs = cat.puertos(node).out.map(({ type }) => (type === "boolean" ? "boolean" : first));
  const isOfOneType = outs.every((type) => type === "boolean") || types.every((type) => type === undefined || iguales(type, first));
  return isOfOneType ? { ins: types.map((type) => type ?? first), outs } : null;
}

/** Binds the variables of a declared type to the type its wire brings. */
function ligar(declarado: PortType | undefined, llega: DataType | undefined, vars: TypeVariables): void {
  if (!declarado || typeof declarado !== "object" || llega === undefined) return;
  if ("num" in declarado) {
    // Not A Number/Path/Refnum? takes a path, a file refnum or a control reference as well as a number (DT-067, DT-072).
    if (declarado.orPath && (llega === PATH || llega === FILE_REFNUM || esRefnum(llega))) {
      vars[declarado.num] ??= llega;
      return;
    }
    if ((declarado.orString && llega === "string") || (declarado.orCollection && isCollection(llega))) {
      vars[declarado.num] ??= llega;
      return;
    }
    if (!esNumerico(llega) || (vars[declarado.num] !== undefined && !esNumerico(vars[declarado.num]))) return;
    // What a numeric variable is bound to here is a number: `restringir` keeps it one.
    vars[declarado.num] = restringir(vars[declarado.num] === undefined ? llega : comun(vars[declarado.num] as NumericType | EnumType, llega), declarado);
  } else if ("logico" in declarado) {
    // Booleano o numérico: lo que llega primero decide; lo otro, después, rompe el cable.
    if (llega !== "boolean" && !esNumerico(llega)) return;
    const v = vars[declarado.logico];
    vars[declarado.logico] = v === undefined ? llega : v === "boolean" || llega === "boolean" ? v : comun(v as NumericType | EnumType, llega as NumericType | EnumType);
  } else if ("escalar" in declarado) {
    // Booleano, cadena, cluster o número: lo que llega primero decide; mezclar clases rompe el cable.
    // Comprobado en LabVIEW 2026 Q3 (docs/reference/labview-errors.md §8): un túnel
    // de Case y Select aceptan clusters y cadenas; I32 con DBL da DBL; cadena con número rompe el cable.
    // A path is compared too (DT-067), never mixed with a string: the second wire breaks.
    // A Case tunnel takes any type (`anyType`): a VISA resource name or a DAQ task passes through it as in LabVIEW.
    const isTaken = declarado.anyType || (llega === VARIANT ? declarado.variants !== undefined : llega === "boolean" || llega === "string" || llega === PATH || esNumerico(llega) || esCluster(llega) || isCollection(llega));
    if (!isTaken) return;
    const bound = vars[declarado.escalar];
    // Compared with a plain value a variant breaks its wire, whichever was wired first (measured): the plain type stays.
    vars[declarado.escalar] = declarado.variants === "alone" && (bound === VARIANT || llega === VARIANT) ? (bound === undefined || bound === VARIANT ? llega : bound) : joined(bound, llega);
  } else if ("texto" in declarado) {
    if (llega !== "string" && !esNumerico(llega)) return;
    if (vars[declarado.texto] === undefined) vars[declarado.texto] = llega;
  } else if ("oviReference" in declarado) {
    if (isOviReference(llega)) vars[declarado.oviReference] ??= llega;
  } else if ("anyReference" in declarado) {
    if (isClosedReference(llega)) vars[declarado.anyReference] ??= llega;
  } else if ("pathOrString" in declarado) {
    if ((llega === PATH || llega === "string") && vars[declarado.pathOrString] === undefined) vars[declarado.pathOrString] = llega;
  } else if ("stampOrNumber" in declarado) {
    if (llega === TIME_STAMP || esNumerico(llega)) vars[declarado.stampOrNumber] ??= llega;
  } else if ("errorOrErrors" in declarado) {
    if (iguales(llega, ERROR) || (esArray(llega) && dimensionsOf(llega) === 1 && iguales(llega.array, ERROR))) vars[declarado.errorOrErrors] ??= llega;
  } else if ("numberOrTask" in declarado) {
    if (isDaqTask(llega) && vars[declarado.numberOrTask] === undefined) vars[declarado.numberOrTask] = llega;
  } else if ("pathOrRefnum" in declarado) {
    if ((llega === PATH || llega === FILE_REFNUM) && vars[declarado.pathOrRefnum] === undefined) vars[declarado.pathOrRefnum] = llega;
  } else if ("marksWired" in declarado) {
    // The variable holds `true`, not a type: only `ifWired` reads it, for its truth.
    (vars as Record<string, unknown>)[declarado.marksWired] = true;
  } else if ("textOrLines" in declarado) {
    const isLines = esArray(llega) && dimensionsOf(llega) === 1 && llega.array === "string";
    if ((llega === "string" || isLines) && vars[declarado.textOrLines] === undefined) vars[declarado.textOrLines] = llega;
  } else if ("spreadsheetArray" in declarado) {
    // A Boolean, cluster or path array, or one of more than two dimensions, breaks the wire (measured on Boolean).
    const element = esArray(llega) ? llega.array : undefined;
    const dimensionsFit = declarado.dims === undefined ? dimensionsOf(llega) <= 2 : dimensionsOf(llega) === declarado.dims;
    const fits = dimensionsFit && (element === "string" || esNumerico(element));
    if (fits && vars[declarado.spreadsheetArray] === undefined) vars[declarado.spreadsheetArray] = llega;
  } else if ("var" in declarado) {
    if (declarado.only && !canBeFlattened(llega, declarado.only)) return;
    if (vars[declarado.var] === undefined) vars[declarado.var] = llega;
    else if (declarado.joined) vars[declarado.var] = joined(vars[declarado.var], llega);
  } else if ("collection" in declarado) {
    if (isCollection(llega)) vars[declarado.collection] ??= llega;
  } else if ("set" in declarado) {
    if (isSet(llega)) ligar(declarado.set, llega.set, vars);
  } else if ("map" in declarado) {
    if (isMap(llega)) for (const part of ["key", "value"] as const) ligar(declarado.map[part], llega.map[part], vars);
  } else if ("wholeArray" in declarado) {
    const isTaken = esArray(llega) && (declarado.dims ?? [dimensionsOf(llega)]).includes(dimensionsOf(llega)) && (!declarado.points || isNumberOrPoint(llega.array));
    if (isTaken && vars[declarado.wholeArray] === undefined) vars[declarado.wholeArray] = llega;
  } else if ("uniformCluster" in declarado) {
    if (isUniformCluster(llega) && vars[declarado.uniformCluster] === undefined) vars[declarado.uniformCluster] = llega;
  } else if ("queueOf" in declarado) {
    if (isQueueRefnum(llega) && vars[declarado.queueOf] === undefined) vars[declarado.queueOf] = llega.of;
  } else if ("notifierOf" in declarado) {
    if (isNotifierRefnum(llega) && vars[declarado.notifierOf] === undefined) vars[declarado.notifierOf] = llega.of;
  } else if ("refnumOfClass" in declarado) {
    if (esRefnum(llega) && llega.refnum === declarado.class) vars[declarado.refnumOfClass] ??= llega;
  } else if ("eventChoice" in declarado) {
    if (isUserEventRefnum(llega)) vars[declarado.eventChoice] ??= llega;
  } else if ("clusterOf" in declarado) {
    if (esCluster(llega) && vars[declarado.clusterOf] === undefined) vars[declarado.clusterOf] = llega;
  } else if ("array" in declarado && esArray(llega)) {
    // A port declared with `dims: "any"` takes an array of any dimensions and its
    // variable the rest (DT-044); any other array port, only one dimension.
    if (declarado.dims === "any") ligar(declarado.array, withoutOneDimension(llega), vars);
    else if (dimensionsOf(llega) === 1) ligar(declarado.array, llega.array, vars);
  }
  // Una entrada de Build Array: un elemento o un array de elementos; E es el elemento.
  else if ("elemOArray" in declarado) {
    const e = esArray(llega) ? llega.array : llega;
    vars[declarado.elemOArray] = joined(vars[declarado.elemOArray], e) as ElementType;
  }
}

/**
 * Los tipos del diagrama, resueltos hacia delante en orden topológico (regla
 * 2c): el tipo de cada terminal de cada nodo, y de cada cable su tipo, si
 * lleva un punto de coerción en su entrada y, si está roto, por qué.
 *
 * Una variable numérica sin nada cableado queda en DBL, que es lo que enseña
 * LabVIEW en una función sin cablear.
 */
/**
 * The type of the panel object a Property Node is linked to, by its node name, or that the control reference wired
 * into it points at (DT-072 §2); undefined when there is none.
 */
export function linkedControlType(g: Graph, cat: Catalog, node: DiagramNode): DataType | undefined {
  const linked = g.nodos.find((candidate) => candidate.name === (node.config?.link ?? referencedControlName(g, node)));
  return linked && panelObjectType(cat, linked);
}

/**
 * The type a Local Variable carries: its object's (DT-111). A Waveform Chart's local carries one point, a DBL (measured,
 * reports/2026-11-28-local-variable-behavior.md Q8); a chart of arrays or clusters through a local is not measured.
 */
export function localVariableType(g: Graph, cat: Catalog, node: DiagramNode): DataType | undefined {
  const object = linkedObject(g, node);
  if (!object) return undefined;
  return object.tipo === "waveform-chart" ? DBL : panelObjectType(cat, object);
}

/**
 * The type a node linked to a panel object carries: a local's object, a global's item, a Property Node's control or,
 * with a reference wired, the data type `dataTypeOfReference(node)` gives.
 */
function linkedType(g: Graph, cat: Catalog, node: DiagramNode, dataTypeOfReference: (node: DiagramNode) => DataType | undefined, sources: readonly RegisteredSource[]): DataType | undefined {
  if (node.tipo === LOCAL_VARIABLE) return localVariableType(g, cat, node);
  if (node.tipo === GLOBAL_VARIABLE) return globalVariableType(cat, node);
  if (node.tipo === EVENT_DATA_NODE) return eventValueType(g, node, (panelObject) => panelObjectType(cat, panelObject), sources);
  return linkedControlType(g, cat, node) ?? dataTypeOfReference(node);
}

/** The type a Global Variable carries: its item's, in the global it links (DT-116); undefined while either is missing. */
export function globalVariableType(cat: Catalog, node: DiagramNode): DataType | undefined {
  // A global is a plain OVI, never a polymorphic one.
  const global = cat.findGlobal?.(node.config?.global as string | undefined) as LoadedOvi | null | undefined;
  const object = global && itemObject(global, node.config?.item as string | undefined);
  return object ? panelObjectType(global.cat, object) : undefined;
}

/** The type of the value a panel control or indicator holds. */
export function panelObjectType(cat: Catalog, panelObject: DiagramNode | ClusterElement): DataType | undefined {
  const block = cat.bloque(panelObject.tipo);
  if (block["type-from"] === "config") return panelObject.config?.type ?? block.config?.default?.type;
  // An element is read as a node: its ports depend only on its block and its configuration.
  const { in: inputs, out: outputs } = cat.puertos(panelObject as DiagramNode);
  // A panel object's terminal declares a type, never a pattern to resolve.
  return [...outputs, ...inputs][0]?.type as DataType | undefined;
}

/** The node name of the control a control reference wired into `node`'s reference terminal points at, if any. */
function referencedControlName(g: Graph, node: DiagramNode): string | undefined {
  const wire = g.cables.find((candidate) => candidate.a.nodo === node.id && candidate.a.puerto === "reference");
  const source = wire && g.nodos.find((candidate) => candidate.id === wire.de.nodo);
  return source?.tipo === "control-reference" ? source.config?.link ?? undefined : undefined;
}

/**
 * Why a wire into a polymorphic node is broken (DT-074 §5): LabVIEW's message, and what Solder adds to it. On
 * Automatic, no instance takes what is wired: what came in and which instances there are. With an instance picked
 * by hand, what that instance expects there. Null when the wire does not end on a polymorphic node.
 */
function polymorphicWireReason(g: Graph, cat: Catalog, wire: ConnectedWire, outputTypes: Map<string, DataType | undefined>, expected: DataType): string | null {
  const node = nodoDe(g, wire.a.nodo)!;
  const callee = cat.polymorphicOf?.(node);
  if (!callee) return null;
  const inputs = cat.puertos(node).in;
  // Solder's own words (DT-074 §5): a terminal with no label is named by the instance's terminal, so the reason still says where.
  const labelOf = (portName: string): string => {
    const port = inputs.find((candidate) => candidate.name === portName);
    return port?.label || port?.calleeName || portName;
  };
  if (!isAutomatic(node, callee.polymorphic)) {
    const instance = callee.polymorphic.instances[selectedInstance(node, callee.polymorphic)];
    return `${DIFFERENT_TYPES_MESSAGE} The instance "${instance.menuName}" expects ${nombre(expected)} at "${labelOf(wire.a.puerto)}" and the wire carries ${nombre(outputTypes.get(`${wire.de.nodo}.${wire.de.puerto}`))}.`;
  }
  const wired = g.cables.filter((other) => other.a.nodo === node.id && conectado(other));
  const descriptions = wired.map((other) => `${nombre(outputTypes.get(`${other.de.nodo}.${other.de.puerto}`))} at "${labelOf(other.a.puerto!)}"`);
  return noInstanceFitsDetail(callee.polymorphic, descriptions);
}

/**
 * Automatic (DT-074 §3): each polymorphic node on Automatic calls the instance that what is wired into it picks
 * (core/model/polymorphic.ts `automaticChoice`), written in its config as `selected`, as LabVIEW keeps Selected Type
 * while Automatic is on. A node's choice changes the types it gives downstream, so it is repeated until nothing
 * changes. Returns `g` itself when every node already calls its instance.
 */
export function adaptPolymorphicNodes(g: Graph, cat: Catalog): Graph {
  const automaticNodes = g.nodos.filter((node) => {
    const callee = cat.polymorphicOf?.(node);
    return callee && isAutomatic(node, callee.polymorphic);
  });
  // Most diagrams call no polymorphic OVI: resolving every type for nothing would slow each edit.
  if (!automaticNodes.length) return g;
  let adapted = g;
  for (let pass = 0; pass <= automaticNodes.length; pass++) {
    const resolved = tipos(adapted, cat);
    let changed = false;
    for (const { id } of automaticNodes) {
      const node = nodoDe(adapted, id)!;
      const callee = cat.polymorphicOf!(node)!;
      const instancePorts = callee.instances.map((instance) => (instance ? renamedByCell(connectorPorts(instance)) : null));
      const wiredTypes = new Map(adapted.cables.filter((wire) => wire.a.nodo === id && conectado(wire)).map((wire) => [wire.a.puerto!, resolved.salidas.get(`${wire.de.nodo}.${wire.de.puerto}`)]));
      const choice = automaticChoice(instancePorts, wiredTypes);
      if (choice === selectedInstance(node, callee.polymorphic)) continue;
      adapted = fijarConfig(adapted, id, { selected: choice });
      changed = true;
    }
    if (!changed) break;
  }
  return adapted;
}

export function tipos(original: Graph, cat: Catalog): ResolvedTypes {
  // A Feedback Node is resolved as its two halves (DT-109); its terminals get their types back below.
  const g = withFeedbackHalves(original);
  const r = resolverTipos(g, cat, new Map());
  // Un shift register sin valor inicial cableado toma el tipo de lo que le entra
  // por la derecha, que se resuelve después que él: segunda pasada (DT-041).
  const pistas = new Map<NodeId, DataType>();
  for (const n of g.nodos) {
    if (n.tipo !== "shift-register-left" || g.cables.some((c) => c.a.nodo === n.id)) continue;
    const c = g.cables.find((k) => k.a.nodo === n.config?.par && k.a.puerto === "value");
    const t = c && r.salidas.get(`${c.de.nodo}.${c.de.puerto}`);
    if (t !== undefined) pistas.set(n.id, t);
  }
  for (const [id, type] of widerRegisterTypes(g, r)) pistas.set(id, type);
  for (const n of g.nodos) if (n.config?.defaultType !== undefined) pistas.set(n.id, n.config.defaultType);
  for (const [id, hint] of feedbackTypeHints(g, r)) pistas.set(id, hint);
  const resolved = pistas.size ? resolverTipos(g, cat, pistas) : r;
  return g === original ? resolved : withNodeTerminals(g, resolved);
}

/**
 * The numeric type of each shift register whose initial values and next value are of several: the one that holds them
 * all, for both its sides, and the others are coerced to it, whichever comes first (measured in LabVIEW 2026 Q3 on
 * 2026-12-31 with a DBL and an I32: reports/2026-12-31-recursion.md).
 */
function widerRegisterTypes(g: Graph, resolved: ResolvedTypes): [NodeId, DataType][] {
  const typesInto = (id: NodeId): (DataType | undefined)[] => g.cables.filter((wire) => wire.a.nodo === id).map((wire) => resolved.salidas.get(`${wire.de.nodo}.${wire.de.puerto}`));
  return g.nodos.flatMap((left): [NodeId, DataType][] => {
    if (left.tipo !== SHIFT_REGISTER_LEFT) return [];
    const right = left.config?.par as NodeId;
    const types = [...typesInto(left.id), ...typesInto(right)];
    if (types.length < 2 || !types.every((type) => esNumerico(type) && !esEnum(type))) return [];
    const widest = (types as NumericType[]).reduce((wider, type) => comun(wider, type) as NumericType);
    return types.every((type) => type === widest) ? [] : [[left.id, widest], [right, widest]];
  });
}

/** Why the wires that end on one input are broken: all of them, since nothing says which one's value it would take (spec/02 §1.1, issue #4). */
const SHARED_INPUT_REASON = "This input has more than one wire: it can take a value from only one.";

/** The inputs, as `node.port`, where more than one wire ends. The editor never makes one (rule 32); a file written by hand may hold it. */
function inputsOfSeveralWires(g: Graph): Set<string> {
  const [seen, shared] = [new Set<string>(), new Set<string>()];
  for (const { a } of g.cables.filter(conectado)) {
    const input = `${a.nodo}.${a.puerto}`;
    (seen.has(input) ? shared : seen).add(input);
  }
  return shared;
}

function resolverTipos(g: Graph, cat: Catalog, pistas: Map<NodeId, DataType>): ResolvedTypes {
  const { orden: ord, ciclo } = orden(g);
  const cycleWires = wiresOfCycles(g, ciclo);
  const salidas = new Map<string, DataType | undefined>(); // `${nodo}.${puerto}` → tipo
  const entradas = new Map<string, DataType | undefined>();
  const llegaA = new Map(g.cables.filter(conectado).map((c) => [`${c.a.nodo}.${c.a.puerto}`, c]));

  /** The data type the strict refnum wired into an explicit Property Node's reference carries, if any. */
  const referencedDataType = (n: DiagramNode): DataType | undefined => {
    const c = llegaA.get(`${n.id}.reference`);
    const incoming = c && salidas.get(`${c.de.nodo}.${c.de.puerto}`);
    return esRefnum(incoming) ? incoming.of : undefined;
  };
  const resolverNodo = (n: DiagramNode): void => {
    const b = cat.bloque(n.tipo);
    const { in: ins, out: outs } = cat.puertos(n);
    const vars: TypeVariables = {};
    // A Feedback Node's store half takes its node's type before its wire's, which is coerced or broken there (DT-109).
    if ((n.tipo === FEEDBACK_STORE || n.tipo === SHIFT_REGISTER_LEFT || n.tipo === SHIFT_REGISTER_RIGHT) && pistas.has(n.id)) vars.T = pistas.get(n.id);
    // El tipo de un nodo que lo toma de su configuración: el suyo o, si no lo
    // tiene escrito, el que declara el catálogo (un control sin tocar es DBL).
    const configured = b["type-from"] === "config" ? (n.config?.type ?? b.config?.default?.type) : undefined;
    // A control reference is strict: its refnum carries the data type of the control it points at.
    const tipoConfig = n.tipo === "control-reference" && esRefnum(configured) ? strictRefnum(configured.refnum, linkedControlType(g, cat, n)) : configured;
    if (tipoConfig) {
      for (const p of [...outs, ...ins]) if ((p.type as Partial<VariablePattern> | undefined)?.var) vars[(p.type as VariablePattern).var] = tipoConfig;
    }
    // A Property Node linked to a control: its Value rows carry the control's type (DT-072).
    // What the structure of an event data node is registered for (DT-185): its terminal is resolved before it (see `orden`).
    const registered = n.tipo === EVENT_DATA_NODE ? registeredSourcesIn(g, n.dentro, entradas) : [];
    if (b["type-from"] === "link") vars[LINKED_CONTROL_TYPE] = linkedType(g, cat, n, referencedDataType, registered);
    if (n.tipo === EVENT_DATA_NODE) Object.assign(vars, { R: eventReferenceType(g, n, eventValuesDiffer(g, n, (panelObject) => panelObjectType(cat, panelObject), registered) ? undefined : vars[LINKED_CONTROL_TYPE], classOfPanelBlock, registered), M: eventModsType(g, n), ...userEventVariables(g, n, registered) });
    const arriving = (p: Port): DataType | undefined => {
      const c = llegaA.get(`${n.id}.${p.name}`);
      return c && !cycleWires.has(c.id) ? salidas.get(`${c.de.nodo}.${c.de.puerto}`) : undefined;
    };
    if (n.tipo === REGISTER_FOR_EVENTS) {
      const rows = ins.filter(({ name }) => isSourcePort(name));
      const given = registerTypes(n, rows.map(arriving), rows.map(({ name }) => names.into(n, name)), arriving(ins[0]));
      for (const port of ins) entradas.set(`${n.id}.${port.name}`, port.type as DataType);
      entradas.set(`${n.id}.${REGISTRATION_PORT}`, given.registration);
      rows.forEach(({ name }, row) => entradas.set(`${n.id}.${name}`, given.rows[row]));
      outs.forEach(({ name, type }, place) => salidas.set(`${n.id}.${name}`, place === 0 ? given.registration : (type as DataType)));
      return;
    }
    // An indexed tunnel takes a map or a set in order, as an array (measured, DT-179).
    const collection = n.tipo === "tunnel-in" && n.config?.indexado ? arriving(ins[0]) : undefined;
    if (isCollection(collection)) {
      entradas.set(`${n.id}.${ins[0].name}`, collection);
      salidas.set(`${n.id}.${outs[0].name}`, itemOfCollection(collection));
      return;
    }
    const lifted = overContainers(cat, n, ins.map(arriving)) ?? timeStampTypes(n.tipo, ins.map(arriving));
    if (lifted) {
      ins.forEach((p, input) => entradas.set(`${n.id}.${p.name}`, lifted.ins[input]));
      outs.forEach((p, output) => salidas.set(`${n.id}.${p.name}`, lifted.outs[output]));
      return;
    }
    for (const p of activeFrameFirst(g, cat, n, ins)) ligar(p.type, arriving(p), vars);
    if (pistas.has(n.id) && vars.T === undefined) vars.T = pistas.get(n.id);
    // Sin nada cableado, una variable con `defecto` toma ese tipo (Split Number es U32).
    for (const p of ins) {
      const d = p.type;
      if (d && typeof d === "object" && "num" in d && d.defecto && vars[d.num] === undefined) vars[d.num] = d.defecto;
    }
    // En los modos bit a bit (AND, OR, XOR de Compound Arithmetic) la operación
    // es entera: la coma flotante pasa al entero de sus mismos bits.
    // Con booleanos (como sale de la paleta Boolean) opera sobre booleanos.
    if (b["modos-bit-a-bit"]?.includes((n.config?.mode ?? b.config?.mode?.value) as string)) {
      const llegaBooleano = ins.some((p) => {
        const c = llegaA.get(`${n.id}.${p.name}`);
        return c && salidas.get(`${c.de.nodo}.${c.de.puerto}`) === "boolean";
      });
      const numOf = (p: Port): string | undefined => (p.type as Partial<NumPattern> | undefined)?.num;
      if (llegaBooleano) for (const p of [...ins, ...outs]) if (numOf(p) && !vars[numOf(p)!]) vars[numOf(p)!] = "boolean";
      for (const p of [...ins, ...outs]) if (numOf(p) && !vars[numOf(p)!]) vars[numOf(p)!] = DBL;
      for (const [k, v] of Object.entries(vars)) if (esNumerico(v) && !esEntero(v)) vars[k] = v === "sgl" ? "i32" : "i64";
    }
    // Compound Arithmetic in Multiply mode with an inverted input divides: integers are taken as DBL and so is the
    // result (measured in LabVIEW 2026 Q3, labview-captures/reports/2026-11-16-numeric-edges.md Q2: I32 6 × 1/4 is
    // 1.5 and 6 × 1/0 is Inf). An inverted output alone is not measured, and keeps the type of the inputs.
    if (n.tipo === "compound-arithmetic" && (n.config?.mode ?? b.config?.mode?.value) === "multiply" && (n.config?.inverted ?? []).some((inverted) => inverted !== "result")) {
      for (const [variable, bound] of Object.entries(vars)) if (esNumerico(bound) && esEntero(bound)) vars[variable] = DBL;
    }
    const construido = dimensionesDeBuildArray(n, ins, (puerto) => {
      const c = llegaA.get(`${n.id}.${puerto}`);
      return c ? salidas.get(`${c.de.nodo}.${c.de.puerto}`) : undefined;
    });
    for (const p of ins) {
      let t = sustituir(p.type, vars);
      if (construido) t = construido.entrada(p.name, t);
      // Replace and Insert: an input wired with an array is an array of E.
      else if (p.type && typeof p.type === "object" && "elemOArray" in p.type) {
        const c = llegaA.get(`${n.id}.${p.name}`);
        if (c && esArray(salidas.get(`${c.de.nodo}.${c.de.puerto}`))) t = arrayOf(t!);
      }
      entradas.set(`${n.id}.${p.name}`, t);
    }
    if (construido) {
      const e = sustituir((outs[0].type as ArrayPattern).array, vars);
      salidas.set(`${n.id}.${outs[0].name}`, e === undefined ? undefined : arrayOf(e, construido.salida));
      return;
    }
    // An explicit Property Node of a control's class takes the strict refnum it is wired and hands it on.
    if (n.tipo === PROPERTY_NODE && !isImplicit(n) && n.config?.class !== "Instr") {
      const strict = strictRefnum(n.config?.class as string, vars[LINKED_CONTROL_TYPE]);
      entradas.set(`${n.id}.reference`, strict);
      salidas.set(`${n.id}.reference-out`, strict);
    }
    // An Invoke Node hands on the reference it is wired as it is: a strict one can go on to a Call By Reference (DT-184).
    if (n.tipo === INVOKE_NODE) {
      const wire = llegaA.get(`${n.id}.reference`);
      const type = wire && salidas.get(`${wire.de.nodo}.${wire.de.puerto}`);
      if (esRefnum(type) && type.refnum === n.config?.class) {
        salidas.set(`${n.id}.reference-out`, type);
        // A control's reference carries the type of its control (DT-187); a strict OVI's connector is told apart by `conversion`.
        if (type.of !== undefined) entradas.set(`${n.id}.reference`, type);
      }
    }
    for (const p of outs) if (!salidas.has(`${n.id}.${p.name}`)) salidas.set(`${n.id}.${p.name}`, tipoDeSalida(p.type, vars, n, ins, (puerto) => entradas.get(`${n.id}.${puerto}`), (puerto) => llegaA.has(`${n.id}.${puerto}`)));
  };
  const names = new ValueNames({ graph: g, catalog: cat, wireInto: llegaA, outputTypes: salidas });
  for (const id of ord) {
    const node = nodoDe(g, id)!;
    resolverNodo(node);
    for (const output of names.renames(node) ? cat.puertos(node).out : []) salidas.set(`${id}.${output.name}`, names.named(node, salidas.get(`${id}.${output.name}`)));
  }

  const cables = new Map<WireId, ResolvedWire>();
  const sharedInputs = inputsOfSeveralWires(g);
  const nodeById = new Map(g.nodos.map((node) => [node.id, node]));
  /** The port a wire ends on, to see what it accepts (a chart or a graph). */
  const puertoDestino = (c: ConnectedWire): Port | undefined => cat.puertos(nodoDe(g, c.a.nodo)!).in.find((p) => p.name === c.a.puerto);
  for (const c of g.cables) {
    if (!conectado(c)) {
      const extremo = c.de.suelto ? salidas.get(`${c.a.nodo}.${c.a.puerto}`) ?? entradas.get(`${c.a.nodo}.${c.a.puerto}`) : salidas.get(`${c.de.nodo}.${c.de.puerto}`);
      cables.set(c.id, { tipo: extremo, coercion: false, roto: c.de.suelto ? LOOSE_WIRE_REASONS.noSource : LOOSE_WIRE_REASONS.looseEnd, suelto: true });
      continue;
    }
    const desde = salidas.get(`${c.de.nodo}.${c.de.puerto}`);
    const hacia = entradas.get(`${c.a.nodo}.${c.a.puerto}`);
    let roto = null;
    let coercion = false;
    const misplaced = borderFault(g, (id) => nodeById.get(id!), cat, c.de, c.a);
    if (misplaced) roto = misplaced;
    else if (sharedInputs.has(`${c.a.nodo}.${c.a.puerto}`)) roto = SHARED_INPUT_REASON;
    else if (cycleWires.has(c.id)) roto = "This wire closes a cycle: a node cannot depend on its own output.";
    else if (desde === undefined || hacia === undefined) roto = "The type of one of the ends cannot be determined.";
    else if (puertoDestino(c)?.acepta && !graphAccepts(puertoDestino(c)!.acepta!, desde)) roto = `This ${puertoDestino(c)!.acepta!.replace("-", " ")} does not accept ${nombre(desde)}.`;
    else {
      const conv = conversion(desde, hacia);
      if (!conv) roto = callByReferenceWireReason(nodeById.get(c.a.nodo), c.a.puerto, desde) ?? flattenedWireReason(puertoDestino(c)?.type, desde) ?? polymorphicWireReason(g, cat, c, salidas, hacia) ?? `Incompatible types: the terminal expects ${nombre(hacia)} and the wire carries ${nombre(desde)}.`;
      coercion = conv === "coercion" && !puertoDestino(c)?.["without-dot"];
    }
    cables.set(c.id, { tipo: desde, coercion, roto });
  }
  // A cycle through a structure (a loop's output wired back to its own input,
  // directly or through other nodes) is not seen node by node: it is looked for
  // with each structure as one node of the scope around it.
  for (const id of cablesEnCicloDeEstructura(g, cat)) {
    if (!cables.get(id)?.roto) cables.set(id, { ...cables.get(id)!, roto: STRUCTURE_CYCLE_REASON });
  }
  return { entradas, salidas, cables, ciclo };
}

export const STRUCTURE_CYCLE_REASON: string = "This wire closes a cycle through a structure: what comes out of it cannot go back into it. Remove the wire or rewire it.";

/**
 * The wires that close a cycle through a structure. In each scope, every node
 * stands for itself and every structure for everything inside it and on its
 * border; a wire joins the two representatives of its ends. A wire whose two
 * ends stand for the same structure, or that belongs to a cycle of
 * representatives, is part of a cycle.
 */
function cablesEnCicloDeEstructura(g: Graph, cat: Catalog): Set<WireId> {
  const porId = new Map(g.nodos.map((n) => [n.id, n]));
  const representante = (id: NodeId, ambito: NodeId | undefined): NodeId | undefined => {
    let n = porId.get(id);
    while (n && n.dentro !== ambito) n = porId.get(n.dentro!);
    return n?.id;
  };
  const porAmbito = new Map<NodeId | undefined, { id: WireId; de: NodeId; a: NodeId }[]>();
  for (const c of g.cables.filter(conectado)) {
    const ambito = ambitoDe(g, cat, c.de.nodo, c.de.puerto, "out");
    const [de, a] = [representante(c.de.nodo, ambito), representante(c.a.nodo, ambito)];
    if (de === undefined || a === undefined) continue;
    if (!porAmbito.has(ambito)) porAmbito.set(ambito, []);
    porAmbito.get(ambito)!.push({ id: c.id, de, a });
  }
  const enCiclo = new Set<WireId>();
  for (const edges of porAmbito.values()) {
    // A wire from a node that is not a structure to itself is a cycle of nodes, told apart by `orden`.
    for (const { id, de, a } of edgesInCycles(edges)) if (de !== a || porId.get(de)?.tam) enCiclo.add(id);
  }
  return enCiclo;
}

/**
 * ¿Se puede ejecutar el OVI? No, si hay un cable roto o una entrada sin cable ni
 * valor por defecto (spec/03 regla 10). Es lo que pone la flecha de Run rota.
 * El terminal de un indicador no cuenta: sin cable, conserva su valor, como en
 * LabVIEW.
 */
export function ejecutable(diagram: Graph, cat: Catalog, resolved: ResolvedTypes): boolean {
  if (disableStructureProblems(diagram).length) return false;
  const { g, resolved: resueltos } = activeDiagram(diagram, cat, resolved);
  if ([...resueltos.cables.values()].some((c) => c.roto)) return false;
  if (undefinedArrayNodes(g).length || nodesWithUndefinedInput(g, resueltos).size) return false;
  if (eventStructureProblems(g).length || partlyInitializedRegisters(g).length || caseStructureProblems(g, resueltos).length || dynamicEventProblems(g, resueltos).length || g.nodos.some(isUnlinkedReference) || invokeNodeProblems(g).length) return false;
  if (g.nodos.some((node) => isFormulaNode(node) && formulaFault(node, resueltos))) return false;
  const llegan = wiredTerminals(g);
  return g.nodos.every((n) => cat.bloque(n.tipo).panel || cat.puertos(n).in.every((p) => !requerido(g, n, p) || llegan.has(`${n.id}.${p.name}`)));
}

/**
 * What runs of a diagram, and its types: without the frames of its Disable structures that are not active, whose faults do not count (measured, DT-150).
 * The same diagram when it has no such structure. `resolved` are the types of the whole diagram.
 */
export function activeDiagram(diagram: Graph, cat: Catalog, resolved: ResolvedTypes): { g: Graph; resolved: ResolvedTypes } {
  const g = withActiveFrames(diagram, {
    symbols: cat.symbols,
    isPanelObject: (node) => !!cat.bloque(node.tipo).panel,
    typeOfOutput: (tunnel) => resolved.salidas.get(`${tunnel.id}.y`),
  });
  return g === diagram ? { g, resolved } : { g, resolved: tipos(g, cat) };
}

/** The blocks whose own type is an array that can be born empty (DT-060). */
const ARRAY_SHELL_BLOCKS = new Set(["arr-const", "arr-control", "arr-indicator"]);

/** The arrays with no element yet: each breaks the OVI until an element is dropped inside (DT-060). */
export const undefinedArrayNodes = (g: Graph): DiagramNode[] => g.nodos.filter((n) => ARRAY_SHELL_BLOCKS.has(n.tipo) && isUndefinedArray(n.config?.type));

/**
 * The nodes that receive an undefined array through a wire that is not broken, such as Array Size,
 * which takes any array: LabVIEW lists them with a bad terminal. An empty array wired to another one
 * is not listed again: it already has its own error.
 */
export function nodesWithUndefinedInput(g: Graph, resueltos: ResolvedTypes): Set<NodeId> {
  const shells = new Set(undefinedArrayNodes(g).map((n) => n.id));
  const nodes = new Set<NodeId>();
  for (const c of g.cables) {
    const wire = resueltos.cables.get(c.id);
    if (wire && !wire.roto && carriesUndefinedArray(wire.tipo) && !shells.has(c.a.nodo!)) nodes.add(c.a.nodo!);
  }
  return nodes;
}

/**
 * ¿Hace falta cablear esta entrada? Sí, si no tiene valor por defecto; salvo la
 * cuenta de un For que tiene un túnel de entrada indexado: da tantas vueltas
 * como elementos tenga (DT-041, autoindexado). A port with `required-with` is needed only when that other one is wired:
 * Get Variant Attribute's name, with a default value (measured, DT-147).
 */
export function requerido(g: Graph, n: DiagramNode, p: Port): boolean {
  const company = p["required-with"];
  if (company !== undefined) return g.cables.some((wire) => wire.a.nodo === n.id && wire.a.puerto === company);
  if (p.default !== undefined || p.optional) return false;
  // With a registration wired, a row with nothing keeps the source it had (measured, DT-185).
  if (n.tipo === REGISTER_FOR_EVENTS && isSourcePort(p.name)) return !g.cables.some((wire) => wire.a.nodo === n.id && wire.a.puerto === REGISTRATION_PORT);
  if (n.tipo === "loop-count") return !g.nodos.some((k) => k.dentro === n.dentro && k.tipo === "tunnel-in" && k.config?.indexado);
  return true;
}
