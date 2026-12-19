// The connector pane of an OVI: which cell of the pattern each control or
// indicator occupies, and how its terminal must be wired (DT-045, spec/02 §4.5).
//
// Pure functions over the graph. The connector lives in `g.vi.connector`, the
// same object the `.ovi` stores: its LabVIEW pattern number and its terminals,
// each the name of a panel element or `{ name, cell, connection }`. A cell is
// LabVIEW's connector index in that pattern (DT-075, core/model/connector-patterns.ts).

import { DEFAULT_PATTERN, patternNumbered } from "./connector-patterns.ts";
import type { Catalog } from "./catalog-shapes.ts";
import type { Rect } from "./connector-patterns.ts";
import type { Connection, ConnectorDescription, ConnectorEntry, DiagramNode, Direction, Graph, NodeId } from "./graph-shapes.ts";

export { DEFAULT_PATTERN };
/** The pane is a square of this side. */
export const PANE_SIZE = 32;

/** A connector terminal with its cell and connection filled in. */
export interface ConnectorTerminal {
  name: string;
  dir: Direction;
  cell: number;
  connection: Connection;
}

export const CONNECTIONS: readonly Connection[] = ["required", "recommended", "optional"];
/** A terminal that has just been assigned is Recommended (connector-menu.png, "This Connection Is"). */
export const DEFAULT_CONNECTION: Connection = "recommended";

/** The pattern a connector uses: the one it names, else LabVIEW's default. */
export const connectorPattern = (connector: ConnectorDescription | undefined): number => connector?.pattern ?? DEFAULT_PATTERN;

/** The pattern of an OVI's connector pane. */
export const patternOf = (g: Graph): number => connectorPattern(g.vi?.connector);

/** How many terminals a pattern has. */
export const cellCount = (pattern = DEFAULT_PATTERN): number => patternNumbered(pattern)!.terminals.length;

/** Where a cell (a connector index) is inside the pane, in pane pixels. */
export function cellRect(cell: number, pattern = DEFAULT_PATTERN): Rect {
  const rect = patternNumbered(pattern)?.terminals[cell];
  if (!rect) throw new Error(`The pattern ${pattern} has no cell ${cell}`);
  return rect;
}

/** The cell under a point of the pane, or `null` outside it. */
export function cellAt(point: { x: number; y: number }, pattern = DEFAULT_PATTERN): number | null {
  const index = patternNumbered(pattern)!.terminals.findIndex(({ x, y, width, height }) => point.x >= x && point.x < x + width && point.y >= y && point.y < y + height);
  return index < 0 ? null : index;
}

/**
 * Where the terminal of a cell sits on the edge of a subOVI node, which is the
 * 32 × 32 icon: a cell on the left or right edge on that edge, at its middle;
 * a middle cell on the top or bottom edge, at the centre of its column. The
 * edge for the middle cells, and the left edge for a cell as wide as the pane,
 * are unverified (not measured in LabVIEW).
 */
export function cellAnchor(cell: number, pattern = DEFAULT_PATTERN): { side: "left" | "right" | "top" | "bottom"; x: number; y: number } {
  const { x, y, width, height } = cellRect(cell, pattern);
  const touchesLeft = x === 0;
  const touchesRight = x + width === PANE_SIZE;
  if (touchesLeft) return { side: "left", x: 0, y: y + height / 2 };
  if (touchesRight) return { side: "right", x: PANE_SIZE, y: y + height / 2 };
  return { side: y === 0 ? "top" : "bottom", x: x + width / 2, y: y === 0 ? 0 : PANE_SIZE };
}

/**
 * The cells a terminal with no cell takes, in order (a `.ovi` written by hand): inputs from the left column down,
 * outputs from the right column down. That default is ours, not LabVIEW's. For 4-2-2-4 it is the order Solder has
 * always used; for any other pattern, cells sorted from the left (inputs) or from the right (outputs), then down.
 */
const DEFAULT_PATTERN_INPUT_ORDER = [11, 10, 9, 8, 7, 6, 5, 4];
const DEFAULT_PATTERN_OUTPUT_ORDER = [3, 2, 1, 0, 4, 5, 6, 7];

