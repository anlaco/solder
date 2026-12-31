// What Context Help says of what is under the pointer (DT-162): the lines and their order are LabVIEW's (labview-captures/reports/2026-12-25-context-help.md §4 and §5), the texts Solder's own.

import * as Graphs from "../../../core/model/graph.ts";
import { isFreeLabel } from "../../../core/model/free-label.ts";
import { itemObject } from "../../../core/model/global-variable.ts";
import { linkedObject } from "../../../core/model/local-variable.ts";
import { esError } from "../../../core/model/types.ts";
import { ValueNames } from "../../../core/model/value-names.ts";
import * as Diagram from "../block-diagram/diagram-view.mjs";
import { drawFunction } from "./function-drawing.ts";
import { CATEGORY_TEXTS } from "./category-texts.ts";
import { FUNCTION_TEXTS } from "./function-texts.ts";
import { typeLines } from "./type-lines.ts";
import type { Catalog, LoadedOvi, Port, ResolvedTypes } from "../../../core/model/catalog-shapes.ts";
import type { ConnectedWire, DiagramNode, Graph, Wire } from "../../../core/model/graph-shapes.ts";
import type { DataType } from "../../../core/model/types.ts";
import type { DrawnTerminal, Need, Side } from "./function-drawing.ts";
import type { Drawing, HelpContent } from "./help-content.ts";
import type { HelpSubject } from "./pointed-subject.ts";

/** An entry of the inventory, what is read of it here. */
interface PaletteEntry {
  id: string;
  etiqueta: string;
  bloque?: string;
  config?: DiagramNode["config"];
  labview?: string;
}

/** The OVI the pointer is over, as its window has it. */
export interface HelpSource {
  graph: Graph;
  resolved: ResolvedTypes;
  /** The context the diagram is drawn with (diagram-view.mjs `contexto`). */
  drawing: { cat: Catalog; medir(text: string): number };
  inventory: { entradas: PaletteEntry[]; resolver(id: string): PaletteEntry | undefined };
  oviName: string;
  isRunning: boolean;
  /** Show Optional Terminals and Full Path. */
  isFull: boolean;
}

const NO_DESCRIPTION = "No description available.";
/** The constants whose value is typed on the diagram: they have no help of a function (measured on a DBL and a string). */
const TYPED_CONSTANTS = new Set(["const", "num-const", "str-const", "bool-const", "enum-const", "ring-const", "arr-const", "cluster-constant", "error-cluster-constant", "map-constant", "set-constant", "path-constant", "time-stamp-constant", "variant-constant", "refnum-constant", "visa-resource-constant", "daq-name-constant"]);
/** The terminals of functions that LabVIEW calls optional, grey and out of sight until they are asked for. Only Wait (ms) was measured. */
const OPTIONAL_TERMINALS: Readonly<Record<string, readonly string[]>> = { "wait-ms": ["result"] };
/** What the palette calls a node by one of its uses. */
const NODE_TITLES: Readonly<Record<string, string>> = { "property-node": "Property Node", "stacked-sequence": "Stacked Sequence Structure", "control-reference": "Control Reference" };

const nodeOf = (graph: Graph, id: string): DiagramNode | undefined => graph.nodos.find((node) => String(node.id) === id);

function titleOf(node: DiagramNode, { inventory }: HelpSource): string {
  const entry = inventory.entradas.find(({ id, bloque }) => bloque === node.tipo && id.startsWith("palette.functions."));
  return NODE_TITLES[node.tipo] ?? entry?.etiqueta ?? node.tipo.split("-").map((word) => word[0].toUpperCase() + word.slice(1)).join(" ");
}

const paragraphs = (text: string | undefined): string[] => (text ? text.split(/\n+/).filter(Boolean) : []);

// ——— Functions ———

const isOptionalOfFunction = (node: DiagramNode, { name }: Port): boolean => OPTIONAL_TERMINALS[node.tipo]?.includes(name) ?? false;

/** How much a terminal needs its wire. A subOVI says it of each; of a function, what has no default is required. */
function needOf(port: Port, node: DiagramNode, graph: Graph): Need {
  if (port.connection) return port.connection as Need;
  if (isOptionalOfFunction(node, port)) return "optional";
  if (port.dir === "in" && Graphs.requerido(graph, node, port)) return "required";
  return port.optional ? "optional" : "recommended";
}

