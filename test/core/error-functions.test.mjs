// The error functions (DT-159) against what LabVIEW 2026 Q3 for Linux gave (test/fixtures/errors/error-functions.json, measured on
// 2026-12-25; a * stands for a text of NI's, which Solder has written anew), and the dialogs of the two handlers.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.ts";
import { tipos } from "../../core/model/graph.ts";
import { ERROR } from "../../core/model/types.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const CASES = JSON.parse(readFileSync(new URL("../fixtures/errors/error-functions.json", import.meta.url), "utf8"));
const ERRORS = { array: ERROR };
const cluster = ([status, code, source]) => ({ status, code, source });
const CLEAN = [false, 0, ""];

const INDICATORS = { boolean: "bool-indicator", i32: "indicator", string: "str-indicator", error: "cluster-indicator" };
const CONTROLS = { boolean: "bool-control", string: "str-control", error: "cluster-control" };
const typeOf = (type) => (type === "error" ? ERROR : type);
const controlOf = (type) => (typeof type === "object" ? "arr-control" : (CONTROLS[type] ?? "control"));

/** A function of `block` with a control on each input of `inputs`, `{ port: type }`, and an indicator on each output of `outputs`: what runs it on values. */
function runnerOf(block, inputs, outputs, config) {
  const { g, id } = buildOVI(CAT, (b) => {
    b.node("node", block, config);
    for (const [port, type] of Object.entries(inputs)) {
      b.node(`in ${port}`, controlOf(type), { type: typeOf(type) });
      b.wire(`in ${port}.result`, `node.${port}`);
    }
    for (const [port, type] of Object.entries(outputs)) {
      b.node(`out ${port}`, INDICATORS[type], { type: typeOf(type) });
      b.wire(`node.${port}`, `out ${port}.value`);
    }
  });
  const compiled = compilar(g, CAT, { name: "Top.ovi" });
  assert.equal(compiled.errores, undefined, JSON.stringify(compiled.errores));
  return async (values, options = {}) => {
    const written = await ejecutar(compiled, Object.fromEntries(Object.entries(values).map(([port, value]) => [id[`in ${port}`], value])), options);
    return Object.fromEntries(Object.keys(outputs).map((port) => [port, written[id[`out ${port}`]]]));
  };
}

const HANDLER_OUTPUTS = { "is-error": "boolean", "code-out": "i32", "source-out": "string", message: "string", "error-out": "error" };
const DIALOG_TYPE = { enum: ["no dialog", "OK message", "continue or stop message", "OK message + warnings", "continue/stop + warnings"] };
const generalHandler = () => runnerOf("general-error-handler", {
  "user-descriptions": { array: "string" }, "user-codes": { array: "i32" }, "error-code": "i32", "error-source": "string", "dialog-type": DIALOG_TYPE,
  "error-in": "error", "exception-action": { enum: ["no exception", "cancel error on match", "set error on match"] }, "exception-code": "i32", "exception-source": "string",
}, HANDLER_OUTPUTS);

const asPattern = (text) => new RegExp(`^${text.split("*").map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[^]+")}$`);

test("the General Error Handler decides its error, its exceptions and its message as LabVIEW's", async () => {
  const run = generalHandler();
  for (const { title, in: given, out } of CASES.generalErrorHandler) {
    const result = await run({
      "user-descriptions": given.userDescriptions, "user-codes": given.userCodes, "error-code": given.code, "error-source": given.source, "dialog-type": given.dialogType,
      "error-in": cluster(given.errorIn), "exception-action": given.action, "exception-code": given.exceptionCode, "exception-source": given.exceptionSource,
    });
    assert.deepEqual([result["is-error"], result["code-out"], result["source-out"], result["error-out"]], [out.isError, out.code, out.source, cluster(out.error)], title);
    assert.match(result.message, asPattern(out.message), title);
  }
});

test("each type of dialog shows errors, or warnings too, with Stop or without, and a warning it leaves out is no error in the message", async () => {
  const shown = [];
  const alDialogoError = async ({ status, conStop, conEnlace, mensaje }) => { shown.push([status, conStop, conEnlace, mensaje.split(" occurred")[0]]); return "ok"; };
  const defaults = { "user-descriptions": ["mine"], "user-codes": [9999], "error-code": 0, "error-source": "", "exception-action": 0, "exception-code": 0, "exception-source": "" };
  const run = generalHandler();
  const dialogs = async (type, errorIn) => {
    shown.length = 0;
    const { message } = await run({ ...defaults, "dialog-type": type, "error-in": cluster(errorIn) }, { alDialogoError });
    return [...shown, message.split(" occurred")[0]];
  };
  const error = [true, 7, "here"];
  const warning = [false, 7, "here"];
  assert.deepEqual(await dialogs(0, error), ["Error 7"]);
  assert.deepEqual(await dialogs(1, error), [[true, false, true, "Error 7"], "Error 7"]);
  assert.deepEqual(await dialogs(2, error), [[true, true, true, "Error 7"], "Error 7"]);
  assert.deepEqual(await dialogs(0, warning), ["Warning 7"]);
  assert.deepEqual(await dialogs(1, warning), ["No Error"]);
  assert.deepEqual(await dialogs(2, warning), ["No Error"]);
  assert.deepEqual(await dialogs(3, warning), [[false, false, false, "Warning 7"], "Warning 7"], "no link for a warning");
  assert.deepEqual(await dialogs(4, warning), [[false, true, false, "Warning 7"], "Warning 7"]);
  assert.deepEqual(await dialogs(1, [true, 9999, ""]), [[true, false, false, "Error 9999"], "Error 9999"], "nor for a code of the user's");
  for (const type of [1, 2, 3, 4]) assert.deepEqual(await dialogs(type, CLEAN), ["No Error"]);
  const given = { ...defaults, "error-in": cluster(error) };
  await assert.rejects(run({ ...given, "dialog-type": 2 }, { alDialogoError: async () => "parar" }), (ended) => ended.abortado, "Stop ends the Run");
});

