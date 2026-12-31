// Programming ▸ Timing: Time Delay (DT-069). Wait (ms) and Wait Until Next ms Multiple are parked by the scheduler
// itself (pool-scheduler.ts), from compile-ovi.ts.

import { ins } from "../instructions.ts";
import { callScheduler } from "../runtime-functions.ts";
import { coercion } from "../wasm-types.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

const MS_PER_SECOND = 1000;

/**
 * Time Delay (DT-069): it waits the wired seconds, or the configured ones when the terminal is unwired; it waits
 * also with an error in, which passes unchanged; 0, a negative number and NaN do not wait (measured,
 * labview-captures/reports/2026-10-29-time-delay.md). Unverified: how LabVIEW rounds a fraction of a millisecond;
 * here it is cut off.
 */
export function timeDelay(node: NodeEmission): Instruction[] {
  const configured = node.nodo.config?.delay ?? node.cat.bloque("time-delay").config?.delay.value;
  const seconds = node.cableada(0) ? [...node.entrada(0), ...coercion(node.tIn(0), "number")] : [ins("f64.const", Number(configured))];
  const milliseconds = node.temporal("f64");
  return [
    ...seconds, ins("f64.const", MS_PER_SECOND), ins("f64.mul"), ins("f64.floor"), ins("local.tee", milliseconds),
    ins("f64.const", 0), ins("local.get", milliseconds), ins("f64.const", 0), ins("f64.gt"), ins("select"),
    callScheduler("wait"), ins("drop"),
    ...node.entrada(1),
  ];
}
