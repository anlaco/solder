// How a wire is redrawn when a node moves (labview-captures/reports/2026-12-10-wire-move.md, measured in LabVIEW
// 2026 Q3). Pure: the bends of a wire are absolute, so a bend that is still on the right side of its ends stays
// where it is and only the segments next to the moved end stretch; one that is not any more is replaced by the
// automatic route for the ends as they are now.

/**
 * How far right of its source an automatic wire turns: 7 px, whatever the distance to the input and whichever end the
 * wire was drawn from (labview-captures/reports/2026-10-15-wire-bends.md §1, §2, §5). When a move leaves a bend behind
 * its source, LabVIEW recomputed it to source + 7 (wire-move.md, case g: x wire 530 -> 537) or, for an output wire,
 * to tip + 5 or 6 (case a, read by eye); 7 is used for both.
 */
export const SOURCE_STUB = 7;

/** A sink closer than this to the right of its source is entered from behind: the wire goes around its node. */
const MINIMUM_FORWARD_GAP = 2 * SOURCE_STUB;

/**
 * How far outside the sink node's box the wire runs when it goes round it: case g, y 330 above an Add whose top is
 * about 335; case b, 4 px above the indicator's frame top (wire-move.md). The first is used.
 */
const LEVEL_CLEARANCE = 5;

/** How far left of the sink the wire comes down when it goes round the node: case g, x 416 for a sink at 421. */
const SINK_HOOK = 5;

/** Is a stored route still sound for its ends? The bends alternate x, y, x ... starting with an x. */
function isRouteValid(bends, source, sink) {
  if (bends.length === 0) return true;
  const firstX = bends[0];
  const lastX = bends[bends.length % 2 === 1 ? bends.length - 1 : bends.length - 2];
  // The wire leaves rightwards and enters rightwards, so the first turn is right of the source and the last is not
  // right of the sink (wire-move.md "A bend that would end up behind its source is recomputed"; case g: the x wire's
  // 593 was right of the Add that went to 421, and was recomputed too).
  if (!(firstX > source.x && lastX <= sink.x)) return false;
  // A route that went round a sink behind the source (a bend left of the source) is not kept once the sink is in
  // front: it would run back across the diagram. This is what made the loops of the developer's capture
  // (solder-faults/2026-12-10-wire-route-after-move.png); LabVIEW's behaviour here is not measured, so the
  // automatic route stands in for it.
  const isForward = sink.x - source.x >= MINIMUM_FORWARD_GAP;
  return !isForward || bends.every((bend, index) => index % 2 === 1 || bend > source.x);
}

/** The automatic route: one vertical after the source, or round the sink's node when it lies behind. */
function automaticBends(source, sink, sinkBox) {
  // Level with its input and left of it, however near: straight (reports/2026-12-25-polymorphic-wiring.md Q6).
  if (sink.x > source.x && sink.y === source.y) return [];
  if (sink.x - source.x >= MINIMUM_FORWARD_GAP) return [source.x + SOURCE_STUB];
  const sourceIsAbove = source.y <= sinkBox.y + sinkBox.alto / 2;
  const level = sourceIsAbove ? sinkBox.y - LEVEL_CLEARANCE : sinkBox.y + sinkBox.alto + LEVEL_CLEARANCE;
  return [source.x + SOURCE_STUB, level, sink.x - SINK_HOOK];
}

/**
 * The bends to draw for a wire from `source` to `sink` (points {x, y}) whose sink node occupies `sinkBox`
 * ({x, y, ancho, alto}); `bends` are the stored ones, undefined for a wire that has none. The part of the case-g route
 * hidden behind the sink in case b is unverified (wire-move.md "Not verified").
 */
export function effectiveBends(bends, source, sink, sinkBox) {
  if (bends && isRouteValid(bends, source, sink)) return bends;
  // A sink that is not a node (a loose end) is its own box: the wire goes round the point.
  return automaticBends(source, sink, sinkBox ?? { x: sink.x, y: sink.y, ancho: 0, alto: 0 });
}