test("Find First Error, Clear Errors and Error Cluster From Error Code give what LabVIEW gives", async () => {
  const find = runnerOf("find-first-error", { "error-codes": { array: "i32" }, "error-in": "error", "source-messages": "string" }, { "is-error": "boolean", "error-out": "error" });
  for (const { title, in: [codes, errorIn, messages], error } of CASES.findFirstError) {
    assert.deepEqual(await find({ "error-codes": codes, "error-in": cluster(errorIn), "source-messages": messages }), { "is-error": error[0], "error-out": cluster(error) }, title);
  }
  const clear = runnerOf("clear-errors", { "specific-code": "i32", "error-in": "error" }, { cleared: "boolean", "error-out": "error" });
  for (const { title, in: [errorIn, code], error, cleared } of CASES.clearErrors) {
    assert.deepEqual(await clear({ "specific-code": code, "error-in": cluster(errorIn) }), { cleared, "error-out": cluster(error) }, title);
  }
  const fromCode = runnerOf("error-cluster-from-error-code", { "is-warning": "boolean", "show-call-chain": "boolean", code: "i32", message: "string", "error-in": "error" }, { "error-out": "error" });
  for (const { title, in: [isWarning, showsChain, code, message, errorIn], error } of CASES.fromCode) {
    assert.deepEqual((await fromCode({ "is-warning": isWarning, "show-call-chain": showsChain, code, message, "error-in": cluster(errorIn) }))["error-out"], cluster(error), title);
  }
});

test("Merge Errors goes over arrays of errors, and with one of them and no error keeps no source", async () => {
  const merge = runnerOf("merge-errors", { "error-in-0": ERRORS, "error-in-1": "error" }, { "error-out": "error" });
  for (const { title, in: [errors, second], error } of CASES.mergeErrors) {
    assert.deepEqual((await merge({ "error-in-0": errors.map(cluster), "error-in-1": cluster(second) }))["error-out"], cluster(error), title);
  }
  const scalars = runnerOf("merge-errors", { "error-in-0": "error", "error-in-1": "error" }, { "error-out": "error" });
  assert.deepEqual((await scalars({ "error-in-0": cluster([false, 0, "kept"]), "error-in-1": cluster(CLEAN) }))["error-out"], cluster([false, 0, "kept"]));
});

test("an Error Ring gives its code with the place, the call chain and the description written with its inputs", async () => {
  const ring = async (config, inputs = {}, values = {}) => (await runnerOf("error-ring", inputs, { "error-out": "error" }, config)(values))["error-out"];
  assert.deepEqual(await ring({}), cluster(CLEAN));
  assert.deepEqual(await ring({ code: 7 }), cluster([true, 7, "Top.ovi<APPEND>\n\n<b>Complete call chain:</b>\n     Top.ovi"]));
  assert.deepEqual(await ring({ code: 7, "call-chain": false }), cluster([true, 7, ""]));
  assert.deepEqual(await ring({ code: 5000, description: "mine" }), cluster([true, 5000, "Top.ovi<ERR>\nmine\n\n\n<b>Complete call chain:</b>\n     Top.ovi"]));
  assert.deepEqual(await ring({ code: 5000, description: "mine", warning: true, "call-chain": false }), cluster([false, 5000, "<err>mine"]));
  const written = await ring({ code: 5000, description: "a %.2f b %% c %x %s", "call-chain": false }, { "parameter-0": "number", "parameter-1": "i32", "parameter-2": "string" }, { "parameter-0": 3.14159, "parameter-1": 255, "parameter-2": "z" });
  assert.equal(written.source, "<err>a 3.14 b % c FF z");
  const wrong = buildOVI(CAT, (b) => b.node("ring", "error-ring", { code: 5000, description: "%q" }));
  assert.match(compilar(wrong.g, CAT).errores[0].motivo, /"%q"/);
  const unwired = buildOVI(CAT, (b) => b.node("ring", "error-ring", { code: 5000, description: "%s" }));
  assert.ok(compilar(unwired.g, CAT).errores?.length, "its inputs are required");
  assert.ok(tipos(unwired.g, CAT));
});