function defaultCellOrder(pattern: number, dir: Direction): number[] {
  if (pattern === DEFAULT_PATTERN) return dir === "in" ? DEFAULT_PATTERN_INPUT_ORDER : DEFAULT_PATTERN_OUTPUT_ORDER;
  const cells = patternNumbered(pattern)!.terminals.map((rect, cell) => ({ ...rect, cell }));
  const fromTheSide = dir === "in" ? (a: Rect, b: Rect) => a.x - b.x : (a: Rect, b: Rect) => b.x + b.width - (a.x + a.width);
  return cells.sort((a, b) => fromTheSide(a, b) || a.y - b.y).map(({ cell }) => cell);
}

const asTerminal = (entry: ConnectorEntry): { name: string; cell?: number; connection?: Connection } => (typeof entry === "string" ? { name: entry } : entry);

/**
 * Every terminal of a connector, with its cell and its connection filled in.
 * A terminal without a cell (an `.ovi` written by hand) takes the first free
 * cell on its side: inputs from the left column, outputs from the right one.
 * That default is ours, not LabVIEW's.
 */
export function connectorTerminals(connector: ConnectorDescription | undefined): ConnectorTerminal[] {
  const pattern = connectorPattern(connector);
  const terminals: ConnectorTerminal[] = [];
  const taken = new Set<number | undefined>();
  const all = [
    ...(connector?.inputs ?? []).map((entry) => ({ ...asTerminal(entry), dir: "in" as const })),
    ...(connector?.outputs ?? []).map((entry) => ({ ...asTerminal(entry), dir: "out" as const })),
  ];
  for (const terminal of all) if (terminal.cell !== undefined) taken.add(terminal.cell);
  for (const terminal of all) {
    const order = defaultCellOrder(pattern, terminal.dir);
    const cell = terminal.cell ?? order.find((candidate) => !taken.has(candidate));
    taken.add(cell);
    // Only a hand-written connector with more terminals than its pattern has cells leaves one without a cell.
    terminals.push({ name: terminal.name, dir: terminal.dir, cell: cell!, connection: terminal.connection ?? DEFAULT_CONNECTION });
  }
  return terminals;
}

/** The terminal assigned to a cell, or `undefined`. */
export const terminalAt = (g: Graph, cell: number): ConnectorTerminal | undefined => connectorTerminals(g.vi?.connector).find((terminal) => terminal.cell === cell);

/** Does this node stand for a control, which feeds an input of the connector? */
const isControl = (g: Graph, cat: Catalog, node: DiagramNode): boolean => cat.puertos(node).out.length > 0;

/** A graph with this terminal list written as `vi.connector`; with no terminals left there is no connector at all. */
function withTerminals(g: Graph, terminals: ConnectorTerminal[]): Graph {
  const entry = ({ name, cell, connection }: ConnectorTerminal): ConnectorEntry => ({ name, cell, ...(connection === DEFAULT_CONNECTION ? {} : { connection }) });
  const sorted = [...terminals].sort((a, b) => a.cell - b.cell);
  const inputs = sorted.filter((t) => t.dir === "in").map(entry);
  const outputs = sorted.filter((t) => t.dir === "out").map(entry);
  const pattern = patternOf(g);
  const { connector: _removed, ...rest } = g.vi ?? {};
  // A pane with nothing connected keeps a pattern of its own, as LabVIEW does; the default one needs no connector.
  if (!terminals.length && pattern === DEFAULT_PATTERN) return { ...g, vi: Object.keys(rest).length ? rest : undefined };
  return { ...g, vi: { ...rest, connector: { pattern, inputs, outputs } } };
}

/**
 * Puts a control or an indicator of the panel on a cell. The element leaves
 * the cell it had and takes over the terminal that was in the new one, as
 * LabVIEW does when a cell is clicked and then an object (an element is wired
 * to one cell). It keeps its connection if it had one.
 */
