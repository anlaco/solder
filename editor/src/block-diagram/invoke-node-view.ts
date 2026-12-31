// The Invoke Node (DT-184) as a node of the Block Diagram: its size, its terminals and its look, measured at 1:1 in LabVIEW 2026 Q3
// (labview-captures/reports/2026-12-31-invoke-node-look.md Q1, Q4). Its frame is the Property Node's (reference-node-frame.ts); its rows are
// the method's and one for each parameter, with a tick of 1 x 3 px, and not an arrow, at the side of the terminal.

import { linkedControlType } from "../../../core/model/graph.ts";
import { INVOKE_NODE, METHOD_RESULT_PORT, UNSET_CLASS, isLinkedInvoke, methodOf } from "../../../core/model/invoke-node.ts";
import { aspecto } from "../../../core/model/types.ts";
import { strictHeaderText } from "./control-references.mjs";
import * as Frame from "./reference-node-frame.ts";
import type { Catalog, Port } from "../../../core/model/catalog-shapes.ts";
import type { DiagramNode, Direction, Graph } from "../../../core/model/graph-shapes.ts";
import type { DataType } from "../../../core/model/types.ts";

interface Box { x: number; y: number; ancho: number; alto: number }
type Measure = (text: string) => number;

export const isInvokeNode = (node: DiagramNode | undefined): boolean => node?.tipo === INVOKE_NODE;

/** What a node with no method says in its row. */
const NO_METHOD = "Method";
/** The class of the application is short in the header (measured: "App"). */
const APPLICATION_HEADER = "App";
/** A row is narrower than the node by this on each side, and the header's text starts after the arrow and leaves the glyphs' room (measured: "App" makes 60 px and "VI" 52). */
const ROW_SIDE_ROOM = 4;
const HEADER_TEXT = { left: 26, right: 14, middle: 9.5 };
/** The narrowest linked node, as the Property Node's. */
const LINKED_MINIMUM = 38;
/** The striped arrow of the header, x 14 to 24 (drawn anew). */
const ARROW_GLYPH = [".....#.....", ".....##....", "#.#.#####..", "#.#.######.", "#.#.#####..", ".....##....", ".....#....."];
const ARROW_PLACE = { x: 14, y: 6 };
/** The background of a parameter that may be left unwired. */
const OPTIONAL_ROW_COLOR = "#eeeeee";
const UNTYPED_COLOR = "#000000";
const TICK = { width: 1, height: 3, fromEdge: 3 };

interface Row { text: string; type?: DataType; port?: string; dir?: Direction; optional?: boolean }

/** The rows: the method's, which is an output when it gives a value, and the parameters'. A node with no method has the mark of an output (measured). */
export function rowsOf(node: DiagramNode): Row[] {
  const method = methodOf(node);
  if (!method) return [{ text: String(node.config?.method ?? NO_METHOD), dir: "out" }];
  const own: Row = { text: method.label, ...(method.gives && { type: method.gives, port: METHOD_RESULT_PORT, dir: "out" }) };
  return [own, ...method.parameters.map(({ name, label, type, default: unwired }): Row => ({ text: label, type, port: name, dir: "in", optional: unwired !== undefined }))];
}

const headerText = (node: DiagramNode): string => {
  const className = String(node.config?.class ?? UNSET_CLASS);
  return className === UNSET_CLASS ? APPLICATION_HEADER : strictHeaderText(className);
};

export function invokeNodeSize(node: DiagramNode, measure: Measure): { ancho: number; alto: number } {
  const linked = isLinkedInvoke(node);
  const rows = rowsOf(node);
  const minimum = linked ? LINKED_MINIMUM : Math.ceil(HEADER_TEXT.left + measure(headerText(node)) + HEADER_TEXT.right);
  return { ancho: Math.max(minimum, Math.ceil(Math.max(...rows.map(({ text }) => measure(text)))) + 2 * ROW_SIDE_ROOM), alto: Frame.rowTopOf(linked, rows.length) };
}

/** It hangs from the cursor by its middle while it is placed, as the Property Node. */
export function invokeNodeGrabPoint(config: DiagramNode["config"], measure: Measure) {
  const { ancho, alto } = invokeNodeSize({ tipo: INVOKE_NODE, config } as DiagramNode, measure);
  return { x: Math.round(ancho / 2), y: Math.round(alto / 2) };
}

