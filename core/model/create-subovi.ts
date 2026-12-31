// Create SubOVI (DT-164 §3): from a diagram and what is selected in it, the diagram of a new OVI and the caller with a call to it in its place, as LabVIEW 2026 Q3 does it
// (labview-captures/reports/2026-12-25-create-subvi-1-basic.md, -2-hard-cases.md). Pure: who asks keeps the new OVI and says by what path it is called.

import { boundaryOf, boundaryOfWires, hasCycle, isReferenceOfThisOvi, terminalKey, warningsOf } from "./create-subovi-boundary.ts";
import { MOST_TERMINALS, connectorFor, panelPlaces } from "./create-subovi-connector.ts";
import { blockForTerminal } from "./create-on-terminal.ts";
import { withoutEventsOf } from "./event-structure.ts";
import { withPage } from "./tab-control.ts";
import { conectado, crearEnPanel, crearNodo, shiftedBends, tipos } from "./graph.ts";
import { linkedObject, writesItsObject } from "./local-variable.ts";
import { isLinkedInvoke, runsByReference } from "./invoke-node.ts";
import { PROPERTY_NODE, classOfPanelBlock, isImplicit } from "./property-node.ts";
import { typeDefinitionOfSource } from "./type-definition-wires.ts";
import { PATH, TIME_STAMP, VARIANT, VISA_RESOURCE, esArray, esCluster, esEnum, esError, esNumerico, esRefnum, isQueueRefnum, strictRefnum } from "./types.ts";
import { ValueNames } from "./value-names.ts";
import type { Catalog, ResolvedTypes } from "./catalog-shapes.ts";
import type { Boundary, Input, Output, Refusal, Scope, Warnings } from "./create-subovi-boundary.ts";
import type { ConnectedWire, DiagramNode, Graph, NodeId, TerminalEnd, TypedefLink, Wire, WireId } from "./graph-shapes.ts";
import type { DataType } from "./types.ts";

/** A rectangle of the diagram. */
interface Box {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

/** What the new OVI is and what the caller becomes, once it is known by what path it is called. */
export interface CreatedSubOvi {
  subOvi: Graph;
  warnings: Warnings;
  /** The caller with the call in place of the selection; null when the call would wait for itself, and the OVI can only be made apart. */
  callerWith: ((path: string) => { g: Graph; call: NodeId }) | null;
}

export type SubOviResult = CreatedSubOvi | { refused: string } | { nothing: true };

const SEVERAL_SCOPES = "Part of what is selected is inside a structure and part is outside it. A SubOVI takes the place of code that is all in one place: select one or the other.";
const tooMany = (count: number): string => `This selection would need ${count} terminals, and a connector has ${MOST_TERMINALS} at most. Select less, or join some of the values in a cluster first.`;

/** An input or an output on its way to being an object of the new panel. */
interface Terminal {
  isInput: boolean;
  type: DataType | undefined;
  /** The name the value carries, or "" when it has none. */
  name: string;
  /** Its height in the caller, which orders the connector. */
  height: number;
  /** Where its object's terminal goes, in the caller's coordinates. */
  place: { x: number; y: number };
  /** What it is wired to in the new diagram: the sinks of an input, the source of an output. */
  inside: TerminalEnd[];
  crossing?: Input | Output;
  /** The object that was already inside a structure: it goes with it, and gets the connector's cell as it is. */
  object?: DiagramNode;
  /** The reference that has to be made in the caller for a node linked to one of its controls. */
  referenceTo?: DiagramNode;
  /** The node whose structure and frame its object goes in, when that is not the diagram itself. */
  scope?: DiagramNode;
}

const DEFAULT_BOX = { ancho: 32, alto: 32 };
const boxAt = (node: DiagramNode): Box => ({ x: node.x ?? 0, y: node.y ?? 0, ancho: node.tam?.ancho ?? DEFAULT_BOX.ancho, alto: node.tam?.alto ?? DEFAULT_BOX.alto });

/** The SubOVI that `selected` would make. `boxOf`: the box of a node as it is drawn, for the places. */
export function createSubOvi(g: Graph, cat: Catalog, selected: Iterable<NodeId>, boxOf: (node: DiagramNode) => Box = boxAt): SubOviResult {
  const boundary = boundaryOf(g, cat, selected);
  return madeFrom(g, cat, boundary, boxOf);
}

/** The SubOVI of a boundary already known, as a Context Region's is (convert-region.ts). */
export const subOviOfBoundary = (g: Graph, cat: Catalog, boundary: Boundary, boxOf: (node: DiagramNode) => Box = boxAt): SubOviResult => madeFrom(g, cat, boundary, boxOf);

/** The SubOVI that the wires `selected` pass through, with nothing but them: `middle` is the point of the wire that was clicked. */
export const createSubOviFromWires = (g: Graph, cat: Catalog, selected: Iterable<WireId>, middle: { x: number; y: number }, boxOf: (node: DiagramNode) => Box = boxAt): SubOviResult =>
  madeFrom(g, cat, boundaryOfWires(g, cat, selected, middle), boxOf);

function madeFrom(g: Graph, cat: Catalog, boundary: Boundary | { refused: Refusal }, boxOf: (node: DiagramNode) => Box): SubOviResult {
  if ("refused" in boundary) return boundary.refused === "nothing" ? { nothing: true } : { refused: SEVERAL_SCOPES };
  return new SubOviMaker(g, cat, boundary, boxOf).make();
}

class SubOviMaker {
  readonly g: Graph;
  readonly cat: Catalog;
  readonly boundary: Boundary;
  readonly boxOf: (node: DiagramNode) => Box;
  readonly byId: Map<NodeId, DiagramNode>;
  readonly resolved: ResolvedTypes;
  readonly names: ValueNames;