export function assignPanelElement(g: Graph, cat: Catalog, nodeId: NodeId, cell: number): Graph {
  const node = g.nodos.find((n) => n.id === nodeId);
  if (!node || !cat.bloque(node.tipo).panel) return g;
  const terminals = connectorTerminals(g.vi?.connector);
  const previous = terminals.find((t) => t.name === node.name);
  const kept = terminals.filter((t) => t.name !== node.name && t.cell !== cell);
  const dir: Direction = isControl(g, cat, node) ? "in" : "out";
  const connection = dir === "out" && previous?.connection === "required" ? DEFAULT_CONNECTION : previous?.connection ?? DEFAULT_CONNECTION;
  return withTerminals(g, [...kept, { name: node.name!, dir, cell, connection }]);
}

export const disconnectCell = (g: Graph, cell: number): Graph => withTerminals(g, connectorTerminals(g.vi?.connector).filter((t) => t.cell !== cell));

export const disconnectAll = (g: Graph): Graph => withTerminals(g, []);

const cellCentre = ({ x, y, width, height }: Rect): { x: number; y: number } => ({ x: x + width / 2, y: y + height / 2 });

/**
 * Every pairing of an assigned terminal with a cell of the new pattern, nearest first. Ties go to the lower new cell,
 * then to the lower old one: the simplest order that reproduces every measured change, not one seen to decide a tie.
 */
function pairingsByDistance(terminals: ConnectorTerminal[], oldPattern: number, newPattern: number): { terminal: ConnectorTerminal; cell: number; distance: number }[] {
  const newCells = patternNumbered(newPattern)!.terminals.map(cellCentre);
  const pairings = terminals.flatMap((terminal) => {
    const from = cellCentre(cellRect(terminal.cell, oldPattern));
    return newCells.map((to, cell) => ({ terminal, cell, distance: Math.hypot(to.x - from.x, to.y - from.y) }));
  });
  return pairings.sort((a, b) => a.distance - b.distance || a.cell - b.cell || a.terminal.cell - b.terminal.cell);
}

/**
 * Patterns ▸ <a pattern>: the pane takes the new pattern and every assigned terminal moves to the cell of the new
 * pattern nearest to where it was, nearest pairs first, one terminal per cell; those left without a cell are dropped
 * and their panel objects stay. LabVIEW does it with no dialog (measured, reports/2026-11-13-connector-pattern-change.md
 * §1–2: eleven changes from 4-2-2-4 with five terminals, and one terminal on each of its twelve cells into three
 * patterns).
 */
export function changePattern(g: Graph, newPattern: number): Graph {
  const oldPattern = patternOf(g);
  if (newPattern === oldPattern || !patternNumbered(newPattern)) return g;
  const terminals = connectorTerminals(g.vi?.connector);
  const moved = new Map<ConnectorTerminal, number>();
  const takenCells = new Set<number>();
  for (const { terminal, cell } of pairingsByDistance(terminals, oldPattern, newPattern)) {
    if (moved.has(terminal) || takenCells.has(cell)) continue;
    moved.set(terminal, cell);
    takenCells.add(cell);
  }
  const withPattern = { ...g, vi: { ...g.vi, connector: { ...g.vi?.connector, pattern: newPattern } } };
  return withTerminals(withPattern, [...moved].map(([terminal, cell]) => ({ ...terminal, cell })));
}

/** This Connection Is ▸ Required, Recommended or Optional; an output cannot be Required (measured: it is greyed). */
export function setConnection(g: Graph, cell: number, connection: Connection): Graph {
  const terminals = connectorTerminals(g.vi?.connector);
  const target = terminals.find((t) => t.cell === cell);
  if (!target || !CONNECTIONS.includes(connection) || (connection === "required" && target.dir === "out")) return g;
  return withTerminals(g, terminals.map((t) => (t === target ? { ...t, connection } : t)));
}

/**
 * Drops the terminals whose panel element no longer exists (it was deleted).
 * Returns the same graph when nothing has to go, so callers can compare by identity.
 */
export function pruneConnector(g: Graph, cat: Catalog): Graph {
  const connector = g.vi?.connector;
  if (!connector) return g;
  const panelNames = new Set(g.nodos.filter((n) => cat.bloque(n.tipo).panel).map((n) => n.name));
  const terminals = connectorTerminals(connector);
  const kept = terminals.filter((t) => panelNames.has(t.name));
  return kept.length === terminals.length ? g : withTerminals(g, kept);
}
