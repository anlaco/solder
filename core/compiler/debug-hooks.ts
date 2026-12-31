// The debug hooks (DT-047): after a node, on a structure's border and at a structure's frame.
// Part of compileOVI (compile-ovi.ts): `ovi` is the state of the OVI being compiled, shared by its parts; a part
// calls another's functions through it, when they are called.

import { importIndex } from "./host-imports.ts";
import { panelData } from "./panel-data.ts";
import { ins } from "./instructions.ts";
import { wasmTypeOf } from "./wasm-types.ts";
import type { NodeId } from "../model/graph-shapes.ts";
import type { DataType } from "../model/types.ts";
import type { FunctionBody } from "./compiler-shapes.ts";
import type { OviCompilation } from "./ovi-compilation.ts";
import type { Instruction } from "./wasm-encoder.ts";

/** An output the debugger shows: its port, its type and the local holding its value. */
export interface DebuggedOutput {
  port: string;
  type: DataType;
  local: number;
}

/** What this part gives compileOVI. */
export interface DebugHooks {
  allowDebugging: boolean;
  debugHook(id: NodeId, outputs: DebuggedOutput[], where?: { border?: boolean; frame?: string | null; frameIndex?: number | null }): Instruction[];
  borderHook(id: NodeId, port: string, local: number, clump: FunctionBody): Instruction[];
  frameHook(structure: NodeId, phase: string, frameIndex?: number | null): Instruction[];
}

export function createDebugHooks(ovi: OviCompilation): DebugHooks {
  const { module, instanceKey, g } = ovi;

  // Allow Debugging (VI Properties ▸ Execution), on by default as in LabVIEW (DT-047).
  // The debugger knows a node by its OVI, not by the clone that runs it: one in a clone is not debugged yet (DT-180).
  const allowDebugging = g.vi?.execution?.["allow-debugging"] !== false && !module.clone;

  /**
   * The debug hook after node `id` (DT-047): only while the host has set the
   * debug flag, the value of each output and then the node, which may suspend.
   */
  function debugHook(id: NodeId, outputs: DebuggedOutput[], { border = false, frame = null, frameIndex = null }: { border?: boolean; frame?: string | null; frameIndex?: number | null } = {}): Instruction[] {
    if (!allowDebugging) return [];
    const entry = { vi: instanceKey, nodo: id, outputs: outputs.map(({ port, type }) => ({ port, tipo: type, ...panelData(type) })) };
    const index = module.debugNodes.push({ ...entry, ...(border && { border: true }), ...(frame && { frame }), ...(frameIndex !== null && { frameIndex }) }) - 1;
    const values = outputs.flatMap(({ type, local }, j) => [ins("i32.const", index), ins("i32.const", j), ins("local.get", local), ins("call", importIndex(`valor_${wasmTypeOf(type)}`))]);
    return [ins("i32.const", module.debugFlag), ins("i32.load"), ins("if"), ...values, ins("i32.const", index), ins("call", importIndex("nodo")), ins("drop"), ins("end")];
  }
  /**
   * The debug hook of a border element of a structure —a tunnel, a shift register, the
   * loop's "i"— whose one output `port` is in `local`: it shows its value on the wire that
   * leaves it, but the debugger never stops before it, since it is not a node.
   */
  function borderHook(id: NodeId, port: string, local: number, k: FunctionBody): Instruction[] {
    return debugHook(id, [{ port, type: ovi.contexto(id, k).tOut(0), local }], { border: true });
  }

  /**
   * The debug hook of a structure's frame, where single stepping stops (labview-captures/reports/
   * 2026-10-16-warnings-frame-stops.md §B): `phase` is "start" (before a structure runs), "iteration" (the end of
   * a loop's iteration), "end" (a Case's frame finished), "between" (a Flat Sequence going to its next frame),
   * "frame-end" and "last-frame-end" (a Flat Sequence's frame finished).
   */
  const frameHook = (sid: NodeId, phase: string, frameIndex: number | null = null) => debugHook(sid, [], { frame: phase, frameIndex });

  return { allowDebugging, debugHook, borderHook, frameHook };
}
