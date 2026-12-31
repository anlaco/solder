// The drawings of the elementary functions (DT-151): a square of 32 x 32 for each, with the curve of the function over its axes and its name
// under it. Ours, computed from the functions themselves, never NI's bitmaps; the size, the square shape and that each has a curve and a word are
// what was measured (labview-captures/reports/2026-12-24-elementary-math.md §2, §5).
//
// The primitives of glyphs.mjs come in as a parameter, so that this file does not import it back.

/** The side of every node, in px. */
export const ELEMENTARY_NODE_SIZE = 32;
/** The part of the node the curve is in; the name goes under it. */
const PLOT = { left: 3, top: 3, width: 26, height: 17 };
const NAME_PLACE = { x: 16, y: 25.6 };
const SAMPLES = 60;

const TURN = 2 * Math.PI;
/** Each function: its name on the node, the curves it draws and the part of the plane shown, `[x0, x1, y0, y1]`. */
const DRAWINGS = {
  sine: { name: "SIN", curves: [Math.sin], view: [0, TURN, -1.2, 1.2] },
  cosine: { name: "COS", curves: [Math.cos], view: [0, TURN, -1.2, 1.2] },
  tangent: { name: "TAN", curves: [Math.tan], view: [-1.5, 1.5, -5, 5] },
  secant: { name: "SEC", curves: [(x) => 1 / Math.cos(x)], view: [-1.5, 4.6, -5, 5] },
  cosecant: { name: "CSC", curves: [(x) => 1 / Math.sin(x)], view: [-3, 3, -5, 5] },
  cotangent: { name: "COT", curves: [(x) => 1 / Math.tan(x)], view: [0.1, 3.04, -5, 5] },
  "inverse-sine": { name: "ASIN", curves: [Math.asin], view: [-1.2, 1.2, -1.8, 1.8] },
  "inverse-cosine": { name: "ACOS", curves: [Math.acos], view: [-1.2, 1.2, -0.3, 3.4] },
  "inverse-tangent": { name: "ATAN", curves: [Math.atan], view: [-6, 6, -1.8, 1.8] },
  "inverse-secant": { name: "ASEC", curves: [(x) => Math.acos(1 / x)], view: [-5, 5, -0.3, 3.4] },
  "inverse-cosecant": { name: "ACSC", curves: [(x) => Math.asin(1 / x)], view: [-5, 5, -1.8, 1.8] },
  "inverse-cotangent": { name: "ACOT", curves: [(x) => Math.atan(1 / x)], view: [-5, 5, -1.8, 1.8] },
  "sine-and-cosine": { name: "SIN COS", curves: [Math.sin, Math.cos], view: [0, TURN, -1.2, 1.2] },
  sinc: { name: "SINC", curves: [(x) => (x === 0 ? 1 : Math.sin(x) / x)], view: [-12, 12, -0.4, 1.2] },
  "inverse-tangent-2-input": { name: "ATAN2", curves: [(x) => 0.75 * x], view: [-0.2, 1.2, -0.2, 1] },
  exponential: { name: "EXP", curves: [Math.exp], view: [-3, 2, -0.5, 7] },
  "exponential-arg-1": { name: "EXP−1", curves: [Math.expm1], view: [-3, 2, -1.8, 6] },
  "power-of-10": { name: "10ˣ", curves: [(x) => 10 ** x], view: [-1.5, 1, -0.7, 10] },
  "power-of-2": { name: "2ˣ", curves: [(x) => 2 ** x], view: [-4, 3, -0.5, 8] },
  "power-of-x": { name: "xʸ", curves: [(x) => x ** 3], view: [-1.3, 1.3, -2.2, 2.2] },
  "y-th-root-of-x": { name: "ʸ√x", curves: [Math.cbrt], view: [-2, 2, -1.6, 1.6] },
  "natural-logarithm": { name: "LN", curves: [Math.log], view: [-0.5, 7, -3, 2.5] },
  "natural-logarithm-arg-1": { name: "LN+1", curves: [Math.log1p], view: [-1.5, 6, -3, 2.5] },
  "logarithm-base-10": { name: "LOG", curves: [Math.log10], view: [-1, 14, -1.5, 1.5] },
  "logarithm-base-2": { name: "LOG₂", curves: [Math.log2], view: [-0.5, 8, -4, 3.6] },
  "logarithm-base-x": { name: "LOGₓ", curves: [Math.log, Math.log10], view: [-0.5, 7, -3, 2.5] },
  "hyperbolic-sine": { name: "SINH", curves: [Math.sinh], view: [-2.5, 2.5, -6, 6] },
  "hyperbolic-cosine": { name: "COSH", curves: [Math.cosh], view: [-2.5, 2.5, -0.5, 6] },
  "hyperbolic-tangent": { name: "TANH", curves: [Math.tanh], view: [-3, 3, -1.3, 1.3] },
  "hyperbolic-secant": { name: "SECH", curves: [(x) => 1 / Math.cosh(x)], view: [-4, 4, -0.2, 1.2] },
  "hyperbolic-cosecant": { name: "CSCH", curves: [(x) => 1 / Math.sinh(x)], view: [-3, 3, -5, 5] },
  "hyperbolic-cotangent": { name: "COTH", curves: [(x) => 1 / Math.tanh(x)], view: [-3, 3, -5, 5] },
  "inverse-hyperbolic-sine": { name: "ASINH", curves: [Math.asinh], view: [-6, 6, -3, 3] },
  "inverse-hyperbolic-cosine": { name: "ACOSH", curves: [Math.acosh], view: [-0.5, 6, -0.4, 2.8] },
  "inverse-hyperbolic-tangent": { name: "ATANH", curves: [Math.atanh], view: [-1.2, 1.2, -2.6, 2.6] },
  "inverse-hyperbolic-secant": { name: "ASECH", curves: [(x) => Math.acosh(1 / x)], view: [-0.1, 1.2, -0.4, 3.4] },
  "inverse-hyperbolic-cosecant": { name: "ACSCH", curves: [(x) => Math.asinh(1 / x)], view: [-3, 3, -2.8, 2.8] },
  "inverse-hyperbolic-cotangent": { name: "ACOTH", curves: [(x) => Math.atanh(1 / x)], view: [-4, 4, -2.2, 2.2] },
};

