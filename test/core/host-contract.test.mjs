// The host contract (DT-126 §4): every import a module makes names its capability, every module carries the contract's
// version, and a host runs a module only when the versions agree and its imports answer the whole contract or declare
// a capability absent. The JavaScript host's own imports go through `answerContract` at every Run, so every test that
// runs an OVI also checks that host; the Rust host is checked here by its version and the imports it answers natively.

import assert from "node:assert/strict";
import { test } from "node:test";

import { compilar } from "../../core/compiler/compiler.mjs";
import { CAPABILITIES, HOST_CONTRACT_SECTION, HOST_CONTRACT_VERSION, HOST_IMPORTS } from "../../core/compiler/host-imports.mjs";
import { i32 } from "../../core/compiler/linear-memory.mjs";
import { codificar } from "../../core/compiler/wasm-encoder.mjs";
import { answerContract, checkModuleContract, moduleContractVersion } from "../../core/runtime/host-contract.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { loadEngineAddon } from "../../native/solder-io-node/solder-io.mjs";
import { CAT, buildOVI } from "../helpers.mjs";

const ENGINES = ["v8", "wasmtime"];

/** A small OVI: a constant into an indicator. */
function constantOVI() {
  return buildOVI(CAT, (b) => {
    b.node("five", "const", { value: 5 });
    b.node("out", "indicator", { type: "number" });
    b.wire("five.result", "out.value");
  });
}

/** Answers for every import of the contract but those of the capabilities in `except`, each doing nothing. */
function answersForTheContract(except = []) {
  const answers = {};
  for (const { modulo, nombre, capability } of HOST_IMPORTS) {
    if (!except.includes(capability)) (answers[modulo] ??= {})[nombre] = () => 0;
  }
  return answers;
}

const importNamed = (name) => HOST_IMPORTS.find((hostImport) => hostImport.nombre === name);

test("every import names a known capability, every capability has an import, and no import is named twice", () => {
  for (const { modulo, nombre, capability } of HOST_IMPORTS) assert.ok(capability in CAPABILITIES, `${modulo}.${nombre}: "${capability}"`);
  for (const capability of Object.keys(CAPABILITIES)) assert.ok(HOST_IMPORTS.some((hostImport) => hostImport.capability === capability), capability);
  const names = HOST_IMPORTS.map(({ modulo, nombre }) => `${modulo}.${nombre}`);
  assert.equal(new Set(names).size, names.length);
});

test("a compiled module carries the contract's version in its custom section, and stays a valid module", () => {
  const compiled = compilar(constantOVI().g, CAT);
  assert.ok(!compiled.errores, JSON.stringify(compiled.errores));
  assert.equal(moduleContractVersion(compiled.bytes), HOST_CONTRACT_VERSION);
  assert.ok(WebAssembly.validate(compiled.bytes));
  assert.deepEqual(WebAssembly.Module.customSections(new WebAssembly.Module(compiled.bytes), HOST_CONTRACT_SECTION).map((section) => [...new Uint8Array(section)]), [[...i32(HOST_CONTRACT_VERSION)]]);
});

for (const engine of ENGINES) {
  test(`${engine}: a Run refuses a module of another contract, or of none, before it starts`, async () => {
    const ovi = constantOVI();
    const compiled = compilar(ovi.g, CAT);
    const withSections = (seccionesPropias) => ({ ...compiled, bytes: codificar({ ...compiled.modulo, seccionesPropias }) });
    const otherVersion = withSections([{ nombre: HOST_CONTRACT_SECTION, bytes: i32(HOST_CONTRACT_VERSION + 1) }]);
    await assert.rejects(ejecutar(otherVersion, {}, { engine }), new RegExp(`compiled for host contract ${HOST_CONTRACT_VERSION + 1}`));
    await assert.rejects(ejecutar(withSections([]), {}, { engine }), /carries no host contract/);
    const written = await ejecutar(compiled, {}, { engine });
    assert.equal(written[ovi.id.out], 5, "and runs the module of its own contract");
  });
}

test("checkModuleContract finds the version among other custom sections", () => {
  const compiled = compilar(constantOVI().g, CAT);
  const other = { nombre: "another.section", bytes: new Uint8Array([1, 2, 3]) };
  const bytes = codificar({ ...compiled.modulo, seccionesPropias: [other, ...compiled.modulo.seccionesPropias] });
  assert.doesNotThrow(() => checkModuleContract(bytes));
});

test("answerContract takes a host that answers the whole contract, and gives back every import", () => {
  const complete = answerContract(answersForTheContract());
  for (const { modulo, nombre } of HOST_IMPORTS) assert.equal(typeof complete[modulo][nombre], "function", `${modulo}.${nombre}`);
});

test("answerContract names an import the host forgot, and its capability", () => {
  const answers = answersForTheContract();
  delete answers.io.file_request;
  assert.throws(() => answerContract(answers), /does not answer io\.file_request \(files and their dialogs\) and does not declare "files" absent/);
});

test("a capability declared absent is answered by a function that stops the Run with the reason", () => {
  const complete = answerContract(answersForTheContract(["instruments"]), { absent: ["instruments"] });
  const visaRequest = importNamed("visa_request");
  assert.throws(() => complete[visaRequest.modulo].visa_request(), /This target has no VISA instrument I\/O: io\.visa_request cannot run here/);
});

test("answerContract refuses an import of a capability declared absent, an import outside the contract and an unknown capability", () => {
  assert.throws(() => answerContract(answersForTheContract(), { absent: ["instruments"] }), /answers io\.visa_request but declares "instruments" absent/);
  const answers = answersForTheContract();
  answers.io.visa_requset = () => 0;
  assert.throws(() => answerContract(answers), /io\.visa_requset, which is not in the host contract/);
  assert.throws(() => answerContract(answersForTheContract(), { absent: ["teleport"] }), /There is no capability "teleport"/);
});

test("the Rust host answers the same contract's version, and every import it answers natively is in the contract", () => {
  const addon = loadEngineAddon();
  assert.equal(addon.engineHostContract(), HOST_CONTRACT_VERSION);
  const names = new Set(HOST_IMPORTS.map(({ modulo, nombre }) => `${modulo}.${nombre}`));
  for (const nativeImport of addon.engineNativeImports()) assert.ok(names.has(nativeImport), nativeImport);
});
