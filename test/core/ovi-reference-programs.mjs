// Programs of OVIs for the tests of references to OVIs (DT-181) and of asynchronous calls (DT-182): counters and collectors with a memory of their
// own, a program made of them, and rows of references and calls in the order of their error wires.

import assert from "node:assert/strict";

import { compilar } from "../../core/compiler/compiler.ts";
import { loadHierarchy } from "../../core/model/hierarchy.ts";
import { escribir, leer } from "../../core/model/ovi-format.ts";
import { strictOviReference } from "../../core/model/ovi-references.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI, callerCatalog } from "../helpers.mjs";

export const FOLDER = "/program/";
export const REENTRANT = { shared: { reentrancy: "shared-clone" }, preallocated: { reentrancy: "preallocated" } };
export const connectorOf = (callee) => strictOviReference(callerCatalog({ callee }).puertos({ tipo: "subvi", config: { vi: "callee" } }));

/** An OVI of a panel's controls and indicators, `build` its diagram. */
export const callee = (inputs, outputs, build, execution) =>
  buildOVI(CAT, (b) => {
    build(b);
    b.connector(inputs, outputs);
    if (execution) b.execution(execution);
  });

/** Adds `a` to what the last call left in an uninitialized register, and gives the sum. Its control's default is 1. */
export const counter = (execution, wait = null) =>
  callee(["a"], ["count"], (b) => {
    b.node("a", "control", { type: "i32", value: 1 });
    b.loop("w", "while-loop");
    b.shiftRegister("sr", "w");
    b.node("next", "add", null, "w");
    b.node("true", "bool-const", { value: true }, "w");
    b.node("count", "indicator", { type: "i32" });
    if (wait !== null) {
      b.node("ms", "const", { value: wait, type: "u32" }, "w");
      b.node("wait", "wait-ms", null, "w");
      b.wire("ms.result", "wait.ms");
    }
    b.wire("sr.left.value", "next.a");
    b.wire("a.result", "next.b");
    b.wire("next.result", "sr.right.value");
    b.wire("true.result", "w:stop.stop");
    b.wire("sr.right.result", "count.value");
  }, execution);

/** Adds `text` behind what the last call left in an uninitialized register. */
export const collector = (execution) =>
  callee(["text"], ["all"], (b) => {
    b.node("text", "str-control");
    b.loop("w", "while-loop");
    b.shiftRegister("sr", "w");
    b.node("joined", "concatenate-strings", null, "w");
    b.node("true", "bool-const", { value: true }, "w");
    b.node("all", "str-indicator");
    b.wire("sr.left.value", "joined.string-0");
    b.wire("text.result", "joined.string-1");
    b.wire("joined.concatenated-string", "sr.right.value");
    b.wire("true.result", "w:stop.stop");
    b.wire("sr.right.result", "all.value");
  }, execution);

/** The hierarchy under `root` of `files`, path → OVI, read from their text. */
export function load(root, files) {
  const catalog = callerCatalog(files);
  const texts = new Map(Object.entries(files).map(([path, ovi]) => [path, JSON.stringify(escribir(ovi.g, catalog))]));
  const hierarchy = loadHierarchy(root, CAT, { resolvePath: (_caller, stored) => stored, loadOVI: (key, cat) => (texts.has(key) ? leer(texts.get(key), cat) : null) });
  assert.deepEqual(hierarchy.errors, []);
  return hierarchy.ovis.get(root);
}

/** Compiles the program whose top level is `build(b)` and that has `files`; `run(options)` gives its indicators by name. */
export function program(files, build) {
  const top = `${FOLDER}top.ovi`;
  const ovis = { ...Object.fromEntries(Object.entries(files).map(([name, ovi]) => [FOLDER + name, ovi])) };
  const built = buildOVI(callerCatalog(ovis), build);
  const shownNames = new Map(Object.entries(built.id).map(([name, id]) => [built.g.nodos.find((node) => node.id === id)?.name, name]));
  const { g, cat } = load(top, { ...ovis, [top]: built });
  const compiled = compilar(g, cat, { name: "top.ovi", key: top });
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  new WebAssembly.Module(compiled.bytes); // throws, with the reason, when it is not valid
  const estado = {};
  return async (options = {}) => {
    const results = await ejecutar(compiled, {}, { estado, ...options });
    return Object.fromEntries(g.nodos.filter((node) => node.id in results).map((node) => [shownNames.get(node.name), results[node.id]]));
  };
}

