// A function as the Context Help window draws it: its icon at its own size, a stretch of wire out of each terminal in the look of its type, and the labels in a column at each side
// (labview-captures/reports/2026-12-25-context-help.md §4). Here is where the wires and the labels go; the icon and the look of a wire come drawn.

import type { Drawing } from "./help-content.ts";

export type Side = "left" | "right" | "top" | "bottom";
/** How much a terminal needs its wire: bold, plain or grey (measured). */
export type Need = "required" | "recommended" | "optional";

/** A terminal of the function: where it is on the icon, from the icon's top left corner. */
export interface DrawnTerminal {
  label: string;
  need: Need;
  isInput: boolean;
  side: Side;
  x: number;
  y: number;
  /** The one under the pointer blinks (measured). */
  isPointed: boolean;
  /** The strokes of a wire of its type along `route`, as SVG. */
  strokes(route: [number, number][]): string;
}

interface Icon {
  html: string;
  width: number;
  height: number;
}

/** The labels are 17 px apart and 5 px from their wires, which are at least 37 px long (measured). */
const ROW = 17;
const LABEL_GAP = 5;
const WIRE_LENGTH = 37;
/** Between two elbows, and what a wire keeps straight at each end of one. */
const ELBOW_STEP = 5;
const STRAIGHT_END = 6;
const BOLD_WIDENS = 1.1;

const escapeHtml = (text: string): string => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** A terminal with the height of its label. */
interface Placed {
  terminal: DrawnTerminal;
  row: number;
}

/** The heights of the labels of the terminals on one vertical edge: each as near its terminal as the distance between labels allows. */
function sideRows(terminals: DrawnTerminal[]): Placed[] {
  const sorted = terminals.toSorted((one, other) => one.y - other.y);
  const rows: number[] = [];
  for (const { y } of sorted) rows.push(Math.max(y, (rows.at(-1) ?? -Infinity) + ROW));
  const pushed = sorted.length ? rows.reduce((sum, row, index) => sum + row - sorted[index].y, 0) / rows.length : 0;
  return sorted.map((terminal, index) => ({ terminal, row: rows[index] - pushed }));
}

/** The labels of a column: those of its edge, and above and below them those of the terminals on the top and on the bottom of the icon, in the order in which no wire crosses another. */
function columnRows(terminals: DrawnTerminal[], column: "left" | "right", iconHeight: number): Placed[] {
  const on = (side: Side): DrawnTerminal[] => terminals.filter((terminal) => terminal.side === side);
  const outwards = (one: DrawnTerminal, other: DrawnTerminal): number => (column === "left" ? one.x - other.x : other.x - one.x);
  const middle = sideRows(on(column));
  const first = Math.min(0, (middle[0]?.row ?? Infinity) - ROW / 2);
  const last = Math.max(iconHeight, (middle.at(-1)?.row ?? -Infinity) + ROW / 2);
  const above = on("top").sort(outwards).map((terminal, index) => ({ terminal, row: first - ROW / 2 - index * ROW }));
  const below = on("bottom").sort(outwards).map((terminal, index) => ({ terminal, row: last + ROW / 2 + index * ROW }));
  return [...above, ...middle, ...below];
}

/** How far from the icon each wire of an edge bends: those that go up, further the lower they start; those that go down, the higher. */
function elbowsOf(placed: Placed[]): Map<DrawnTerminal, number> {
  const bent = placed.filter(({ terminal, row }) => (terminal.side === "left" || terminal.side === "right") && Math.abs(row - terminal.y) >= 1);
  const rising = bent.filter(({ terminal, row }) => row < terminal.y);
  const falling = bent.filter(({ terminal, row }) => row > terminal.y).reverse();
  return new Map([rising, falling].flatMap((group) => group.map(({ terminal }, index): [DrawnTerminal, number] => [terminal, STRAIGHT_END + index * ELBOW_STEP])));
}

/** The wire of a terminal, from the icon to its label, whose end is at `end`. */
function routeOf({ terminal, row }: Placed, elbow: number | undefined, end: number, iconWidth: number): [number, number][] {
  const { x, y, side } = terminal;
  if (side === "top" || side === "bottom") return [[x, y], [x, row], [end, row]];
  const start = side === "left" ? 0 : iconWidth;
  if (elbow === undefined) return [[start, y], [end, y]];
  const bend = side === "left" ? -elbow : iconWidth + elbow;
  return [[start, y], [bend, y], [bend, row], [end, row]];
}

/** The drawing of a function. `measure`: the width of a text in the window's font. */
export function drawFunction(icon: Icon, terminals: DrawnTerminal[], measure: (text: string) => number): Drawing {
  // A terminal on the top or the bottom goes to the side of its direction, whatever half of the icon it is on.
  const columnOf = ({ side, isInput }: DrawnTerminal): "left" | "right" => (side === "left" || side === "right" ? side : isInput ? "left" : "right");
  const columns = { left: columnRows(terminals.filter((terminal) => columnOf(terminal) === "left"), "left", icon.height), right: columnRows(terminals.filter((terminal) => columnOf(terminal) === "right"), "right", icon.height) };
  const rows = [...columns.left, ...columns.right].map(({ row }) => row);
  const top = Math.min(0, ...rows.map((row) => row - ROW / 2));
  const bottom = Math.max(icon.height, ...rows.map((row) => row + ROW / 2));
  const widthOf = ({ terminal }: Placed): number => Math.ceil(measure(terminal.label) * (terminal.need === "required" ? BOLD_WIDENS : 1));
  const wireLength = (placed: Placed[]): number => (placed.length ? Math.max(WIRE_LENGTH, ...[...elbowsOf(placed).values()].map((elbow) => elbow + 2 * STRAIGHT_END)) : 0);
  const [leftWire, rightWire] = [wireLength(columns.left), wireLength(columns.right)];
  const left = columns.left.length ? Math.max(...columns.left.map(widthOf)) + LABEL_GAP + leftWire : 0;
  const right = columns.right.length ? Math.max(...columns.right.map(widthOf)) + LABEL_GAP + rightWire : 0;
  const width = left + icon.width + right;

  const wires = (["left", "right"] as const).flatMap((column) => {
    const elbows = elbowsOf(columns[column]);
    const end = column === "left" ? -leftWire : icon.width + rightWire;
    return columns[column].map((placed) => {
      const route = routeOf(placed, elbows.get(placed.terminal), end, icon.width).map(([x, y]): [number, number] => [x + left, y - top]);
      return `<g${placed.terminal.isPointed ? ' class="ch-pointed"' : ""}>${placed.terminal.strokes(route)}</g>`;
    });
  });
  const labels = (["left", "right"] as const).flatMap((column) =>
    columns[column].map(({ terminal, row }) => {
      const at = column === "left" ? `right:${(width - left + leftWire + LABEL_GAP).toFixed(1)}px` : `left:${(left + icon.width + rightWire + LABEL_GAP).toFixed(1)}px`;
      return `<div class="ch-terminal is-${terminal.need}" style="${at};top:${(row - top - ROW / 2).toFixed(1)}px">${escapeHtml(terminal.label)}</div>`;
    }),
  );
  const html =
    `<svg class="ch-wires" fill="none" width="${width.toFixed(1)}" height="${(bottom - top).toFixed(1)}">${wires.join("")}</svg>` +
    `<div class="ch-icon" style="left:${left.toFixed(1)}px;top:${(-top).toFixed(1)}px;width:${icon.width}px;height:${icon.height}px">${icon.html}</div>${labels.join("")}`;
  return { html, width, height: bottom - top, centre: left + icon.width / 2 };
}