/** The edge of the icon a terminal is on: what its own geometry says, or where it lies. */
function sideOf(terminal: { x: number; y: number; dir: string; lado?: string }, width: number, height: number): Side {
  if (terminal.lado) return terminal.lado as Side;
  if (terminal.x <= 1) return "left";
  if (terminal.x >= width - 1) return "right";
  if (terminal.y <= 1) return "top";
  if (terminal.y >= height - 1) return "bottom";
  return terminal.dir === "in" ? "left" : "right";
}

function functionDrawing(node: DiagramNode, pointedPort: string | undefined, source: HelpSource): Drawing {
  const { graph, drawing: ctx, resolved } = source;
  const box = Diagram.caja(node, ctx, undefined, graph);
  const ports = ctx.cat.puertos(node);
  const terminals: DrawnTerminal[] = Diagram.terminales(node, ctx, undefined, graph).flatMap((terminal: { puerto: string; dir: "in" | "out"; x: number; y: number; etiqueta?: string; lado?: string }) => {
    const port = ports[terminal.dir].find(({ name }) => name === terminal.puerto);
    if (!port) return [];
    const need = needOf(port, node, graph);
    // The optional terminals are shown only when asked for, but the one that is pointed at (its own case not measured).
    if ((port.connection === "optional" || isOptionalOfFunction(node, port)) && !source.isFull && port.name !== pointedPort) return [];
    const type = (terminal.dir === "in" ? resolved.entradas : resolved.salidas).get(`${node.id}.${port.name}`) ?? "number";
    const [x, y] = [terminal.x - box.x, terminal.y - box.y];
    return [{ label: terminal.etiqueta ?? "", need, isInput: terminal.dir === "in", side: sideOf({ ...terminal, x, y }, box.ancho, box.alto), x, y, isPointed: port.name === pointedPort, strokes: (route: [number, number][]) => Diagram.wireStrokes(route, type) as string }];
  });
  const picture = Diagram.nodeHtml({ ...node, label: undefined }, { g: graph, seleccion: [] }, ctx, resolved, false) as string;
  return drawFunction({ html: `<div class="ch-node" style="left:${-box.x}px;top:${-box.y}px">${picture}</div>`, width: box.ancho, height: box.alto }, terminals, ctx.medir);
}

/** The type of the terminal under the pointer. */
function terminalTypes(node: DiagramNode, portName: string | undefined, { graph, drawing, resolved }: HelpSource): Pick<HelpContent, "types" | "typesTitle"> {
  const { in: inputs, out: outputs } = drawing.cat.puertos(node);
  const port = portName === undefined ? undefined : [...inputs, ...outputs].find(({ name }) => name === portName);
  // As the drawing names it, which for some nodes changes with what is wired.
  const label = Diagram.terminales(node, drawing, undefined, graph).find(({ puerto }: { puerto: string }) => puerto === portName)?.etiqueta ?? port?.label;
  const type = port && (port.dir === "in" ? resolved.entradas : resolved.salidas).get(`${node.id}.${port.name}`);
  return type === undefined ? {} : { typesTitle: "Terminal Data Type", types: typeLines(type, label) };
}

function functionHelp(node: DiagramNode, port: string | undefined, source: HelpSource): HelpContent {
  return { title: titleOf(node, source), drawing: functionDrawing(node, port, source), description: paragraphs(FUNCTION_TEXTS[node.tipo]), ...terminalTypes(node, port, source), hasDetailedHelp: true };
}

const fileName = (path: string): string => path.split(/[\\/]/).at(-1)!;

/** A subOVI: its name, its file, its icon with its terminals and what its author says of it; with no description there is no line about it (measured). */
function subOviHelp(node: DiagramNode, port: string | undefined, source: HelpSource): HelpContent {
  const { catalog, path } = { catalog: source.drawing.cat, path: (node.config?.vi as string | undefined) ?? "" };
  const callee = catalog.calleeOf?.(node) as LoadedOvi | null | undefined;
  const key = callee?.key ?? path;
  return {
    title: fileName(path).replace(/\.\w+$/, ""),
    path: source.isFull ? key : fileName(path),
    ...(callee && { drawing: functionDrawing(node, port, source) }),
    description: paragraphs(callee?.g.vi?.meta?.description as string | undefined),
    ...terminalTypes(node, port, source),
  };
}