  constructor(g: Graph, cat: Catalog, boundary: Boundary, boxOf: (node: DiagramNode) => Box) {
    this.g = g;
    this.cat = cat;
    this.boundary = boundary;
    this.boxOf = boxOf;
    this.byId = new Map(g.nodos.map((node) => [node.id, node]));
    this.resolved = tipos(g, cat);
    this.names = new ValueNames({ graph: g, catalog: cat, wireInto: new Map(g.cables.filter(conectado).map((wire): [string, ConnectedWire] => [terminalKey(wire.a), wire])), outputTypes: this.resolved.salidas });
  }

  make(): SubOviResult {
    const { inner, linked, problem } = this.innerDiagram();
    if (problem) return { refused: problem };
    const terminals = [...this.crossingTerminals(), ...this.objectsInside(), ...linked];
    const [inputs, outputs] = [true, false].map((isInput) => terminals.filter((terminal) => terminal.isInput === isInput).sort((one, other) => one.height - other.height || one.place.x - other.place.x));
    const errorAt = (list: Terminal[]): number | undefined => (list.some(({ type }) => esError(type)) ? list.findIndex(({ type }) => esError(type)) : undefined);
    const connector = connectorFor({ inputs: inputs.length, outputs: outputs.length, errorInput: errorAt(inputs), errorOutput: errorAt(outputs) });
    if (!connector) return { refused: tooMany(terminals.length) };
    const built = this.withPanel(inner, [...inputs, ...outputs], [...connector.inputs, ...connector.outputs], connector.pattern);
    if (typeof built === "string") return { refused: built };
    const ports = new Map([...inputs, ...outputs].map((terminal, index) => [terminal, built.names[index]]));
    return { subOvi: built.g, warnings: warningsOf(this.g, this.cat, this.boundary), callerWith: hasCycle(this.g, this.boundary) ? null : (path) => this.caller(path, ports) };
  }

  // ——— What crosses ———

  private node(end: TerminalEnd): DiagramNode {
    return this.byId.get(end.nodo)!;
  }

  private centreOf(node: DiagramNode): { x: number; y: number } {
    const { x, y, ancho, alto } = this.boxOf(node);
    return { x: x + ancho / 2, y: y + alto / 2 };
  }

