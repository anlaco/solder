// The shape of a node whose terminals were measured one by one.

/** [x, y, width, height], from the node's corner. */
export type TerminalBox = readonly [number, number, number, number];

export interface PlacedNode {
  size: readonly [number, number];
  in: readonly TerminalBox[];
  out: readonly TerminalBox[];
}
