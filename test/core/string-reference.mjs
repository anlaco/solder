// The string functions on bytes as JavaScript computed them before the runtime library took them (DT-120), kept as
// the reference test/core/string-library.test.mjs checks the library against. A string is a "binary string" here: one
// JavaScript character per byte. Measured in LabVIEW 2026 Q3 (labview-captures/string/) unless a comment says otherwise.

import { aEntero64, cientifica, fraccionaria, noFinito, rellenar, separar } from "../../core/runtime/number-text.mjs";

export const STRINGS = {
  /** String Subset. */
  sub: (s, off, len) => (off < 0 && (off = 0), off >= s.length || len < 0 ? "" : s.substr(off, len)),
  mayus: (s) => s.replace(/[a-z]/g, (c) => c.toUpperCase()),
  minus: (s) => s.replace(/[A-Z]/g, (c) => c.toLowerCase()),
  invertir: (s) => [...s].reverse().join(""),
  rotar: (s) => s.slice(1) + s.slice(0, 1),
  /** Trim Whitespace.vi: location 0 = ambos extremos, 1 = el principio, 2 = el final (sin comprobar el orden). */
  recortar(s, loc) {
    let r = s;
    if (loc !== 2) r = r.replace(/^[ \t\r\n]+/, "");
    if (loc !== 1) r = r.replace(/[ \t\r\n]+$/, "");
    return r;
  },
  /** Replace Substring: [result string, replaced substring]. */
  reemplazar(s, sub, off, len) {
    if (off < 0 || off > s.length) return [s, ""];
    const l = Math.max(0, Math.min(len, s.length - off));
    return [s.slice(0, off) + sub + s.slice(off + l), s.substr(off, l)];
  },
  /** Search and Replace String: { resultado, n, pasado }. */
  buscar(s, buscar, reemp, off, ignorar, todos) {
    const o = Math.min(Math.max(off, 0), s.length);
    const pajar = ignorar ? STRINGS.mayus(s) : s;
    const aguja = ignorar ? STRINGS.mayus(buscar) : buscar;
    let r = s.slice(0, o);
    let i = o;
    let n = 0;
    let pasado = -1;
    while (i <= s.length) {
      const j = pajar.indexOf(aguja, i);
      if (j < 0) break;
      r += s.slice(i, j) + reemp;
      n++;
      pasado = r.length;
      i = j + aguja.length;
      if (!aguja.length) {
        // Una cadena vacía coincide en cada posición: se pasa el byte siguiente.
        if (j < s.length) r += s[j];
        i = j + 1;
      }
      if (!todos) break;
    }
    return { resultado: r + s.slice(Math.min(i, s.length)), n, pasado };
  },
  /** Comparar cadenas: byte a byte; si una es el principio de la otra, la corta es la menor. */
  cmp: (a, b) => (a < b ? -1 : a > b ? 1 : 0),
  /** The same, ignoring ASCII case (Case Insensitive Match; non-ASCII letters unverified). */
  cmpCaseInsensitive: (a, b) => STRINGS.cmp(STRINGS.minus(a), STRINGS.minus(b)),
};

/** Number/String Conversion as JavaScript computed it, the reference of test/core/number-library.test.mjs. */
export const NUMBERS = {
  dec: (x, w) => rellenar(aEntero64(x).toString(), w),
  hex: (x, w, bits) => rellenar(BigInt.asUintN(bits, aEntero64(x)).toString(16).toUpperCase(), w, "0"),
  oct: (x, w, bits) => rellenar(BigInt.asUintN(bits, aEntero64(x)).toString(8), w, "0"),
  frac: (x, w, p, sep) => rellenar(Number.isFinite(x) ? separar(fraccionaria(x, Math.max(0, p)), sep) : noFinito(x), w),
  exp: (x, w, p, sep) => rellenar(Number.isFinite(x) ? separar(cientifica(x, Math.max(0, p), false), sep) : noFinito(x), w),
  eng: (x, w, p, sep) => rellenar(Number.isFinite(x) ? separar(cientifica(x, Math.max(0, p), true), sep) : noFinito(x), w),
  /** Leer un número desde `off`: { valor, pasado }; valor NaN si no hay ninguno. */
  leer(s, off, patron) {
    const m = patron.exec(s.slice(Math.max(0, off)));
    return m ? { texto: m[1], pasado: Math.max(0, off) + m[0].length } : { texto: null, pasado: Math.max(0, off) };
  },
  leerDec(s, off) {
    const r = NUMBERS.leer(s, off, /^[ \t\r\n]*([+-]?\d+)/);
    return { valor: r.texto === null ? NaN : Number(r.texto), pasado: r.pasado };
  },
  leerHex(s, off) {
    const r = NUMBERS.leer(s, off, /^[ \t\r\n]*([0-9A-Fa-f]+)/);
    return { valor: r.texto === null ? NaN : parseInt(r.texto, 16), pasado: r.pasado };
  },
  leerOct(s, off) {
    const r = NUMBERS.leer(s, off, /^[ \t\r\n]*([0-7]+)/);
    return { valor: r.texto === null ? NaN : parseInt(r.texto, 8), pasado: r.pasado };
  },
  leerFrac(s, off) {
    const r = NUMBERS.leer(s, off, /^[ \t\r\n]*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?|[+-]?inf)/i);
    return { valor: r.texto === null ? NaN : /inf/i.test(r.texto) ? (r.texto[0] === "-" ? -Infinity : Infinity) : Number(r.texto), pasado: r.pasado };
  },
};