/** A structure, and what is on its border: its picture of the palette and its text. */
function structureHelp(structure: DiagramNode, source: HelpSource): HelpContent {
  const picture = Diagram.paletteGlyph(structure.tipo, source.drawing) as string | undefined;
  const drawing = picture ? { html: `<div class="ch-icon ch-structure">${picture}</div>`, width: STRUCTURE_PICTURE, height: STRUCTURE_PICTURE, centre: STRUCTURE_PICTURE / 2 } : undefined;
  return { title: titleOf(structure, source), ...(drawing && { drawing }), description: paragraphs(FUNCTION_TEXTS[structure.tipo]), hasDetailedHelp: true };
}
const STRUCTURE_PICTURE = 32;

// ——— Values ———

/** A control or an indicator, from its terminal, from itself or from a variable of it: its label, its description and its type; while the OVI runs, only the first two (measured). */
function objectHelp(label: string, type: DataType | undefined, isRunning: boolean): HelpContent {
  return { title: label, isLabel: true, description: [NO_DESCRIPTION], ...(!isRunning && { ...(type !== undefined && { types: typeLines(type) }), hasDetailedHelp: true }) };
}

const labelOf = (object: DiagramNode | undefined): string => object?.label?.text ?? "";

function panelObjectHelp(object: DiagramNode, { drawing, resolved, isRunning }: HelpSource): HelpContent {
  const [port] = [...drawing.cat.puertos(object).out, ...drawing.cat.puertos(object).in];
  const type = port && (resolved.salidas.get(`${object.id}.${port.name}`) ?? resolved.entradas.get(`${object.id}.${port.name}`));
  return objectHelp(labelOf(object), type ?? Graphs.panelObjectType(drawing.cat, object), isRunning);
}

/** The element `field` of an error cluster of the palette (measured over its source): its own name and type. */
function elementHelp(object: DiagramNode, field: string | undefined, { isRunning }: HelpSource): HelpContent | null {
  const type = object.config?.type;
  const element = field !== undefined && esError(type) ? type.cluster.find(({ name }) => name === field) : undefined;
  return element ? objectHelp(element.name, element.type, isRunning) : null;
}

function variableHelp(node: DiagramNode, source: HelpSource): HelpContent | null {
  const { graph, drawing: { cat }, isRunning } = source;
  if (node.tipo === "local-variable") {
    const object = linkedObject(graph, node);
    return object ? panelObjectHelp(object, source) : null;
  }
  const global = cat.findGlobal?.(node.config?.global as string | undefined) as LoadedOvi | null | undefined;
  const item = global && itemObject(global, node.config?.item as string | undefined);
  return item ? objectHelp(labelOf(item), Graphs.panelObjectType(global.cat, item), isRunning) : null;
}

/** A wire: the type of what it carries, under the name it carries it with, or that of the terminal it leaves (measured on an error cluster and a queue). */
function wireHelp(id: string, source: HelpSource): HelpContent | null {
  const { graph, resolved } = source;
  const wire = graph.cables.find((candidate) => String(candidate.id) === id);
  const info = wire && resolved.cables.get(wire.id);
  if (!wire || !info) return null;
  const types = info.tipo === undefined ? [] : typeLines(info.tipo, wireName(wire, source));
  if (info.roto) return { title: "Broken wire", types, areTypesFirst: true, description: [info.roto] };
  return { title: "Data type of wire", types };
}

function wireName(wire: Wire, { graph, resolved, drawing: { cat } }: HelpSource): string | undefined {
  if (!Graphs.conectado(wire)) return undefined;
  const wireInto = new Map([...graph.cables.filter(Graphs.conectado), wire].map((other): [string, ConnectedWire] => [`${other.a.nodo}.${other.a.puerto}`, other]));
  const [source, sink] = [wire.de, wire.a].map(({ nodo }) => nodeOf(graph, String(nodo))!);
  const carried = new ValueNames({ graph, catalog: cat, wireInto, outputTypes: resolved.salidas }).into(sink, wire.a.puerto!);
  return carried || cat.puertos(source).out.find(({ name }) => name === wire.de.puerto)?.label || undefined;
}

