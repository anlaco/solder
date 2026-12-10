/**
 * Wires live on the pixel grid. LabVIEW draws a scalar wire as exactly one pixel row or column and a 1D array's as
 * two, solid in every stretch, with no anti-aliasing and no change near a terminal, a bend or a tunnel (measured at
 * 1:1, labview-captures/reports/2026-12-10-wire-look.md). Terminals and bends in Solder sit at mixed sub-pixel
 * positions (a tunnel's at .5, a constant's at an integer, a DBL constant's at 80.8), so a stroke drawn through the raw
 * points would cover a different share of each pixel in each stretch. This module turns a route into coordinates that a
 * stroke of a given width covers whole pixels with.
 */

/**
 * Float noise the snapping forgives: a terminal at 6 - 1e-15 belongs to pixel 6, not 5. Far below any measure the
 * editor works in (its smallest step is 0.01, `f2`).
 */
const SNAP_TOLERANCE = 1e-6;

/**
 * The pixel a coordinate falls in: the whole pixel that contains it. One rule for x and y, and for endpoints and
 * bends alike, so every point of a route has the same parity and every stretch gets the same look.
 */
export const pixelOf = (coordinate) => Math.floor(coordinate + SNAP_TOLERANCE);

/**
 * Where the centre line of a stroke `width` pixels wide runs in pixel `pixel` so that it covers whole pixels only: an
 * odd width is centred on the pixel's centre (+ 0.5), an even one on the pixel's leading edge, so it spans the pixel
 * before and the pixel itself.
 */
export const strokeCentre = (pixel, width) => (width % 2 === 1 ? pixel + 0.5 : pixel);

/** The points of a route as drawing coordinates for a stroke `width` pixels wide: whole pixels, never anti-aliased. */
export const pixelAlignedRoute = (points, width) =>
  points.map(([x, y]) => [strokeCentre(pixelOf(x), width), strokeCentre(pixelOf(y), width)]);

/** One point as `pixelAlignedRoute` places it: where a junction dot sits so that it is centred on the wire. */
export const pixelAlignedPoint = (point, width) => pixelAlignedRoute([point], width)[0];