  private crossingTerminals(): Terminal[] {
    const { inputs, outputs, staying } = this.boundary;
    const typeOf = (source: TerminalEnd): DataType | undefined => this.resolved.salidas.get(terminalKey(source));
    const fromInputs = inputs.map((input): Terminal => {
      const source = this.node(input.source);
      const { x, y } = this.boxOf(source);
      return { isInput: true, type: typeOf(input.source), name: this.nameOf(input.source), height: this.centreOf(source).y, place: { x, y }, inside: input.sinks, crossing: input };
    });
    const fromOutputs = outputs.map((output): Terminal => {
      const sink = this.node(output.sinks[0]);
      const { x, y } = this.boxOf(sink);
      return { isInput: false, type: typeOf(output.source), name: output.isUnnamed ? "" : output.indicator?.label?.text ?? this.nameOf(output.source), height: Math.min(...output.sinks.map((end) => this.centreOf(this.node(end)).y)), place: { x, y }, inside: [output.source], crossing: output };
    });
    // A control or a reference selected with nothing wired to it comes in all the same (measured).
    const isWired = new Set(inputs.map(({ source }) => source.nodo));
    const alone = staying.filter((node) => !isWired.has(node.id) && this.cat.puertos(node).out.length > 0).map((node): Terminal => {
      const source = { nodo: node.id, puerto: this.cat.puertos(node).out[0].name };
      const { x, y } = this.boxOf(node);
      return { isInput: true, type: typeOf(source), name: this.nameOf(source), height: this.centreOf(node).y, place: { x, y }, inside: [], crossing: { source, sinks: [] } };
    });
    return [...fromInputs, ...alone, ...fromOutputs];
  }

  /** The name of the value that leaves `source`; of a function's error, that of its terminal. */
  private nameOf(source: TerminalEnd): string {
    const node = this.node(source);
    const carried = this.names.leaving(node, source.puerto);
    if (carried || !esError(this.resolved.salidas.get(terminalKey(source)))) return carried;
    return this.cat.puertos(node).out.find(({ name }) => name === source.puerto)?.label ?? "";
  }

  /** The terminals of the panel inside a structure that is taken out: the new OVI has an object of its own there, and the caller's stays outside, wired to the call (measured). */
  private objectsInside(): Terminal[] {
    return this.g.nodos.filter((node) => this.boundary.taken.has(node.id) && this.cat.bloque(node.tipo).panel).map((object) => {
      const isInput = this.cat.puertos(object).out.length > 0;
      const { x, y } = this.boxOf(object);
      return { isInput, type: undefined, name: object.label?.text ?? "", height: this.centreOf(object).y, place: { x, y }, inside: [], object };
    });
  }

  // ——— The new diagram ———

  /** What is taken out, in the diagram of its own, with what is linked to the caller's panel changed into references that come in. */
  private innerDiagram(): { inner: Graph; linked: Terminal[]; problem?: string } {
    const { taken, roots } = this.boundary;
    const rootIds = new Set(roots.map((node) => node.id));
    const nodos = this.g.nodos.filter((node) => taken.has(node.id)).map((node) => {
      const { dentro, marco, region, currentValue: _value, ...rest } = structuredClone(node);
      return { ...rest, ...(!rootIds.has(node.id) && { dentro, ...(marco !== undefined && { marco }) }), ...(region !== undefined && taken.has(region) && { region }) } as DiagramNode;
    });
    const isInside = (end: Wire["de"]): boolean => end.nodo === undefined || taken.has(end.nodo);
    const cables = this.g.cables.filter((wire) => isInside(wire.de) && isInside(wire.a) && (wire.de.nodo ?? wire.a.nodo) !== undefined).map((wire) => structuredClone(wire));
    const execution = this.g.vi?.execution;
    const events = new Set(this.g.nodos.filter((node) => this.cat.bloque(node.tipo).panel && node.name !== undefined).map((node) => node.name!));
    // The new OVI is told of the events of no control of the caller's (measured): the case stays, with no event.
    const inner = withoutEventsOf({ nodos, cables, siguiente: this.g.siguiente, ...(execution && { vi: { execution: structuredClone(execution) } }) }, events);
    return this.withReferences(inner);
  }

