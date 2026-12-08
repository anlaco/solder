// Un módulo WebAssembly como árbol tipado, su codificación binaria y su texto
// WAT (DT-039, decisión 2).
//
// El compilador construye el árbol; nunca concatena cadenas (DT-008). El árbol
// se serializa a binario para ejecutarlo y a WAT para leerlo al depurar. Cubre
// sólo lo que el compilador emite: funciones, importaciones, exportaciones,
// locales, globales, memoria lineal con sus datos y las instrucciones
// numéricas, de control y de memoria (DT-042).
//
// El árbol:
//   { tipos: [{ params: ["f64"], results: [] }],
//     importaciones: [{ modulo, nombre, tipo }],        // tipo: índice en `tipos`
//     funciones: [{ tipo, locales: ["i32", …], cuerpo: [instrucción, …] }],
//     globales: ["f64", …],                               // mutables, a cero
//     memoria: { paginas, maximo, compartida, importada }, // opcional; se exporta como «memoria»
//     datos: [{ desde, bytes: Uint8Array }],              // lo que la memoria trae al instanciarse
//     datosPasivos: true,                                 // the data is copied by `memory.init`, not at instantiation
//     exportaciones: [{ nombre, funcion }],              // índice entre importaciones y funciones
//     globalesExportadas: [{ nombre, global }],         // a global the host reads and writes
//     seccionesPropias: [{ nombre, bytes }],             // custom sections, after everything else
//     tabla: [funcion, …] }                              // the functions `call_indirect` reaches, by position
// A memory with `importada: { modulo, nombre }` is the host's: every thread of a pool instantiates the
// module over the same one (DT-063 §1). Then the data must be passive, or each instantiation would
// write it again over what the other threads have done; one `memory.init` per segment copies it.
// Las funciones pueden tener parámetros (los de su tipo, antes que sus locales).
// Una instrucción es { op: "f64.add" } o { op: "local.get", arg: 3 }.

const TIPOS_VALOR = { i32: 0x7f, i64: 0x7e, f32: 0x7d, f64: 0x7c };

