// Instrument I/O ▸ VISA (DT-066, DT-128): each function is computed inside the module by the runtime library
// (native/solder-library/src/visa.rs), which asks the host only for the I/O through the node's request record; the clump
// parks on `io.visa_request` while the host talks to the instrument (core/runtime/instrument-io.mjs).

import { ERROR, VISA_RESOURCE_LAYOUT } from "../../model/types.mjs";
import { i32Const, ins } from "../instructions.mjs";
import { clusterLayout } from "../wasm-types.mjs";
import { runRequestSteps } from "./request-steps.mjs";

/** A VISA function's request record: native/solder-library/src/visa_record.rs `RECORD_BYTES`. */
export const VISA_RECORD_BYTES = 64;

/**
 * A VISA function (DT-066): `inputs` are the indices of what goes to the library before the error in (the resource
 * name and the function's own value), then the error in. Its outputs get places of their own, which the library and
 * the host write, and they are left on the stack in the catalog's order: resource name out, read buffer, return count,
 * error out.
 */
export function visaFunction(node, name, inputs, { resourceOut, buffer, count }) {
  const places = {
    resourceOut: resourceOut ? node.bufer(clusterLayout(VISA_RESOURCE_LAYOUT).tam) : null,
    buffer: buffer ? node.celda() : null,
    count: count ? node.bufer(4) : null,
    errorOut: node.bufer(clusterLayout(ERROR).tam),
  };
  const errorIn = node.cat.puertos(node.nodo).in.findIndex((port) => port.name === "error-in");
  const addresses = [places.resourceOut, places.buffer, places.count, places.errorOut].filter((place) => place !== null);
  const outputs = [
    ...(resourceOut ? [i32Const(places.resourceOut)] : []),
    ...(buffer ? [i32Const(places.buffer)] : []),
    ...(count ? [i32Const(places.count), ins("i32.load")] : []),
    i32Const(places.errorOut),
  ];
  const steps = runRequestSteps(node, {
    prefix: `visa_${name}`,
    importName: "visa_request",
    record: node.bufer(VISA_RECORD_BYTES),
    beginArguments: [...inputs.flatMap((index) => node.entrada(index)), ...node.entrada(errorIn), ...addresses.map(i32Const), i32Const(node.chainIndex)],
  });
  return [...steps, ...outputs];
}