  /**
   * A local variable or a node linked to a control of the caller cannot reach it from another OVI: it becomes a node on a reference, which comes in from the caller (measured). A reference of the caller's inside a structure
   * comes in too.
   */
  private withReferences(inner: Graph): { inner: Graph; linked: Terminal[]; problem?: string } {
    const linked: Terminal[] = [];
    let g = inner;
    for (const node of inner.nodos) {
      const isLocal = node.tipo === "local-variable";
      const isInvoke = isLinkedInvoke(node);
      if (!isLocal && !isInvoke && !isImplicit(node) && !isReferenceOfThisOvi(node)) continue;
      const object = isLocal || isInvoke || isImplicit(node) ? linkedObject(this.g, node) : undefined;
      if (object && this.boundary.taken.has(object.id)) continue;
      const original = this.byId.get(node.id)!;
      const { x, y } = this.boxOf(original);
      const base = { isInput: true, name: "", height: this.centreOf(original).y, place: { x: x - REFERENCE_ROOM, y } };
      if (isReferenceOfThisOvi(node)) {
        const wires = g.cables.filter((wire) => wire.de.nodo === node.id);
        g = { ...g, nodos: g.nodos.filter((other) => other.id !== node.id), cables: g.cables.filter((wire) => wire.de.nodo !== node.id) };
        linked.push({ ...base, place: { x, y }, type: this.resolved.salidas.get(`${node.id}.reference`), inside: wires.map((wire) => wire.a as TerminalEnd), crossing: { source: { nodo: node.id, puerto: "reference" }, sinks: [] }, scope: node });
        continue;
      }
      if (!object) continue;
      if (isInvoke && !runsByReference(String(node.config?.method))) return { inner: g, linked, problem: `An Invoke Node calls a method of "${object.label?.text ?? object.name}", which cannot be called by a reference to it yet. Leave that node out of the selection.` };
      const className = classOfPanelBlock(object.tipo);
      if (!className) return { inner: g, linked, problem: `"${object.label?.text ?? object.name}" is used through a local variable or a node linked to it, and Solder cannot take a reference to a control of its kind yet. Leave that node out of the selection, or wire the control.` };
      const type = strictRefnum(className, this.typeOfObject(object));
      if (isLocal) g = localAsPropertyNode(g, node, className);
      else g = { ...g, nodos: g.nodos.map((other) => (other.id === node.id ? { ...other, config: { ...other.config, link: null } } : other)) };
      linked.push({ ...base, type, inside: [{ nodo: node.id, puerto: "reference" }], referenceTo: object, scope: node });
    }
    return { inner: g, linked };
  }

  private typeOfObject(object: DiagramNode): DataType | undefined {
    const { in: inputs, out: outputs } = this.cat.puertos(object);
    return outputs.length ? this.resolved.salidas.get(`${object.id}.${outputs[0].name}`) : this.resolved.entradas.get(`${object.id}.${inputs[0]?.name}`);
  }

  /** The new diagram with an object for each terminal, on the panel and in the connector; or why one cannot be made. */
  private withPanel(inner: Graph, terminals: Terminal[], cells: number[], pattern: number): { g: Graph; names: string[] } | string {
    const labels = labelsOf(terminals);
    this.spread(terminals);
    const [dx, dy] = this.shift(terminals, labels);
    let g: Graph = { ...inner, nodos: inner.nodos.map((node) => (node.x === undefined ? node : { ...node, x: node.x + dx, y: node.y! + dy })), cables: inner.cables.map((wire) => shifted(wire, dx, dy)) };
    const places = panelPlaces(cells, pattern, terminals.map(({ type, object }) => roomOf(object?.config?.type ?? type)));
    const names: string[] = [];
    for (const [index, terminal] of terminals.entries()) {
      const { object, type, place, isInput, scope } = terminal;
      if (object) {
        g = { ...g, nodos: g.nodos.map((node) => (node.id === object.id ? withPage({ ...node, panel: { ...node.panel, ...places[index] } }, undefined) : node)) };
        names.push(object.name!);
        continue;
      }
      const block = blockForTerminal(type, isInput ? "control" : "indicator");
      if (!block) return `One of the values that ${isInput ? "come in" : "go out"} has a type Solder has no ${isInput ? "control" : "indicator"} for yet, or a wire of it is broken.`;
      const typedef = this.typeDefinitionOf(terminal);
      const created = crearEnPanel(g, this.cat, block.tipo, places[index].x, places[index].y, labels[index], { ...block.config, ...(typedef && { typedef }) });
      const isRoot = !scope || this.boundary.roots.some(({ id }) => id === scope.id);
      g = { ...created.g, nodos: created.g.nodos.map((node) => (node.id === created.id ? { ...node, label: { text: labels[index] }, x: place.x + dx, y: place.y + dy, ...(!isRoot && { dentro: scope.dentro, ...(scope.marco !== undefined && { marco: scope.marco }) }) } : node)) };
      names.push(g.nodos.find((node) => node.id === created.id)!.name!);
      g = this.wiredInside(g, created.id, terminal, terminals, names);
    }
    const entries = terminals.map(({ isInput }, index) => ({ isInput, entry: { name: names[index], cell: cells[index] } })).sort((one, other) => one.entry.cell - other.entry.cell);
    const [inputs, outputs] = [true, false].map((isInput) => entries.filter((entry) => entry.isInput === isInput).map(({ entry }) => entry));
    return { g: { ...g, vi: { ...g.vi, connector: { pattern, inputs, outputs } } }, names };
  }