// ——— What is under the pointer ———

function nodeHelp(id: string, port: string | undefined, source: HelpSource): HelpContent | null {
  const { graph, drawing: ctx, resolved } = source;
  const node = nodeOf(graph, id);
  if (!node || isFreeLabel(node) || node.tipo === "context-region") return null;
  if (ctx.cat.bloque(node.tipo).panel) return panelObjectHelp(node, source);
  if (TYPED_CONSTANTS.has(node.tipo)) {
    const type = resolved.salidas.get(`${node.id}.result`);
    return { description: [NO_DESCRIPTION], ...(type !== undefined && { types: typeLines(type, "") }), hasDetailedHelp: true };
  }
  if (Diagram.esEstructura(node, ctx)) return structureHelp(node, source);
  // A tunnel, a shift register, the iteration and the conditional terminal show the help of their structure (measured).
  if (Diagram.esBorde(node) || node.tipo === "loop-iteration") {
    const structure = node.dentro === undefined ? undefined : nodeOf(graph, String(node.dentro));
    return structure ? structureHelp(structure, source) : null;
  }
  if (node.tipo === "local-variable" || node.tipo === "global-variable") return variableHelp(node, source);
  return node.tipo === "subvi" ? subOviHelp(node, port, source) : functionHelp(node, port, source);
}

/** A function of the palette, as if it had just been placed; of a category, its name and what it is for. */
function paletteHelp(id: string, source: HelpSource): HelpContent | null {
  const { inventory, drawing: ctx } = source;
  const entry = inventory.resolver(id);
  if (!entry) return null;
  // The controls of the Controls palette change nothing (measured); a function that is not built says what it will do.
  if (entry.bloque && ctx.cat.tiene(entry.bloque) && ctx.cat.bloque(entry.bloque).panel) return null;
  const categoryText = CATEGORY_TEXTS[id];
  if (categoryText) return { title: entry.etiqueta, description: [categoryText], hasDetailedHelp: true };
  if (!entry.bloque || !ctx.cat.tiene(entry.bloque) || entry.bloque === "subvi") return entry.labview ? { title: entry.etiqueta, description: [entry.labview] } : null;
  if (ctx.cat.bloque(entry.bloque).estructura) return structureHelp({ id: "help", tipo: entry.bloque } as DiagramNode, source);
  const placed = Graphs.crearNodo(Graphs.nuevo(), ctx.cat, entry.bloque, 0, 0);
  const graph = entry.config ? Graphs.fijarConfig(placed.g, placed.id, entry.config) : placed.g;
  const [node] = graph.nodos;
  const help = functionHelp(node, undefined, { ...source, graph, resolved: Graphs.tipos(graph, ctx.cat) });
  return { ...help, title: entry.etiqueta };
}

/** The OVI of the window, from its icon: as a caller sees it, so it is drawn as a call to itself. */
function ownHelp(source: HelpSource): HelpContent {
  const { graph, oviName, drawing } = source;
  const itself: LoadedOvi = { key: oviName, g: graph, cat: drawing.cat };
  const cat = Graphs.conSubOVIs(drawing.cat, () => itself);
  const placed = Graphs.crearNodo(Graphs.nuevo(), cat, "subvi", 0, 0);
  const caller = Graphs.fijarConfig(placed.g, placed.id, { vi: oviName });
  return subOviHelp(caller.nodos[0], undefined, { ...source, graph: caller, resolved: Graphs.tipos(caller, cat), drawing: { ...drawing, cat } });
}

/** The help of `subject`, or null when it has none: the window then goes on with what it shows. */
export function helpOf(subject: HelpSubject, source: HelpSource): HelpContent | null {
  switch (subject.kind) {
    case "node": return nodeHelp(subject.id, subject.port, source);
    case "wire": return wireHelp(subject.id, source);
    case "panel-object": {
      const object = nodeOf(source.graph, subject.id);
      return object && !isFreeLabel(object) ? elementHelp(object, subject.field, source) ?? panelObjectHelp(object, source) : null;
    }
    case "palette-item": return paletteHelp(subject.id, source);
    case "this-ovi": return ownHelp(source);
  }
}