/** Los códigos de operación que emite el compilador. */
const OPS = {
  unreachable: [0x00], nop: [0x01], drop: [0x1a], select: [0x1b],
  // Control: `block`, `loop` e `if` llevan un tipo de bloque vacío (0x40); `br`
  // y `br_if`, la profundidad del bloque al que saltan.
  block: [0x02, 0x40], loop: [0x03, 0x40], if: [0x04, 0x40], else: [0x05], end: [0x0b], br: [0x0c], br_if: [0x0d],
  "local.get": [0x20], "local.set": [0x21], "local.tee": [0x22], call: [0x10], call_indirect: [0x11],
  "global.get": [0x23], "global.set": [0x24], return: [0x0f],
  // Memoria: `arg` es el desplazamiento; la alineación, la natural del tipo.
  "i32.load": [0x28], "i64.load": [0x29], "f32.load": [0x2a], "f64.load": [0x2b],
  "i32.load8_s": [0x2c], "i32.load8_u": [0x2d], "i32.load16_s": [0x2e], "i32.load16_u": [0x2f],
  "i32.store": [0x36], "i64.store": [0x37], "f32.store": [0x38], "f64.store": [0x39], "i32.store8": [0x3a], "i32.store16": [0x3b],
  "memory.size": [0x3f, 0x00], "memory.grow": [0x40, 0x00],
  "memory.copy": [0xfc, 10, 0x00, 0x00], "memory.fill": [0xfc, 11, 0x00],
  "i32.const": [0x41], "i64.const": [0x42], "f32.const": [0x43], "f64.const": [0x44],
  "i32.clz": [0x67], "i32.ctz": [0x68],
  "i32.eqz": [0x45], "i32.eq": [0x46], "i32.ne": [0x47], "i32.lt_s": [0x48], "i32.lt_u": [0x49], "i32.gt_s": [0x4a], "i32.gt_u": [0x4b],
  "i32.le_s": [0x4c], "i32.le_u": [0x4d], "i32.ge_s": [0x4e], "i32.ge_u": [0x4f],
  "i64.eqz": [0x50], "i64.eq": [0x51], "i64.ne": [0x52], "i64.lt_s": [0x53], "i64.lt_u": [0x54], "i64.gt_s": [0x55], "i64.gt_u": [0x56],
  "i64.le_s": [0x57], "i64.le_u": [0x58], "i64.ge_s": [0x59], "i64.ge_u": [0x5a],
  "f32.eq": [0x5b], "f32.ne": [0x5c], "f32.lt": [0x5d], "f32.gt": [0x5e], "f32.le": [0x5f], "f32.ge": [0x60],
  "f64.eq": [0x61], "f64.ne": [0x62], "f64.lt": [0x63], "f64.gt": [0x64], "f64.le": [0x65], "f64.ge": [0x66],
  "i32.add": [0x6a], "i32.sub": [0x6b], "i32.mul": [0x6c], "i32.div_s": [0x6d], "i32.div_u": [0x6e], "i32.rem_s": [0x6f], "i32.rem_u": [0x70],
  "i32.and": [0x71], "i32.or": [0x72], "i32.xor": [0x73], "i32.shl": [0x74], "i32.shr_s": [0x75], "i32.shr_u": [0x76],
  "i64.add": [0x7c], "i64.sub": [0x7d], "i64.mul": [0x7e], "i64.div_s": [0x7f], "i64.div_u": [0x80], "i64.rem_s": [0x81], "i64.rem_u": [0x82],
  "i64.and": [0x83], "i64.or": [0x84], "i64.xor": [0x85], "i64.shl": [0x86], "i64.shr_s": [0x87], "i64.shr_u": [0x88],
  "f32.abs": [0x8b], "f32.neg": [0x8c], "f32.ceil": [0x8d], "f32.floor": [0x8e], "f32.trunc": [0x8f], "f32.nearest": [0x90], "f32.sqrt": [0x91],
  "f32.add": [0x92], "f32.sub": [0x93], "f32.mul": [0x94], "f32.div": [0x95], "f32.min": [0x96], "f32.max": [0x97],
  "f64.abs": [0x99], "f64.neg": [0x9a], "f64.ceil": [0x9b], "f64.floor": [0x9c], "f64.trunc": [0x9d], "f64.nearest": [0x9e], "f64.sqrt": [0x9f],
  "f64.add": [0xa0], "f64.sub": [0xa1], "f64.mul": [0xa2], "f64.div": [0xa3], "f64.min": [0xa4], "f64.max": [0xa5],
  "i32.rotl": [0x77], "i32.rotr": [0x78], "i64.rotl": [0x89], "i64.rotr": [0x8a],
  "i32.reinterpret_f32": [0xbc], "i64.reinterpret_f64": [0xbd], "f32.reinterpret_i32": [0xbe], "f64.reinterpret_i64": [0xbf],
  "i32.wrap_i64": [0xa7], "i64.extend_i32_s": [0xac], "i64.extend_i32_u": [0xad],
  "f32.convert_i32_s": [0xb2], "f32.convert_i32_u": [0xb3], "f32.convert_i64_s": [0xb4], "f32.convert_i64_u": [0xb5], "f32.demote_f64": [0xb6],
  "f64.convert_i32_s": [0xb7], "f64.convert_i32_u": [0xb8], "f64.convert_i64_s": [0xb9], "f64.convert_i64_u": [0xba], "f64.promote_f32": [0xbb],
  "i32.extend8_s": [0xc0], "i32.extend16_s": [0xc1],
  "memory.init": [0xfc, 8], "data.drop": [0xfc, 9],
  // Atomics (prefix 0xfe, the threads proposal): sequentially consistent, on naturally aligned addresses.
  "memory.atomic.notify": [0xfe, 0x00], "memory.atomic.wait32": [0xfe, 0x01], "memory.atomic.wait64": [0xfe, 0x02], "atomic.fence": [0xfe, 0x03, 0x00],
  "i32.atomic.load": [0xfe, 0x10], "i64.atomic.load": [0xfe, 0x11], "i32.atomic.store": [0xfe, 0x17], "i64.atomic.store": [0xfe, 0x18],
  "i32.atomic.rmw.add": [0xfe, 0x1e], "i64.atomic.rmw.add": [0xfe, 0x1f], "i32.atomic.rmw.sub": [0xfe, 0x25], "i64.atomic.rmw.sub": [0xfe, 0x26],
  "i32.atomic.rmw.and": [0xfe, 0x2c], "i32.atomic.rmw.or": [0xfe, 0x33], "i32.atomic.rmw.xor": [0xfe, 0x3a],
  "i32.atomic.rmw.xchg": [0xfe, 0x41], "i64.atomic.rmw.xchg": [0xfe, 0x42], "i32.atomic.rmw.cmpxchg": [0xfe, 0x48], "i64.atomic.rmw.cmpxchg": [0xfe, 0x49],
  // Conversiones con saturación (prefijo 0xfc): de coma flotante a entero sin trampa.
  "i32.trunc_sat_f32_s": [0xfc, 0], "i32.trunc_sat_f32_u": [0xfc, 1], "i32.trunc_sat_f64_s": [0xfc, 2], "i32.trunc_sat_f64_u": [0xfc, 3],
  "i64.trunc_sat_f32_s": [0xfc, 4], "i64.trunc_sat_f32_u": [0xfc, 5], "i64.trunc_sat_f64_s": [0xfc, 6], "i64.trunc_sat_f64_u": [0xfc, 7],
};

