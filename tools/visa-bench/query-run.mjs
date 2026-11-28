// Runs an OVI of Open → Write → Read 100 → Close through Solder's compiler, runtime and own VISA against the bench's
// strict instrument, for each resource and query. Usage: node tools/visa-bench/query-run.mjs <host>

import { compilar } from "../../core/compiler/compiler.mjs";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { ERROR } from "../../core/model/types.mjs";
import { loadSolderIo } from "../../native/solder-io-node/solder-io.mjs";
import { CAT, buildOVI } from "../../test/helpers.mjs";
import { QUERIES, describeQuery, resourcesOf } from "./queries.mjs";

const READ_BYTE_COUNT = 100;

/** The OVI of one query; every error out is shown, so that no automatic error dialog stops the Run. */
const queryOvi = (resource, query) =>
  buildOVI(CAT, (builder) => {
    builder.node("name", "visa-resource-constant", { value: resource });
    builder.node("open", "visa-open");
    builder.node("query", "str-const", { value: query });
    builder.node("write", "visa-write");
    builder.node("count", "const", { value: READ_BYTE_COUNT, type: "u32" });
    builder.node("read", "visa-read");
    builder.node("close", "visa-close");
    builder.node("buffer", "str-indicator");
    for (const errorName of ["writeError", "readError", "closeError"]) {
      builder.node(errorName, "cluster-indicator", { type: ERROR, style: "error-out" });
    }
    builder.wire("name.result", "open.resource");
    builder.wire("open.resource-out", "write.resource");
    builder.wire("query.result", "write.write-buffer");
    builder.wire("open.error-out", "write.error-in");
    builder.wire("write.resource-out", "read.resource");
    builder.wire("count.result", "read.byte-count");
    builder.wire("write.error-out", "read.error-in");
    builder.wire("read.resource-out", "close.resource");
    builder.wire("read.error-out", "close.error-in");
    builder.wire("read.read-buffer", "buffer.value");
    builder.wire("write.error-out", "writeError.value");
    builder.wire("read.error-out", "readError.value");
    builder.wire("close.error-out", "closeError.value");
  });

const statusOf = (error) => (error?.code ? String(error.code) : "0");

async function runQuery(io, resource, query) {
  const ovi = queryOvi(resource, query);
  const started = Date.now();
  const outputsById = await ejecutar(compilar(ovi.g, CAT), {}, { io });
  const output = (name) => outputsById[ovi.id[name]];
  return describeQuery({
    resource, query, elapsedMs: Date.now() - started,
    writeStatus: statusOf(output("writeError")), readStatus: statusOf(output("readError")),
    reply: output("buffer"), closeStatus: statusOf(output("closeError")),
  });
}

const host = process.argv[2];
if (!host) throw new Error("usage: node tools/visa-bench/query-run.mjs <host>");
const io = loadSolderIo();
for (const resource of resourcesOf(host)) {
  for (const query of QUERIES) console.log(await runQuery(io, resource, query));
}