  /** The wires of a new object: an input's to its sinks; an output's from its source, or from the input it only passes through. */
  private wiredInside(g: Graph, id: NodeId, terminal: Terminal, terminals: Terminal[], names: string[]): Graph {
    const node = g.nodos.find((candidate) => candidate.id === id)!;
    const { in: [input], out: [output] } = this.cat.puertos(node);
    if (terminal.isInput) return withWires(g, terminal.inside.map((a): [TerminalEnd, TerminalEnd] => [{ nodo: id, puerto: output.name }, a]));
    const [source] = terminal.inside;
    if (this.boundary.taken.has(source.nodo)) return withWires(g, [[source, { nodo: id, puerto: input.name }]]);
    const passed = terminals.findIndex((other) => other.isInput && other.crossing && terminalKey(other.crossing.source) === terminalKey(source));
    const control = g.nodos.find((candidate) => candidate.name === names[passed])!;
    return withWires(g, [[{ nodo: control.id, puerto: this.cat.puertos(control).out[0].name }, { nodo: id, puerto: input.name }]]);
  }

  private typeDefinitionOf({ crossing, type }: Terminal): TypedefLink | null {
    return crossing && type !== undefined && !esRefnum(type) ? typeDefinitionOfSource(this.g, crossing.source.nodo) : null;
  }

  /** Moves down each new terminal that would cover another, as the two ends of a node that is left outside do: not measured in LabVIEW. */
  private spread(terminals: Terminal[]): void {
    const placed: { x: number; y: number }[] = [];
    for (const { place, object } of terminals) {
      if (object) continue;
      while (placed.some(({ x, y }) => Math.abs(x - place.x) < TERMINAL_ROOM && Math.abs(y - place.y) < TERMINAL_ROOM)) place.y += TERMINAL_ROOM;
      placed.push(place);
    }
  }

  /** How far everything moves for its leftmost and topmost to be near the corner (measured: 20, 10), and further for a long label, which is at the left of its control, to be seen whole. */
  private shift(terminals: Terminal[], labels: string[]): [number, number] {
    const boxes = [...this.boundary.roots.map((node) => this.boxOf(node)), ...terminals.filter(({ object }) => !object).map(({ place }) => place)];
    if (!boxes.length) return [0, 0];
    const labelEdges = terminals.flatMap(({ object, isInput, place }, index) => (object || !isInput ? [] : [place.x - labels[index].length * LETTER_WIDTH]));
    return [Math.max(DIAGRAM_CORNER.x - Math.min(...boxes.map(({ x }) => x)), LABEL_MARGIN - Math.min(Infinity, ...labelEdges)), DIAGRAM_CORNER.y - Math.min(...boxes.map(({ y }) => y))];
  }

  // ——— The caller ———