export const pathOf = (name) => ({ value: { kind: 0, components: [...FOLDER.split("/").filter(Boolean), name] } });
export const I32 = { type: "i32" };

/** Builds rows of references and calls joined by their error wires, so that they run in order. */
export function sequence(b, type) {
  let lastError = null;
  let made = 0;
  const chained = (id) => {
    if (lastError) b.wire(lastError, `${id}.error-in`);
    lastError = `${id}.error-out`;
  };
  return {
    /** A strict static reference to `name`: its wire's source. */
    static: (name) => {
      const id = `static${made++}`;
      b.node(id, "static-ovi-reference", { vi: FOLDER + name, strict: true });
      return `${id}.reference`;
    },
    open: (name, { options, byName = false, specifier } = {}) => {
      const id = `open${made++}`;
      b.node(`${id}path`, ...(byName ? ["str-const", { value: name }] : ["path-constant", pathOf(name)]));
      b.node(id, "open-ovi-reference");
      b.node(`${id}type`, "refnum-constant", { type: specifier ?? type });
      b.wire(`${id}type.result`, `${id}.type-specifier`);
      b.wire(`${id}path.result`, `${id}.ovi-path`);
      if (options !== undefined) {
        b.node(`${id}options`, "const", { value: options, ...I32 });
        b.wire(`${id}options.result`, `${id}.options`);
      }
      chained(id);
      return `${id}.ovi-reference`;
    },
    /** A call of `reference` with `value` in its only input, and an indicator named `shown` for its only output. */
    call: (reference, value, shown) => {
      const id = `call${made++}`;
      b.node(id, "call-by-reference", { type });
      b.wire(reference, `${id}.reference`);
      const isText = type.connector.terminals[1].type === "string";
      if (value !== null) {
        b.node(`${id}value`, isText ? "str-const" : "const", isText ? { value } : { value, ...I32 });
        b.wire(`${id}value.result`, `${id}.terminal-0`);
      }
      b.node(shown, isText ? "str-indicator" : "indicator", isText ? undefined : I32);
      b.wire(`${id}.terminal-1`, `${shown}.value`);
      chained(id);
    },
    /** Starts a call of `reference` with the number `value`, or the control's default for null. */
    start: (reference, value) => {
      const id = `start${made++}`;
      b.node(id, "start-asynchronous-call", { type });
      b.wire(reference, `${id}.reference`);
      if (value !== null) {
        b.node(`${id}value`, "const", { value, ...I32 });
        b.wire(`${id}value.result`, `${id}.terminal-0`);
      }
      chained(id);
    },
    /** Waits for a call started by `reference`, and shows its only output, a number, in `shown`. */
    wait: (reference, shown, { timeout } = {}) => {
      const id = `wait${made++}`;
      b.node(id, "wait-on-asynchronous-call", { type, ...(timeout !== undefined && { timeout }) });
      b.wire(reference, `${id}.reference`);
      b.node(shown, "indicator", I32);
      b.wire(`${id}.terminal-1`, `${shown}.value`);
      chained(id);
    },
    /** What follows goes at the same time as what came before, after the error of `after` when given. */
    apart: (after = null) => { lastError = after; },
    lastError: () => lastError,
    close: (reference) => {
      const id = `close${made++}`;
      b.node(id, "close-reference");
      b.wire(reference, `${id}.reference`);
      chained(id);
    },
    /** Shows the error of all of it. */
    end: (shown = "error") => {
      b.node(shown, "cluster-indicator", { type: ERROR_TYPE });
      b.wire(lastError, `${shown}.value`);
      lastError = null;
    },
  };
}
export const ERROR_TYPE = { cluster: [{ name: "status", type: "boolean" }, { name: "code", type: "i32" }, { name: "source", type: "string" }] };

export const NO_ERROR = { status: false, code: 0, source: "" };
export const numbers = (results, names) => names.map((name) => results[name]);