export const esOp = (op) => op in OPS;

/** La alineación natural (log2 de los bytes) de cada carga y escritura. */
const ALINEACION = {
  "i32.load": 2, "i64.load": 3, "f32.load": 2, "f64.load": 3, "i32.load8_s": 0, "i32.load8_u": 0, "i32.load16_s": 1, "i32.load16_u": 1,
  "i32.store": 2, "i64.store": 3, "f32.store": 2, "f64.store": 3, "i32.store8": 0, "i32.store16": 1,
  "memory.atomic.notify": 2, "memory.atomic.wait32": 2, "memory.atomic.wait64": 3,
  "i32.atomic.load": 2, "i64.atomic.load": 3, "i32.atomic.store": 2, "i64.atomic.store": 3,
  "i32.atomic.rmw.add": 2, "i64.atomic.rmw.add": 3, "i32.atomic.rmw.sub": 2, "i64.atomic.rmw.sub": 3,
  "i32.atomic.rmw.and": 2, "i32.atomic.rmw.or": 2, "i32.atomic.rmw.xor": 2,
  "i32.atomic.rmw.xchg": 2, "i64.atomic.rmw.xchg": 3, "i32.atomic.rmw.cmpxchg": 2, "i64.atomic.rmw.cmpxchg": 3,
};

// The limits of a memory: its pages, and its maximum when it has one (a shared memory must).
const NO_MAXIMUM = 0x00;
const WITH_MAXIMUM = 0x01;
const SHARED_WITH_MAXIMUM = 0x03;
function limitesMemoria({ paginas, maximo, compartida }) {
  if (compartida) return [SHARED_WITH_MAXIMUM, ...uleb(paginas), ...uleb(maximo)];
  return maximo === undefined ? [NO_MAXIMUM, ...uleb(paginas)] : [WITH_MAXIMUM, ...uleb(paginas), ...uleb(maximo)];
}
const IMPORT_FUNCTION = 0x00;
const IMPORT_MEMORY = 0x02;
const ACTIVE_SEGMENT = 0x00;
const PASSIVE_SEGMENT = 0x01;

/** Entero sin signo en LEB128. */
function uleb(n) {
  const r = [];
  do {
    let b = n & 0x7f;
    n >>>= 7;
    if (n) b |= 0x80;
    r.push(b);
  } while (n);
  return r;
}

/** Entero con signo en LEB128; `n` puede ser BigInt (para i64). */
function sleb(n) {
  let v = BigInt(n);
  const r = [];
  for (;;) {
    const b = Number(v & 0x7fn);
    v >>= 7n;
    if ((v === 0n && !(b & 0x40)) || (v === -1n && b & 0x40)) {
      r.push(b);
      return r;
    }
    r.push(b | 0x80);
  }
}

function flotante(n, bytes) {
  const b = new DataView(new ArrayBuffer(bytes));
  if (bytes === 4) b.setFloat32(0, n, true);
  else b.setFloat64(0, n, true);
  return [...new Uint8Array(b.buffer)];
}