  private caller(path: string, ports: ReadonlyMap<Terminal, string>): { g: Graph; call: NodeId } {
    const { taken, scope } = this.boundary;
    const terminals = [...ports.keys()];
    const comesBack = new Set(terminals.flatMap(({ object }) => (object ? [object.id] : [])));
    const references = new Set(terminals.flatMap(({ crossing }) => (crossing && taken.has(crossing.source.nodo) && isReferenceOfThisOvi(this.node(crossing.source)) ? [crossing.source.nodo] : [])));
    const outside = ({ dentro: _dentro, marco: _marco, region: _region, ...node }: DiagramNode): DiagramNode => ({ ...node, ...placeIn(scope) });
    const nodos = this.g.nodos.filter((node) => !taken.has(node.id) || comesBack.has(node.id) || references.has(node.id)).map((node) => (taken.has(node.id) ? outside(node) : node));
    const replaced = new Set(terminals.flatMap(({ crossing }) => (crossing ? crossing.sinks.map(terminalKey) : [])));
    const cables = this.g.cables.filter((wire) => !taken.has(wire.de.nodo!) && !taken.has(wire.a.nodo!) && !(conectado(wire) && replaced.has(terminalKey(wire.a))));
    const created = crearNodo({ ...this.g, nodos, cables }, this.cat, "subvi", ...this.placeOfCall());
    const call = created.id;
    let g: Graph = { ...created.g, nodos: created.g.nodos.map((node) => (node.id === call ? { ...node, ...placeIn(scope), config: { ...node.config, vi: path } } : node)) };
    for (const [terminal, port] of ports) g = this.wiredToCall(g, terminal, { nodo: call, puerto: port }, scope);
    return { g, call };
  }

  private wiredToCall(g: Graph, { object, referenceTo, crossing, isInput, place, type }: Terminal, port: TerminalEnd, scope: Scope): Graph {
    if (object) {
      const own = { nodo: object.id, puerto: this.cat.puertos(object)[isInput ? "out" : "in"][0].name };
      return withWires(g, [isInput ? [own, port] : [port, own]]);
    }
    if (referenceTo) {
      const made = crearNodo(g, this.cat, "control-reference", place.x + REFERENCE_ROOM, place.y);
      const withLink = { ...made.g, nodos: made.g.nodos.map((node) => (node.id === made.id ? { ...node, ...placeIn(scope), config: { ...node.config, type: type!, link: referenceTo.name! } } : node)) };
      return withWires(withLink, [[{ nodo: made.id, puerto: "reference" }, port]]);
    }
    if (isInput) return withWires(g, [[crossing!.source, port]]);
    return withWires(g, crossing!.sinks.map((sink): [TerminalEnd, TerminalEnd] => [port, sink]));
  }

