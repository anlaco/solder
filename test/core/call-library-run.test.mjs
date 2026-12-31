// The Call Library Function Node running (DT-080): an OVI calls functions of the C library through Solder's own I/O,
// with numbers by value and by pointer, strings and arrays by their address, and LabVIEW's errors when the library or
// the function is missing (labview-captures/reports/2026-11-06-clfn-run.md). The C library's names are Linux's.

import assert from "node:assert/strict";
import { after, test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { defaultCallLibraryConfig } from "../../core/model/call-library.ts";
import { ERROR } from "../../core/model/types.ts";
import { createNodePool } from "../../core/runtime/node-pool.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { loadSolderIo } from "../../native/solder-io-node/solder-io.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const ON_LINUX = process.platform === "linux";
const C_LIBRARY = "libc.so.6";
const MATH_LIBRARY = "libm.so.6";
const NO_ERROR = { status: false, code: 0, source: "" };

const pool = createNodePool(2);
after(() => pool.close());

const configured = (config) => ({ ...defaultCallLibraryConfig(), "calling-convention": "c", thread: "any", ...config });
const numeric = (name, dataType, pass = "value") => ({ name, type: "numeric", "data-type": dataType, pass });

/** Runs `vi` with Solder's I/O; the writes come back by the names `vi` gave its nodes. */
async function run(vi, options = {}) {
  const compiled = compilar(vi.g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  assert.equal(compiled.usesInstrumentIo, true, "the editor starts its I/O process for it");
  const byId = Object.fromEntries(Object.entries(vi.id).map(([name, nodeId]) => [nodeId, name]));
  const written = await ejecutar(compiled, {}, { io: loadSolderIo(), ...options });
  return Object.fromEntries(Object.entries(written).map(([nodeId, value]) => [byId[nodeId], value]));
}

/** strlen of a string constant, with its return value and error out shown. */
const strlenOf = (text, { library = C_LIBRARY, functionName = "strlen", errorIn } = {}) =>
  buildOVI(CAT, (b) => {
    b.node("text", "str-const", { value: text });
    b.node("call", "call-library", configured({ library, function: functionName, "return-type": { type: "numeric", "data-type": "uptr" }, parameters: [{ name: "arg1", type: "string" }] }));
    b.node("length", "indicator", { type: "u64" });
    b.node("error", "cluster-indicator", { type: ERROR, style: "error-out" });
    b.wire("text.result", "call.arg-0-in");
    b.wire("call.return", "length.value");
    b.wire("call.error-out", "error.value");
    if (errorIn) {
      b.node("incoming", "error-cluster-constant", { value: errorIn });
      b.wire("incoming.result", "call.error-in");
    }
  });

for (const [where, options] of [["on one thread", () => ({})], ["on a pool", () => ({ poolPorts: pool.connect() })]]) {
  test(`a C string goes by its address and a number comes back ${where}`, { skip: !ON_LINUX }, async () => {
    const shown = await run(strlenOf("hello"), options());
    assert.equal(shown.length, 5n);
    assert.deepEqual(shown.error, NO_ERROR);
  });
}

test("a number goes by value and a double comes back", { skip: !ON_LINUX }, async () => {
  const vi = buildOVI(CAT, (b) => {
    b.node("angle", "const", { value: 0, type: "number" });
    b.node("call", "call-library", configured({ library: MATH_LIBRARY, function: "cos", "return-type": { type: "numeric", "data-type": "dbl" }, parameters: [numeric("x", "dbl")] }));
    b.node("cosine", "indicator", { type: "number" });
    b.wire("angle.result", "call.arg-0-in");
    b.wire("call.return", "cosine.value");
  });
  assert.equal((await run(vi)).cosine, 1);
});

test("what the function writes through a pointer comes out of the parameter's output", { skip: !ON_LINUX }, async () => {
  const vi = buildOVI(CAT, (b) => {
    b.node("x", "const", { value: 8, type: "number" });
    b.node("call", "call-library", configured({
      library: MATH_LIBRARY,
      function: "frexp",
      "return-type": { type: "numeric", "data-type": "dbl" },
      parameters: [numeric("x", "dbl"), numeric("exponent", "i32", "pointer")],
    }));
    b.node("mantissa", "indicator", { type: "number" });
    b.node("exponent", "indicator", { type: "i32" });
    b.wire("x.result", "call.arg-0-in");
    b.wire("call.return", "mantissa.value");
    b.wire("call.arg-1-out", "exponent.value");
  });
  const shown = await run(vi);
  assert.equal(shown.mantissa, 0.5);
  assert.equal(shown.exponent, 4);
});

test("an array goes by its data's address and what the function writes into it comes back", { skip: !ON_LINUX }, async () => {
  const vi = buildOVI(CAT, (b) => {
    b.node("bytes", "arr-const", { type: { array: "u8" }, value: [0, 0, 0, 0] });
    b.node("fill", "const", { value: 65, type: "i32" });
    b.node("count", "const", { value: 4, type: "u64" });
    b.node("call", "call-library", configured({
      library: C_LIBRARY,
      function: "memset",
      parameters: [{ name: "s", type: "array", "data-type": "u8" }, numeric("c", "i32"), numeric("n", "uptr")],
    }));
    b.node("filled", "arr-indicator", { type: { array: "u8" } });
    b.wire("bytes.result", "call.arg-0-in");
    b.wire("fill.result", "call.arg-1-in");
    b.wire("count.result", "call.arg-2-in");
    b.wire("call.arg-0-out", "filled.value");
  });
  assert.deepEqual((await run(vi)).filled, [65, 65, 65, 65]);
});

test("a string's buffer takes its minimum size from another parameter, and what is written into it comes out", { skip: !ON_LINUX }, async () => {
  const vi = buildOVI(CAT, (b) => {
    b.node("destination", "str-const", { value: "" });
    b.node("source", "str-const", { value: "solder" });
    b.node("size", "const", { value: 16, type: "u64" });
    b.node("call", "call-library", configured({
      library: C_LIBRARY,
      function: "strncpy",
      parameters: [{ name: "dest", type: "string", "minimum-size": "n" }, { name: "src", type: "string" }, numeric("n", "uptr")],
    }));
    b.node("copied", "str-indicator");
    b.wire("destination.result", "call.arg-0-in");
    b.wire("source.result", "call.arg-1-in");
    b.wire("size.result", "call.arg-2-in");
    b.wire("call.arg-0-out", "copied.value");
  });
  assert.equal((await run(vi)).copied, "solder");
});

test("a library that is not found is error 7, and one without the function error 15, with the node as source", { skip: !ON_LINUX }, async () => {
  const missing = await run(strlenOf("hello", { library: "/no/such/library.so" }));
  assert.equal(missing.length, 0n);
  assert.deepEqual([missing.error.status, missing.error.code], [true, 7]);
  assert.match(missing.error.source, /^Call Library Function Node/);
  const noFunction = await run(strlenOf("hello", { functionName: "no_such_function_anywhere" }));
  assert.deepEqual([noFunction.error.status, noFunction.error.code], [true, 15]);
});

// Measured (labview-captures/reports/2026-11-14-clfn-error-in.md): with an error in, LabVIEW calls nothing, the return
// is 0, each output is its input and the error passes unchanged; a warning in calls the function and passes too.
test("with an error in, nothing is called: the return is 0 and the error passes unchanged", { skip: !ON_LINUX }, async () => {
  const errorIn = { status: true, code: 5000, source: "upstream" };
  const shown = await run(strlenOf("hello", { errorIn }));
  assert.equal(shown.length, 0n);
  assert.deepEqual(shown.error, errorIn);
});

test("with an error in, a parameter passed by pointer comes out as it went in", { skip: !ON_LINUX }, async () => {
  const vi = buildOVI(CAT, (b) => {
    b.node("x", "const", { value: 8, type: "number" });
    b.node("seven", "const", { value: 7, type: "i32" });
    b.node("incoming", "error-cluster-constant", { value: { status: true, code: 5, source: "orig" } });
    b.node("call", "call-library", configured({
      library: MATH_LIBRARY,
      function: "frexp",
      "return-type": { type: "numeric", "data-type": "dbl" },
      parameters: [numeric("x", "dbl"), numeric("exponent", "i32", "pointer")],
    }));
    b.node("exponent", "indicator", { type: "i32" });
    b.wire("x.result", "call.arg-0-in");
    b.wire("seven.result", "call.arg-1-in");
    b.wire("incoming.result", "call.error-in");
    b.wire("call.arg-1-out", "exponent.value");
    b.node("error", "cluster-indicator", { type: ERROR, style: "error-out" });
    b.wire("call.error-out", "error.value");
  });
  assert.equal((await run(vi)).exponent, 7, "frexp would have written 4");
});

test("a warning in calls the function and passes unchanged", { skip: !ON_LINUX }, async () => {
  const warning = { status: false, code: 5, source: "warn" };
  const shown = await run(strlenOf("hello", { errorIn: warning }));
  assert.equal(shown.length, 5n);
  assert.deepEqual(shown.error, warning);
});

test("a node with no function does not compile, nor one with an unwired string", () => {
  const noFunction = buildOVI(CAT, (b) => b.node("call", "call-library", configured({})));
  assert.match(JSON.stringify(compilar(noFunction.g, CAT).errores), /No function specified/);
  const unwired = buildOVI(CAT, (b) => b.node("call", "call-library", configured({ library: C_LIBRARY, function: "strlen", parameters: [{ name: "arg1", type: "string" }] })));
  assert.match(JSON.stringify(compilar(unwired.g, CAT).errores), /missing a wire on its input \\"arg1\\"/);
});

// Seen: NI's DAQmx Read (Analog 1D DBL 1Chan NSamp) leaves its array input unwired and runs (labview-captures/daq-api/walk.json).
test("an unwired array goes as an empty one, and what the function writes into it comes out", { skip: !ON_LINUX }, async () => {
  const vi = buildOVI(CAT, (b) => {
    b.node("call", "call-library", configured({
      library: C_LIBRARY,
      function: "memset",
      parameters: [{ name: "s", type: "array", "data-type": "u8" }, numeric("c", "i32"), numeric("n", "uptr")],
    }));
    b.node("filled", "arr-indicator", { type: { array: "u8" } });
    b.wire("call.arg-0-out", "filled.value");
  });
  // memset of 0 bytes writes nothing; the empty array passes the node.
  assert.deepEqual((await run(vi)).filled, []);
});

// Only V8 reaches the library through `io`; on wasmtime the call is made in the engine's own process until the foreign
// library host is built (DT-134, amendment of 2026-12-21).
test("a fault in the library's code, which ends the I/O process, is error 1097 and the Run goes on", async () => {
  const faultingIo = { libraryRequest: () => Promise.reject(new Error("The instrument I/O process ended.")) };
  const shown = await run(strlenOf("hello"), { io: faultingIo, engine: "v8" });
  assert.equal(shown.length, 0n);
  assert.deepEqual([shown.error.status, shown.error.code], [true, 1097]);
  assert.match(shown.error.source, /^Call Library Function Node/);
});

/** memcpy into an array of `type` from the array wired in: what comes out went through C's memory. */
const copiedArray = (dataType, type, source, byteCount) =>
  buildOVI(CAT, (b) => {
    b.node("room", "arr-const", { type, value: source.map((row) => (Array.isArray(row) ? row.map(() => 0) : 0)) });
    b.node("source", "arr-const", { type, value: source });
    b.node("count", "const", { value: byteCount, type: "u64" });
    const array = (name) => ({ name, type: "array", "data-type": dataType, dimensions: Array.isArray(source[0]) ? 2 : 1 });
    b.node("call", "call-library", configured({ library: C_LIBRARY, function: "memcpy", parameters: [array("to"), array("from"), numeric("n", "uptr")] }));
    b.node("copied", "arr-indicator", { type });
    b.wire("room.result", "call.arg-0-in");
    b.wire("source.result", "call.arg-1-in");
    b.wire("count.result", "call.arg-2-in");
    b.wire("call.arg-0-out", "copied.value");
  });

for (const engine of ["v8", "wasmtime"]) {
  test(`${engine}: arrays of every size of element, and of two dimensions, go to C and come back`, { skip: !ON_LINUX }, async () => {
    const cases = [
      ["i8", { array: "i8" }, [-1, 2, -128], 3],
      ["u16", { array: "u16" }, [65535, 1], 4],
      ["sgl", { array: "sgl" }, [0.5, -1.25], 8],
      ["dbl", { array: "number" }, [0.1, -2.5, 1e300], 24],
      ["i32", { array: "i32", dims: 2 }, [[1, -2, 3], [4, 5, -6]], 24],
    ];
    for (const [dataType, type, source, bytes] of cases) {
      const shown = await run(copiedArray(dataType, type, source, bytes), { engine });
      assert.deepEqual(shown.copied, source, dataType);
    }
  });

  test(`${engine}: an array of another representation is coerced to the parameter's before the call`, { skip: !ON_LINUX }, async () => {
    const vi = buildOVI(CAT, (b) => {
      b.node("integers", "arr-const", { type: { array: "i32" }, value: [1, 2, 3] });
      b.node("fill", "const", { value: 0, type: "i32" });
      b.node("none", "const", { value: 0, type: "u64" });
      b.node("call", "call-library", configured({ library: C_LIBRARY, function: "memset", parameters: [{ name: "s", type: "array", "data-type": "dbl" }, numeric("c", "i32"), numeric("n", "uptr")] }));
      b.node("reals", "arr-indicator", { type: { array: "number" } });
      b.wire("integers.result", "call.arg-0-in");
      b.wire("fill.result", "call.arg-1-in");
      b.wire("none.result", "call.arg-2-in");
      b.wire("call.arg-0-out", "reals.value");
    });
    assert.deepEqual((await run(vi, { engine })).reals, [1, 2, 3]);
  });

  test(`${engine}: narrow and negative return values keep their sign, and a call on the UI thread answers the same`, { skip: !ON_LINUX }, async () => {
    for (const thread of ["any", "ui"]) {
      const vi = buildOVI(CAT, (b) => {
        b.node("x", "const", { value: 7, type: "i32" });
        b.node("call", "call-library", { ...configured({ library: C_LIBRARY, function: "abs", "return-type": { type: "numeric", "data-type": "i32" }, parameters: [numeric("x", "i32")] }), thread });
        b.node("negative", "const", { value: -7, type: "i32" });
        b.node("cut", "call-library", { ...configured({ library: C_LIBRARY, function: "htons", "return-type": { type: "numeric", "data-type": "i16" }, parameters: [numeric("x", "u16")] }), thread });
        b.node("port", "const", { value: 0x00ff, type: "u16" });
        b.node("seven", "indicator", { type: "i32" });
        b.node("swapped", "indicator", { type: "i16" });
        b.wire("negative.result", "call.arg-0-in");
        b.wire("port.result", "cut.arg-0-in");
        b.wire("call.return", "seven.value");
        b.wire("cut.return", "swapped.value");
      });
      const shown = await run(vi, { engine });
      assert.deepEqual([shown.seven, shown.swapped], [7, -256], thread);
    }
  });

  for (const [what, path, expected] of [["the library of an absolute path", null, 0], ["an empty path, which calls nothing", "", 0], ["a relative path", "libc.so.6", 7]]) {
    test(`${engine}: Specify path on diagram takes ${what}`, { skip: !ON_LINUX }, async () => {
      const library = path ?? "/lib/x86_64-linux-gnu/libc.so.6";
      const vi = buildOVI(CAT, (b) => {
        b.node("text", "str-const", { value: library });
        b.node("path", "string-to-path", {});
        b.node("x", "const", { value: -7, type: "i32" });
        b.node("call", "call-library", configured({ "specify-path-on-diagram": true, function: "abs", "return-type": { type: "numeric", "data-type": "i32" }, parameters: [numeric("x", "i32")] }));
        b.node("seven", "indicator", { type: "i32" });
        b.node("error", "cluster-indicator", { type: ERROR, style: "error-out" });
        b.wire("text.result", "path.string");
        b.wire("path.path", "call.path-in");
        b.wire("x.result", "call.arg-0-in");
        b.wire("call.return", "seven.value");
        b.wire("call.error-out", "error.value");
      });
      const shown = await run(vi, { engine });
      assert.equal(shown.error.code, expected);
      assert.equal(shown.seven, path === null ? 7 : 0);
    });
  }
}