/** The terminals as the editor wants them (see `terminales` in diagram-view.mjs). A row's is the half of the row at its side (measured by its menu, which changes there). */
export function invokeNodeTerminals(node: DiagramNode, box: Box, cat: Catalog) {
  const linked = isLinkedInvoke(node);
  const rows = rowsOf(node);
  const place = (port: Port, dir: Direction) => {
    const x = box.x + (dir === "in" ? 0 : box.ancho);
    const row = rows.findIndex((candidate) => candidate.port === port.name);
    const top = box.y + Frame.rowTopOf(linked, row);
    const y = row < 0 ? box.y + Frame.headerTerminalY(linked, port.name)! : top + Frame.WIRE_BELOW_ROW_TOP;
    const half = Frame.TERMINAL_ZONE / 2;
    const width = Math.floor(box.ancho / 2);
    const zona = row < 0 ? { x: x - half, y: y - half, ancho: Frame.TERMINAL_ZONE, alto: Frame.TERMINAL_ZONE } : { x: dir === "in" ? box.x : x - width, y: top, ancho: width, alto: Frame.ROW_INSIDE };
    return { puerto: port.name, etiqueta: port.label ?? port.name, dir, x, y, zona, centro: { x, y } };
  };
  const { in: inputs, out: outputs } = cat.puertos(node);
  return [...inputs.map((port) => place(port, "in")), ...outputs.map((port) => place(port, "out"))];
}

/** `after` with the node's middle where it was in `before`, as LabVIEW's grows. */
export function keepCentre(before: Graph, after: Graph, measure: Measure, nodeId: string): Graph {
  const [old, changed] = [before, after].map((graph) => invokeNodeSize(graph.nodos.find((node) => node.id === nodeId)!, measure).ancho) as [number, number];
  const shift = Math.round((changed - old) / 2);
  return shift ? { ...after, nodos: after.nodos.map((node) => (node.id === nodeId ? { ...node, x: node.x! - shift } : node)) } : after;
}

function tick(dir: Direction, top: number, width: number): string {
  const x = dir === "in" ? TICK.fromEdge : width - TICK.fromEdge - TICK.width;
  return `<rect class="invoke-tick" x="${x}" y="${top + (Frame.ROW_INSIDE - TICK.height) / 2}" width="${TICK.width}" height="${TICK.height}" fill="${Frame.FRAME_COLOR}"/>`;
}

function rowBody({ text, type, dir, optional }: Row, top: number, width: number): string {
  const background = optional ? `<rect x="1" y="${top}" width="${width - 2}" height="${Frame.ROW_INSIDE}" fill="${OPTIONAL_ROW_COLOR}"/>` : "";
  return background + Frame.rowLine(top, width) + Frame.rowText(top, width, type ? aspecto(type).color : UNTYPED_COLOR, text) + (dir ? tick(dir, top, width) : "");
}

function classHeader(node: DiagramNode, width: number): string {
  const middle = (HEADER_TEXT.left + width - HEADER_TEXT.right) / 2;
  const text = `<text class="nombre-propiedad" x="${middle}" y="${HEADER_TEXT.middle}" fill="${Frame.FRAME_COLOR}">${Frame.escapeText(headerText(node))}</text>`;
  return Frame.referenceHeader(width, Frame.pixels(ARROW_GLYPH, ARROW_PLACE.x, ARROW_PLACE.y, Frame.FRAME_COLOR) + text);
}

/** The body of the node: frame, header, rows. */
export function invokeNodeBody(graph: Graph, cat: Catalog, node: DiagramNode, box: { ancho: number; alto: number }): string {
  const linked = isLinkedInvoke(node);
  const header = linked ? Frame.linkedHeader(box.ancho, aspecto(linkedControlType(graph, cat, node) ?? "number").color) : classHeader(node, box.ancho);
  return Frame.nodeFrame(box, linked, header, rowsOf(node).map((row, index) => rowBody(row, Frame.rowTopOf(linked, index), box.ancho)).join(""));
}

export const invokeRowStrips = (node: DiagramNode, box: { ancho: number }): string => Frame.rowStrips(node.id as string, box.ancho, isLinkedInvoke(node), rowsOf(node).length);