  /** The call's icon is centred on the mean of the centres of what it takes the place of (measured). */
  private placeOfCall(): [number, number] {
    const { roots, staying, middle } = this.boundary;
    const centres = middle ? [middle] : (roots.length ? roots : staying).map((node) => this.centreOf(node));
    const mean = (values: number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
    return [Math.round(mean(centres.map(({ x }) => x)) - DEFAULT_BOX.ancho / 2), Math.round(mean(centres.map(({ y }) => y)) - DEFAULT_BOX.alto / 2)];
  }
}

const DIAGRAM_CORNER = { x: 20, y: 10 };
/** The room of a terminal of the panel on the diagram, with some air. */
const TERMINAL_ROOM = 44;
/** About the width of a letter, for the room a label takes. */
const LETTER_WIDTH = 7;
const LABEL_MARGIN = 8;
/** What a new reference's terminal is to the left of the node it goes to. */
const REFERENCE_ROOM = 60;

const placeIn = ({ dentro, marco, region }: Scope): Partial<DiagramNode> => ({ ...(dentro !== undefined && { dentro }), ...(marco !== undefined && { marco }), ...(region !== undefined && { region }) });

function withWires(g: Graph, pairs: [TerminalEnd, TerminalEnd][]): Graph {
  const cables = pairs.map(([de, a], index): Wire => ({ id: `c${g.siguiente + index}`, de: { nodo: de.nodo, puerto: de.puerto }, a: { nodo: a.nodo, puerto: a.puerto } }));
  return { ...g, cables: [...g.cables, ...cables], siguiente: g.siguiente + pairs.length };
}

function shifted(wire: Wire, dx: number, dy: number): Wire {
  const end = (one: Wire["de"]): Wire["de"] => (one.suelto ? { suelto: [one.suelto[0] + dx, one.suelto[1] + dy] } : one);
  return { ...wire, de: end(wire.de), a: end(wire.a), ...(wire.codos && { codos: shiftedBends(wire.codos, dx, dy) }) };
}

/** A local variable as the Property Node that reads or writes the Value of its reference. */
function localAsPropertyNode(g: Graph, local: DiagramNode, className: string): Graph {
  const names = new Set(g.nodos.map((node) => node.name));
  let number = 1;
  while (names.has(`${PROPERTY_NODE}_${number}`)) number++;
  const isWrite = writesItsObject(local);
  const { label: _label, ...rest } = local;
  const node: DiagramNode = { ...rest, tipo: PROPERTY_NODE, name: `${PROPERTY_NODE}_${number}`, config: { class: className, link: null, rows: [{ property: "Value", ...(isWrite && { write: true }) }], "ignore-errors": false } };
  const renamed = (end: Wire["de"]): Wire["de"] => (end.nodo === local.id ? { nodo: local.id, puerto: "row-0" } : end);
  return { ...g, nodos: g.nodos.map((other) => (other.id === local.id ? node : other)), cables: g.cables.map((wire) => ({ ...wire, de: renamed(wire.de), a: renamed(wire.a) })) };
}

// ——— Names ———

/** What a value with no name is called, by its type (measured on numbers, arrays, enums, strings and refnums). */
function genericName(type: DataType | undefined, isInput: boolean): string {
  const direction = isInput ? "in" : "out";
  if (isQueueRefnum(type)) return `Queue ${direction}`;
  if (esRefnum(type)) return `${type.refnum === "Numeric" ? "Digital" : type.refnum} ${direction}`;
  if (esEnum(type)) return "Enum";
  if (esNumerico(type)) return "Numeric";
  if (esArray(type)) return "Array";
  if (esCluster(type)) return "Cluster";
  const names: Record<string, string> = { boolean: "Boolean", string: "String", [PATH]: "Path", [VARIANT]: "Variant", [TIME_STAMP]: "Time Stamp", [VISA_RESOURCE]: "VISA resource name" };
  return (typeof type === "string" && names[type]) || "Value";
}

/** The labels of the objects. A value that comes in and goes out is "x in" and "x out"; other repeated names are numbered, the inputs' from the bottom (measured: the upper of two "dup" is "dup 2"). */
function labelsOf(terminals: Terminal[]): string[] {
  const bases = terminals.map(({ name, type, isInput }) => name || genericName(type, isInput));
  const passes = (terminal: Terminal): boolean => !!terminal.crossing && terminals.some((other) => other.isInput !== terminal.isInput && other.crossing && terminalKey(other.crossing.source) === terminalKey(terminal.crossing!.source));
  const labels = bases.map((base, index) => {
    const twins = terminals.filter((_, other) => other !== index && bases[other] === base);
    const isPair = twins.length === 1 && twins[0].isInput !== terminals[index].isInput && (!!terminals[index].name || passes(terminals[index]));
    return isPair ? `${base} ${terminals[index].isInput ? "in" : "out"}` : base;
  });
  const used = new Set<string>();
  const order = [...terminals.keys()].sort((one, other) => Number(terminals[other].isInput) - Number(terminals[one].isInput) || (terminals[one].isInput ? other - one : one - other));
  for (const index of order) {
    const base = labels[index];
    for (let number = 2; used.has(labels[index]); number++) labels[index] = `${base} ${number}`;
    used.add(labels[index]);
  }
  return labels;
}

/** The room an object needs on the panel, beyond the usual step, by its type (not measured). */
function roomOf(type: DataType | undefined): { width: number; height: number } {
  if (esCluster(type)) return { width: 210, height: 190 };
  if (esArray(type)) return { width: 150, height: 110 };
  return { width: 0, height: 0 };
}
