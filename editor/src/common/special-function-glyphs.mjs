// The drawings of the special functions (DT-153): a square of 32 x 32 with a band on top, the function written as in a formula and its name under it. Ours, never
// NI's bitmaps; the size, the band and that each says its formula and its name are what was measured
// (labview-captures/reports/2026-12-24-special-functions-look.md §5).
//
// The primitives of glyphs.mjs come in as a parameter, so that this file does not import it back.

const SIDE = 32;
const BAND_HEIGHT = 10;
const BAND_FILL = "#e9efe0";
const FORMULA_COLOR = "#1f3b9b";
const NAME_COLOR = "#a8231c";
/** The widest a line of text may be, and how wide a letter is for its size, by eye. */
const TEXT_WIDTH = 28;
const LETTER_WIDTH = 0.58;
const FORMULA_SIZE = 9;
const NAME_SIZE = 7;

/** The formula and the name of each, or the line it draws (from the left, under the band). */
const DRAWINGS = {
  "spike-function": { line: "M3,27H13V15H18V27H29" },
  "square-function": { line: "M3,27H6V16H11V27H16V16H21V27H26V16H29" },
  "step-function": { line: "M3,27H15V16H29" },
  gcd: { formula: "gcd", name: "x, y" },
  lcm: { formula: "lcm", name: "x, y" },
  factorial: { formula: "n!", name: "fact" },
  "prime-factor": { formula: "2·2·3", name: "primes" },
  "check-prime": { formula: "n ?", name: "prime" },
  permute: { formula: "ₙPₖ", name: "perm" },
  "binomial-coefficient": { formula: "ₙCₖ", name: "binom" },
  "continued-fraction": { formula: "a⁄b+…", name: "frac" },
  "bessel-function-jv": { formula: "Jᵥ(x)", name: "Bessel" },
  "bessel-function-yv": { formula: "Yᵥ(x)", name: "Bessel" },
  "modified-bessel-function-iv": { formula: "Iᵥ(x)", name: "Bessel" },
  "modified-bessel-function-kn": { formula: "Kₙ(x)", name: "Bessel" },
  "spherical-bessel-function-jn": { formula: "jₙ(x)", name: "spher." },
  "spherical-bessel-function-yn": { formula: "yₙ(x)", name: "spher." },
  "airy-functions": { formula: "Ai Bi", name: "Airy" },
  "struve-function": { formula: "Hᵥ(x)", name: "Struve" },
  "gamma-function": { formula: "Γ(x)", name: "gamma" },
  "incomplete-gamma-function": { formula: "P(x,a)", name: "gamma" },
  "stirlings-formula": { formula: "≈Γ(x)", name: "Stirling" },
  "beta-function": { formula: "B(x,y)", name: "beta" },
  "incomplete-beta-function": { formula: "Iₐ(x,y)", name: "beta" },
  "logarithm-of-factorial": { formula: "ln n!", name: "fact" },
  "logarithm-of-complete-gamma-function": { formula: "ln Γ(x)", name: "gamma" },
  "complementary-incomplete-gamma-function": { formula: "Q(x,a)", name: "gamma" },
  "psi-function": { formula: "ψ(x)", name: "digamma" },
  "gauss-function": { formula: "₂F₁", name: "Gauss" },
  "kummer-function": { formula: "₁F₁", name: "Kummer" },
  "tricomi-function": { formula: "U(a,b)", name: "Tricomi" },
  "complete-elliptic-integral-k": { formula: "K(k)", name: "elliptic" },
  "incomplete-elliptic-integral-f": { formula: "F(k,a)", name: "elliptic" },
  "complete-elliptic-integral-e": { formula: "E(k)", name: "elliptic" },
  "incomplete-elliptic-integral-e": { formula: "E(k,a)", name: "elliptic" },
  "exponential-integral": { formula: "Eₙ(x)", name: "∫ exp" },
  "sine-integral": { formula: "Si(x)", name: "∫ sin" },
  "cosine-integral": { formula: "Ci(x)", name: "∫ cos" },
  dilogarithm: { formula: "Li₂", name: "Spence" },
  "hyperbolic-sine-integral": { formula: "Shi(x)", name: "∫ sinh" },
  "hyperbolic-cosine-integral": { formula: "Chi(x)", name: "∫ cosh" },
  "error-function": { formula: "erf(x)", name: "error" },
  "error-function-complement": { formula: "erfc(x)", name: "1 − erf" },
  "scaled-error-function-complement": { formula: "erfcx", name: "scaled" },
  "inverse-error-function": { formula: "erf⁻¹", name: "inverse" },
  "inverse-error-function-complement": { formula: "erfc⁻¹", name: "inverse" },
  "fresnel-integrals": { formula: "C S", name: "Fresnel" },
  "dawsons-integral": { formula: "F(x)", name: "Dawson" },
  "jacobian-elliptic-functions": { formula: "cn dn sn", name: "Jacobi" },
  "parabolic-cylinder-function": { formula: "Dᵥ(x)", name: "parab." },
};

export const SPECIAL_BLOCKS = Object.keys(DRAWINGS);

/** The palette entries that place no block of their own: the polymorphic OVIs of ovi.lib, by what they do first, and the functions of complex numbers, greyed. */
const PALETTE_DRAWINGS = {
  "incomplete-gamma": DRAWINGS["gamma-function"],
  "incomplete-beta": DRAWINGS["beta-function"],
  "elliptic-integral-1": DRAWINGS["complete-elliptic-integral-k"],
  "elliptic-integral-2": DRAWINGS["complete-elliptic-integral-e"],
  "zeta-function": { formula: "ζ(x)", name: "Riemann" },
  "hankel-function-hv": { formula: "Hᵥ(x)", name: "Hankel" },
  "spherical-hankel-function-hn": { formula: "hₙ(x)", name: "spher." },
  "kelvin-functions-be": { formula: "ber bei", name: "Kelvin" },
  "kelvin-functions-ke": { formula: "ker kei", name: "Kelvin" },
};

const sizeFor = (text, largest) => Math.min(largest, TEXT_WIDTH / (LETTER_WIDTH * [...text].length));

/**
 * The icons, by block or by the last part of a palette entry's id.
 * @param {object} draw the primitives of glyphs.mjs: svg, caja, texto, and the colour ink.
 */
export function specialFunctionGlyphs({ svg, caja, texto, ink }) {
  const middle = SIDE / 2;
  const frame = caja(0.5, 0.5, SIDE - 0.5, SIDE - 0.5, "#fff", 1, ink) + caja(0.5, 0.5, SIDE - 0.5, BAND_HEIGHT + 0.5, BAND_FILL, 1, ink) + texto(middle, 5.7, "ƒ(x)", 7.5, ink, 700);
  const body = ({ line, formula, name }) =>
    line
      ? `<path d="${line}" fill="none" stroke="${FORMULA_COLOR}" stroke-width="1.2"/>`
      : texto(middle, 16.6, formula, sizeFor(formula, FORMULA_SIZE), FORMULA_COLOR, 600) + texto(middle, 25.8, name, sizeFor(name, NAME_SIZE), NAME_COLOR, 600);
  return Object.fromEntries(Object.entries({ ...DRAWINGS, ...PALETTE_DRAWINGS }).map(([block, drawing]) => [block, svg(frame + body(drawing), `0 0 ${SIDE} ${SIDE}`)]));
}