export const ELEMENTARY_BLOCKS = Object.keys(DRAWINGS);

/** What each folder of the palettes shows: the word of what is inside. */
const FOLDERS = {
  mathematics: "∫x", "elementary-and-special-functions": "ƒ(x)", "trigonometric-functions": "SIN", "exponential-functions": "eˣ", "hyperbolic-functions": "SINH",
  "linear-algebra": "[A]", fitting: "FIT", "interpolation-and-extrapolation": "INT", "integration-and-differentiation": "∫dx", "probability-and-statistics": "µσ", optimization: "MIN",
  "differential-equations": "dy/dt", geometry: "xyz", polynomial: "Σaxⁿ", "scripts-and-formulas": "y=x²", "gating-functions": "⊓", "discrete-math": "n!", "bessel-functions": "Jᵥ",
  "gamma-functions": "Γ", "hypergeometric-functions": "₂F₁", "elliptic-integrals": "K(k)", "exponential-integrals": "Eᵢ", "error-functions": "erf", "elliptic-and-parabolic-functions": "cn",
};

/** `curve` over the view as SVG path data, cut wherever it leaves the view or has no value. */
function curvePath(curve, [x0, x1, y0, y1]) {
  let path = "";
  let isDrawing = false;
  for (let sample = 0; sample <= SAMPLES; sample++) {
    const y = curve(x0 + ((x1 - x0) * sample) / SAMPLES);
    const isInView = y >= y0 && y <= y1;
    if (isInView) path += `${isDrawing ? "L" : "M"}${(PLOT.left + (PLOT.width * sample) / SAMPLES).toFixed(2)},${(PLOT.top + (PLOT.height * (y1 - y)) / (y1 - y0)).toFixed(2)}`;
    isDrawing = isInView;
  }
  return path;
}

/** The axes that cross the view, dotted. */
function axes([x0, x1, y0, y1], ink) {
  const [originX, originY] = [PLOT.left + (PLOT.width * -x0) / (x1 - x0), PLOT.top + (PLOT.height * y1) / (y1 - y0)];
  const horizontal = originY >= PLOT.top && originY <= PLOT.top + PLOT.height ? `M${PLOT.left},${originY.toFixed(2)}h${PLOT.width}` : "";
  const vertical = originX >= PLOT.left && originX <= PLOT.left + PLOT.width ? `M${originX.toFixed(2)},${PLOT.top}v${PLOT.height}` : "";
  return `<path d="${horizontal}${vertical}" fill="none" stroke="${ink}" stroke-width="0.6" stroke-dasharray="1 1.4" opacity="0.7"/>`;
}

/**
 * The nodes' icons and the folders' of the palettes.
 * @param {object} draw the primitives of glyphs.mjs: svg, caja, texto, and the colours ink, nodeFill and nodeBorder.
 */
export function elementaryGlyphs({ svg, caja, texto, ink, nodeFill, nodeBorder }) {
  const side = ELEMENTARY_NODE_SIZE;
  const frame = caja(0.5, 0.5, side - 0.5, side - 0.5, nodeFill, 1, nodeBorder);
  const icon = ({ name, curves, view }) =>
    svg(
      frame + axes(view, ink) + curves.map((curve, index) => `<path d="${curvePath(curve, view)}" fill="none" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"${index ? ` opacity="0.55"` : ""}/>`).join("") +
        texto(NAME_PLACE.x, NAME_PLACE.y, name, name.length > 5 ? 6.6 : 8, ink, 600),
      `0 0 ${side} ${side}`,
    );
  const folder = (word) => svg(caja(1.5, 2.5, 14.5, 13.5, nodeFill, 1, nodeBorder) + texto(8, 8.1, word, Math.min(6.5, 12 / (0.62 * [...word].length)), ink, 700));
  return {
    functions: Object.fromEntries(Object.entries(DRAWINGS).map(([block, drawing]) => [block, icon(drawing)])),
    folders: Object.fromEntries(Object.entries(FOLDERS).map(([palette, word]) => [palette, folder(word)])),
  };
}