const nombreBytes = (s) => {
  const b = [...new TextEncoder().encode(s)];
  return [...uleb(b.length), ...b];
};
const vector = (items) => [...uleb(items.length), ...items.flat()];
const seccion = (id, contenido) => [id, ...uleb(contenido.length), ...contenido];

function instruccion({ op, arg }) {
  const cod = OPS[op];
  if (!cod) throw new Error(`unknown WebAssembly instruction: ${op}`);
  if (op === "i32.const" || op === "i64.const") return [...cod, ...sleb(arg)];
  if (op === "f32.const") return [...cod, ...flotante(arg, 4)];
  if (op === "f64.const") return [...cod, ...flotante(arg, 8)];
  if (["local.get", "local.set", "local.tee", "global.get", "global.set", "call", "br", "br_if"].includes(op)) return [...cod, ...uleb(arg)];
  if (op in ALINEACION) return [...cod, ...uleb(ALINEACION[op]), ...uleb(arg ?? 0)];
  // call_indirect names the type of the function it calls, then table 0.
  if (op === "call_indirect") return [...cod, ...uleb(arg), 0x00];
  // memory.init names its data segment, then memory 0; data.drop, only the segment.
  if (op === "memory.init") return [...cod, ...uleb(arg), 0x00];
  if (op === "data.drop") return [...cod, ...uleb(arg)];
  return cod;
}

/** A function's body with its size: its locals grouped by consecutive type, then its code. */
function encodeBody(f) {
  // A function of the runtime library comes already encoded, its locals included (library-join.mjs, DT-121).
  if (f.rawBody) return [...uleb(f.rawBody.length), ...f.rawBody];
  const grupos = [];
  for (const t of f.locales) {
    if (grupos.length && grupos.at(-1)[1] === t) grupos.at(-1)[0]++;
    else grupos.push([1, t]);
  }
  const cuerpo = [...vector(grupos.map(([n, t]) => [...uleb(n), TIPOS_VALOR[t]])), ...f.cuerpo.flatMap(instruccion), 0x0b];
  return [...uleb(cuerpo.length), ...cuerpo];
}

/** A custom section (id 0): its name, then its bytes, which no engine reads (the WebAssembly specification, §5.5.3). */
const customSection = ({ nombre, bytes }) => seccion(0, [...nombreBytes(nombre), ...bytes]);

/** El módulo en binario, listo para `WebAssembly.instantiate`. */
export function codificar(m) {
  const tipos = m.tipos.map((t) => [0x60, ...vector(t.params.map((p) => [TIPOS_VALOR[p]])), ...vector(t.results.map((r) => [TIPOS_VALOR[r]]))]);
  const memoriaImportada = m.memoria?.importada;
  const importaciones = [
    ...m.importaciones.map((i) => [...nombreBytes(i.modulo), ...nombreBytes(i.nombre), IMPORT_FUNCTION, ...uleb(i.tipo)]),
    ...(memoriaImportada ? [[...nombreBytes(memoriaImportada.modulo), ...nombreBytes(memoriaImportada.nombre), IMPORT_MEMORY, ...limitesMemoria(m.memoria)]] : []),
  ];
  const funciones = m.funciones.map((f) => uleb(f.tipo));
  // Cada global es mutable y empieza a cero: su tipo, 0x01 y la expresión constante.
  const cero = { i32: [0x41, 0], i64: [0x42, 0], f32: [0x43, 0, 0, 0, 0], f64: [0x44, 0, 0, 0, 0, 0, 0, 0, 0] };
  const globales = (m.globales ?? []).map((t) => [TIPOS_VALOR[t], 0x01, ...cero[t], 0x0b]);
  const exportaciones = [
    ...m.exportaciones.map((e) => [...nombreBytes(e.nombre), 0x00, ...uleb(e.funcion)]),
    ...(m.globalesExportadas ?? []).map((e) => [...nombreBytes(e.nombre), 0x03, ...uleb(e.global)]),
    ...(m.memoria ? [[...nombreBytes("memoria"), 0x02, 0x00]] : []),
  ];
  const memoria = m.memoria && !memoriaImportada ? limitesMemoria(m.memoria) : null;
  const FUNCREF = 0x70;
  // A module with a table has it even when empty: its call_indirect needs table 0 to exist.
  const tabla = m.tabla ? [FUNCREF, NO_MAXIMUM, ...uleb(m.tabla.length)] : null;
  // One active segment fills the table from position 0.
  const elementos = m.tabla?.length ? [ACTIVE_SEGMENT, 0x41, 0x00, 0x0b, ...vector(m.tabla.map((funcion) => uleb(funcion)))] : null;
  const datos = (m.datos ?? []).map((d) =>
    m.datosPasivos ? [PASSIVE_SEGMENT, ...uleb(d.bytes.length), ...d.bytes] : [ACTIVE_SEGMENT, 0x41, ...sleb(d.desde), 0x0b, ...uleb(d.bytes.length), ...d.bytes]);
  const codigo = m.funciones.map(encodeBody);
  return new Uint8Array([
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    ...seccion(1, vector(tipos)),
    ...(importaciones.length ? seccion(2, vector(importaciones)) : []),
    ...seccion(3, vector(funciones)),
    ...(tabla ? seccion(4, vector([tabla])) : []),
    ...(memoria ? seccion(5, vector([memoria])) : []),
    ...(globales.length ? seccion(6, vector(globales)) : []),
    ...(exportaciones.length ? seccion(7, vector(exportaciones)) : []),
    ...(elementos ? seccion(9, vector([elementos])) : []),
    // The data count, which memory.init needs before the code is read.
    ...(m.datosPasivos && datos.length ? seccion(12, uleb(datos.length)) : []),
    ...seccion(10, vector(codigo)),
    ...(datos.length ? seccion(11, vector(datos)) : []),
    ...(m.seccionesPropias ?? []).map(customSection).flat(),
  ]);
}

