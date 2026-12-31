// One function of LabVIEW's results (test/fixtures/measured/labview-results.json) against Solder: the function with a control on each input and an indicator on each
// output, of the types LabVIEW gave them, run with the same inputs.

import { compilar } from "../../core/compiler/compiler.ts";
import { ejecutar } from "../../core/runtime/runtime.mjs";
import { conectar, crearNodo, fijarConfig, nuevo } from "../../core/model/graph.ts";
import type { Catalog } from "../../core/model/catalog-shapes.ts";
import type { NodeId } from "../../core/model/graph-shapes.ts";
import type { DataType } from "../../core/model/types.ts";

type Written = number | string | boolean;

/** A function run in LabVIEW with one type of numbers; `broken` when LabVIEW does not run it with that type. */
export interface ResultEntry {
  function: string;
  /** Solder's block for it. */
  block: string;
  type: string | null;
  inputs: string[];
  outputs: string[];
  types: Record<string, DataType & string>;
  cases?: Written[][];
  broken?: boolean;
}

const WIDE = new Set(["i64", "u64"]);
const SPECIAL = new Map<Written, number>([["NaN", NaN], ["Inf", Infinity], ["-Inf", -Infinity], ["-0", -0]]);

/** A value of the file as Solder's runtime takes and gives it. */
function valueOf(written: Written, type: string): unknown {
  if (type === "string" || type === "boolean") return written;
  return WIDE.has(type) ? BigInt(written) : SPECIAL.get(written) ?? Number(written);
}

const shown = (value: unknown): string => (typeof value === "string" ? JSON.stringify(value) : Object.is(value, -0) ? "-0" : String(value));

const BLOCKS: Record<string, [string, string]> = { boolean: ["bool-control", "bool-indicator"], string: ["str-control", "str-indicator"] };

/** What is different, a line for each case. */
export async function compareEntry(entry: ResultEntry, catalog: Catalog): Promise<string[]> {
  let graph = nuevo();
  const place = (block: string, type?: string): NodeId => {
    const created = crearNodo(graph, catalog, block, 0, 0);
    graph = type === undefined ? created.g : fijarConfig(created.g, created.id, { type: type as DataType, value: WIDE.has(type) ? 0n : 0 });
    return created.id;
  };
  const node = place(entry.block);
  const terminal = (port: string, side: 0 | 1): NodeId => {
    const type = entry.types[port], blocks = BLOCKS[type];
    return blocks ? place(blocks[side]) : place(side === 0 ? "control" : "indicator", type);
  };
  const controls = entry.inputs.map((port) => {
    const id = terminal(port, 0);
    graph = conectar(graph, catalog, { nodo: id, puerto: "result", dir: "out" }, { nodo: node, puerto: port, dir: "in" }).g;
    return id;
  });
  const indicators = entry.outputs.map((port) => {
    const id = terminal(port, 1);
    graph = conectar(graph, catalog, { nodo: node, puerto: port, dir: "out" }, { nodo: id, puerto: "value", dir: "in" }).g;
    return id;
  });
  const compiled = compilar(graph, catalog, { name: entry.function });
  const refusal = "errores" in compiled && compiled.errores ? compiled.errores[0].motivo : undefined;
  if (entry.broken) return refusal ? [] : ["LabVIEW does not run it with this type, and Solder does"];
  if (refusal) return [`Solder does not run it: ${refusal}`];
  const differences: string[] = [];
  for (const row of entry.cases!) {
    const inputs = entry.inputs.map((port, index) => valueOf(row[index], entry.types[port]));
    const written = (await ejecutar(compiled, Object.fromEntries(controls.map((id, index) => [id, inputs[index]])))) as Record<string, unknown>;
    const expected = entry.outputs.map((port, index) => valueOf(row[entry.inputs.length + index], entry.types[port]));
    const given = indicators.map((id) => written[id]);
    if (expected.some((value, index) => !Object.is(value, given[index]))) differences.push(`${entry.inputs.map((port, index) => `${port}=${shown(inputs[index])}`).join(" ")}: LabVIEW ${expected.map(shown).join(", ")}; Solder ${given.map(shown).join(", ")}`);
  }
  return differences;
}
