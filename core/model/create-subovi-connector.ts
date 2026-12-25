// The connector of an OVI made by Create SubOVI (DT-164): its pattern, the cell of each terminal, and where each object goes on the panel, which is where its cell is on the pane. Measured in LabVIEW 2026 Q3
// from 1 input to 27 (labview-captures/reports/2026-12-25-create-subvi-1-basic.md §1 and §3, -3-shadow-contents-wires.md §D2).

import { PANE_SIZE, cellRect } from "./connector.ts";

/** The most terminals a connector has (LabVIEW's, measured: with one more it refuses). */
export const MOST_TERMINALS = 28;

interface PatternCells {
  pattern: number;
  /** The cells the inputs take, those of fewer inputs first. */
  inputs: readonly number[];
  /** The last column, from the top; the last of it is the error's. */
  outputs: readonly number[];
  errorIn: number;
}

/** The patterns, from the smallest. The order within each is that in which the measured cases begin to use a cell; between two measured cases, the nearest to the left edge first. */
const PATTERNS: readonly PatternCells[] = [
  { pattern: 4815, inputs: [11, 10, 9, 7, 6, 4, 5, 8], outputs: [3, 2, 1, 0], errorIn: 8 },
  { pattern: 4833, inputs: [0, 5, 7, 9, 1, 12, 2, 13, 14, 3, 11], outputs: [4, 6, 8, 10, 15], errorIn: 11 },
  { pattern: 4834, inputs: [0, 1, 2, 3, 4, 6, 7, 8, 9, 10, 11, 13, 12, 5], outputs: [14, 15, 16, 17, 18, 19], errorIn: 5 },
  { pattern: 4835, inputs: [0, 1, 2, 3, 4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 27, 7, 26, 25, 24, 23, 22, 21, 20], outputs: [20, 21, 22, 23, 24, 25, 26, 27], errorIn: 7 },
];

/** What a connector is made from: how many inputs and outputs, and which of them is the error's, if any. */
export interface TerminalCount {
  inputs: number;
  outputs: number;
  errorInput?: number;
  errorOutput?: number;
}

export interface ConnectorCells {
  pattern: number;
  /** The cell of each input and of each output, in the order they were given: from the top of the diagram. */
  inputs: number[];
  outputs: number[];
}

const centre = (cell: number, pattern: number): { x: number; y: number } => {
  const { x, y, width, height } = cellRect(cell, pattern);
  return { x: x + width / 2, y: y + height / 2 };
};

/**
 * The cells against the clock from the top right corner: the top from right to left, the left edge down, the bottom from left to right and the right edge up. The inputs, from the top of the diagram, take them in this order, so no
 * wires cross. LabVIEW begins so, and with more than five inputs leaves some cells for the last ones by a rule that was not found (DT-164).
 */
function againstTheClock(cells: number[], pattern: number): number[] {
  const rank = (cell: number): [number, number] => {
    const { x, width } = cellRect(cell, pattern);
    const at = centre(cell, pattern);
    if (x === 0) return [1, at.y];
    if (x + width === PANE_SIZE) return [3, -at.y];
    return at.y < PANE_SIZE / 2 ? [0, -at.x] : [2, at.x];
  };
  return cells.toSorted((one, other) => {
    const [[side, along], [otherSide, otherAlong]] = [rank(one), rank(other)];
    return side - otherSide || along - otherAlong;
  });
}

/** Puts the error's cell where the error is, and the others around it in their order. */
const withError = (cells: number[], errorCell: number, errorPlace: number | undefined): number[] => (errorPlace === undefined ? cells : cells.toSpliced(errorPlace, 0, errorCell));

/** The connector for so many terminals, or null when no pattern has room. */
export function connectorFor({ inputs, outputs, errorInput, errorOutput }: TerminalCount): ConnectorCells | null {
  if (inputs + outputs > MOST_TERMINALS) return null;
  const fits = ({ inputs: forInputs, outputs: forOutputs }: PatternCells): boolean => outputs <= forOutputs.length && inputs <= forInputs.filter((cell) => !forOutputs.includes(cell)).length;
  const chosen = PATTERNS.find(fits) ?? PATTERNS.at(-1)!;
  const { pattern } = chosen;
  const errorOut = chosen.outputs.at(-1)!;
  // With more outputs than the last column has, they go on into the cells the inputs leave, from the right.
  const [plainInputs, plainOutputs] = [inputs - Number(errorInput !== undefined), outputs - Number(errorOutput !== undefined)];
  const taken = new Set([...(errorInput === undefined ? [] : [chosen.errorIn]), ...(errorOutput === undefined ? [] : [errorOut])]);
  const outputCells = [...chosen.outputs, ...chosen.inputs.toReversed().filter((cell) => !chosen.outputs.includes(cell))].filter((cell) => !taken.has(cell)).slice(0, plainOutputs);
  for (const cell of outputCells) taken.add(cell);
  const inputCells = chosen.inputs.filter((cell) => !taken.has(cell)).slice(0, plainInputs);
  return { pattern, inputs: withError(againstTheClock(inputCells, pattern), chosen.errorIn, errorInput), outputs: withError(outputCells, errorOut, errorOutput) };
}

/** The first object of the panel, and the distance between two columns and between two rows of cells (measured). */
const PANEL_ORIGIN = { x: 25, y: 30 };
const COLUMN_STEP = 108;
const ROW_STEP = 96;

/** Where the object of each cell goes on the panel: as the cells are on the pane, with no empty column nor row. `sizes`: the room each object takes, which pushes what is after it. */
export function panelPlaces(cells: number[], pattern: number, sizes: { width: number; height: number }[]): { x: number; y: number }[] {
  const centres = cells.map((cell) => centre(cell, pattern));
  const startsOf = (along: number[], room: number[], step: number): Map<number, number> => {
    const starts = new Map<number, number>();
    let start = 0;
    for (const at of [...new Set(along)].sort((one, other) => one - other)) {
      starts.set(at, start);
      start += Math.max(step, ...room.filter((_, index) => along[index] === at));
    }
    return starts;
  };
  const columns = startsOf(centres.map(({ x }) => x), sizes.map(({ width }) => width), COLUMN_STEP);
  const rows = startsOf(centres.map(({ y }) => y), sizes.map(({ height }) => height), ROW_STEP);
  return centres.map(({ x, y }) => ({ x: PANEL_ORIGIN.x + columns.get(x)!, y: PANEL_ORIGIN.y + rows.get(y)! }));
}