/** El módulo en texto WAT, para leerlo. */
export function wat(m) {
  const firma = (t) => [t.params.length ? ` (param ${t.params.join(" ")})` : "", t.results.length ? ` (result ${t.results.join(" ")})` : ""].join("");
  const lineas = ["(module"];
  m.tipos.forEach((t, i) => lineas.push(`  (type (;${i};) (func${firma(t)}))`));
  m.importaciones.forEach((im, i) => lineas.push(`  (import "${im.modulo}" "${im.nombre}" (func (;${i};) (type ${im.tipo})))`));
  const memoria = m.memoria;
  if (memoria?.importada) lineas.push(`  (import "${memoria.importada.modulo}" "${memoria.importada.nombre}" (memory ${memoria.paginas} ${memoria.maximo}${memoria.compartida ? " shared" : ""}))`);
  (m.globales ?? []).forEach((t, i) => lineas.push(`  (global (;${i};) (mut ${t}) (${t}.const 0))`));
  m.funciones.forEach((f, i) => {
    if (f.rawBody) return lineas.push(`  (func (;${m.importaciones.length + i};) (type ${f.tipo}) (; ${f.nombre ?? "runtime library"}: ${f.rawBody.length} bytes already encoded ;))`);
    lineas.push(`  (func (;${m.importaciones.length + i};) (type ${f.tipo})${f.locales.length ? ` (local ${f.locales.join(" ")})` : ""}`);
    for (const ins of f.cuerpo) lineas.push(`    ${ins.op}${ins.arg !== undefined ? ` ${ins.arg}` : ""}`);
    lineas.push("  )");
  });
  if (m.tabla) lineas.push(`  (table ${m.tabla.length} funcref)`);
  if (m.tabla?.length) lineas.push(`  (elem (i32.const 0) func ${m.tabla.join(" ")})`);
  m.exportaciones.forEach((e) => lineas.push(`  (export "${e.nombre}" (func ${e.funcion}))`));
  (m.globalesExportadas ?? []).forEach((e) => lineas.push(`  (export "${e.nombre}" (global ${e.global}))`));
  // The text format has no custom sections; the custom-annotations proposal's syntax shows them.
  (m.seccionesPropias ?? []).forEach((section) => lineas.push(`  (@custom "${section.nombre}" "${[...section.bytes].map((byte) => `\\${byte.toString(16).padStart(2, "0")}`).join("")}")`));
  lineas.push(")");
  return `${lineas.join("\n")}\n`;
}
