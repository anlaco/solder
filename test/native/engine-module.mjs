// A small module for the engines' tests (DT-114), encoded by Solder's own encoder: it imports a shared memory and
// three functions, and exports what the runtime relies on an engine for (imports, memory, traps, i64, a loop that
// never parks).

import { codificar } from "../../core/compiler/wasm-encoder.mjs";
import { MAXIMUM_PAGES } from "../../core/compiler/runtime-functions.mjs";

const ins = (op, arg) => (arg === undefined ? { op } : { op, arg });

const TYPES = [
  { params: ["i32"], results: ["i32"] }, // 0: twice, again
  { params: [], results: ["i32"] }, // 1: fail, trap
  { params: ["i32", "i32"], results: [] }, // 2: store
  { params: ["i32", "i32"], results: ["i32"] }, // 3: divide
  { params: ["i64", "i64"], results: ["i64"] }, // 4: add64
  { params: [], results: [] }, // 5: spin
];

/** The imports, in order: twice (index 0), again (1), fail (2). */
const IMPORTS = [
  { modulo: "js", nombre: "twice", tipo: 0 },
  { modulo: "js", nombre: "again", tipo: 0 },
  { modulo: "js", nombre: "fail", tipo: 1 },
];

const callImport = (index, params) => [...Array.from({ length: params }, (_, position) => ins("local.get", position)), ins("call", index)];

const FUNCTIONS = [
  { name: "call_twice", tipo: 0, cuerpo: callImport(0, 1) },
  { name: "call_again", tipo: 0, cuerpo: callImport(1, 1) },
  { name: "call_fail", tipo: 1, cuerpo: callImport(2, 0) },
  { name: "store", tipo: 2, cuerpo: [ins("local.get", 0), ins("local.get", 1), ins("i32.store")] },
  { name: "load", tipo: 0, cuerpo: [ins("local.get", 0), ins("i32.load")] },
  { name: "divide", tipo: 3, cuerpo: [ins("local.get", 0), ins("local.get", 1), ins("i32.div_s")] },
  { name: "trap", tipo: 1, cuerpo: [ins("unreachable")] },
  { name: "add64", tipo: 4, cuerpo: [ins("local.get", 0), ins("local.get", 1), ins("i64.add")] },
  { name: "spin", tipo: 5, cuerpo: [ins("loop"), ins("br", 0), ins("end")] },
];

export function encodeModuleForTests() {
  return codificar({
    tipos: TYPES,
    importaciones: IMPORTS,
    funciones: FUNCTIONS.map(({ tipo, cuerpo }) => ({ tipo, locales: [], cuerpo })),
    memoria: { paginas: 1, maximo: MAXIMUM_PAGES, compartida: true, importada: { modulo: "env", nombre: "memory" } },
    exportaciones: FUNCTIONS.map(({ name }, position) => ({ nombre: name, funcion: IMPORTS.length + position })),
  });
}
