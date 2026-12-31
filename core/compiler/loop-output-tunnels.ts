// A loop's output tunnels (DT-119), as LabVIEW 2026 Q3 runs them (labview-captures/reports/2026-12-03-tunnel-modes-run.md,
// local evidence never committed): Last Value gives the value of the last iteration; Indexing gathers one element per
// iteration; Concatenating joins the arrays of every iteration into one of as many dimensions (1D after 1D, the rows of
// 2D after 2D, the shorter rows padded with the default: R1–R3). Conditional, on any of the three, takes an iteration's
// value only when its condition is true (R5–R8); Last Value never taken gives the type's default (R7).
//
// Part of the loops of loop-structures.ts: `prepare` before the loop, `reset` at each entry, `store` at the end of each
// iteration and `finish` after the loop.

import { callMemory } from "./runtime-functions.ts";
import { NULL_HANDLE, arrayElement, copyRow, copyValue, isByReference, reserveArrayAt, storeElement, dimensionSize } from "./memory-ops.ts";
import { constantOf } from "./constants.ts";
import { gatherRowsInto2dArray } from "./array-rows.ts";
import { esArray, esCluster, dimensionsOf } from "../model/types.ts";
import { TUNNEL_MODES, tunnelModeOf } from "../model/loop-tunnels.ts";
import { ins } from "./instructions.ts";
import { arrayTypeOf, clusterLayout, valueTypeOf } from "./wasm-types.ts";
import type { NodeId } from "../model/graph-shapes.ts";
import type { TunnelMode } from "../model/loop-tunnels.ts";
import type { DataType } from "../model/types.ts";
import type { FunctionBody, Reserve, Temporal } from "./compiler-shapes.ts";
import type { NodeContext, NodeEmissionPart } from "./node-emission.ts";
import type { Instruction } from "./wasm-encoder.ts";

/** What the output tunnels need of the compiler. */
export interface OutputTunnelTools {
  contexto: NodeEmissionPart["contexto"];
  nuevaCelda(): number;
  bufer: Reserve;
}

/** The array a gathering tunnel fills: its cell, the local of its count, and its elements' type. */
interface Gathered {
  cell: number;
  count: number;
  element: DataType;
}

/** What the loop keeps for one output tunnel (see prepare). */
export interface OutputTunnel {
  id: NodeId;
  mode: TunnelMode;
  conditional: boolean;
  l: number;
  /** A conditional Last Value's own place, for a value kept by reference. */
  place?: number | null;
  gathered?: Gathered;
}

/** The four steps of a loop's output tunnels. */
export interface OutputTunnels {
  prepare(id: NodeId, k: FunctionBody, L: Temporal): OutputTunnel;
  reset(tunnel: OutputTunnel, k: FunctionBody): Instruction[];
  store(tunnel: OutputTunnel, k: FunctionBody, L: Temporal): Instruction[];
  finish(tunnel: OutputTunnel, k: FunctionBody, L: Temporal): Instruction[];
}

/** The input ports of an output tunnel, in order: the value from inside, and the condition when it is conditional. */
const [VALUE_INPUT, CONDITION_INPUT] = [0, 1];

const get = (local: number) => ins("local.get", local);

/** The four steps of the output tunnels of a loop, with the compiler's `contexto`, `nuevaCelda` and `bufer`. */
export function createOutputTunnels(tools: OutputTunnelTools): OutputTunnels {
  return {
    prepare: (id, k, L) => prepare(tools, id, k, L),
    reset: (tunnel, k) => reset(tools, tunnel, k),
    store: (tunnel, k, L) => store(tools, tunnel, k, L),
    finish: (tunnel, k, L) => finish(tools, tunnel, k, L),
  };
}

/** What the loop keeps for the output tunnel `id`: its local `l`, and the array it fills when it gathers. */
function prepare({ contexto, nuevaCelda, bufer }: OutputTunnelTools, id: NodeId, k: FunctionBody, L: Temporal): OutputTunnel {
  const node = contexto(id, k).n;
  const inside = contexto(id, k).tIn(VALUE_INPUT);
  const tunnel: OutputTunnel = { id, mode: tunnelModeOf(node), conditional: !!node.config?.conditional, l: L(valueTypeOf(contexto(id, k).tOut(0))) };
  if (tunnel.mode === TUNNEL_MODES.lastValue) {
    // A value kept by reference is copied into a place of the tunnel's own when its iteration is taken: the iterations
    // after it rewrite their buffers.
    const place = tunnel.conditional && isByReference(inside) ? (esCluster(inside) ? bufer(clusterLayout(inside).tam) : nuevaCelda()) : null;
    return { ...tunnel, place };
  }
  return { ...tunnel, gathered: { cell: nuevaCelda(), count: L("i32"), element: gatheredElement(tunnel.mode, inside) } };
}

/** The type of the elements a gathering tunnel collects: one per iteration, one per array element, or one per row. */
function gatheredElement(mode: TunnelMode, inside: DataType): DataType {
  if (mode === TUNNEL_MODES.indexing) return inside;
  if (!esArray(inside)) throw new Error("A concatenating tunnel needs an array inside the loop (DT-119).");
  if (dimensionsOf(inside) > 2) throw new Error("A concatenating tunnel of more than two dimensions: not yet (DT-044).");
  return dimensionsOf(inside) === 1 ? inside.array : { array: inside.array };
}

/** At each entry into the loop: the default value, or an empty array to fill. */
function reset({ contexto }: OutputTunnelTools, tunnel: OutputTunnel, k: FunctionBody): Instruction[] {
  if (!tunnel.gathered) return [...constantOf(contexto(tunnel.id, k).tOut(0), 0), ins("local.set", tunnel.l)];
  const { cell, count, element } = tunnel.gathered;
  const el = arrayElement(element);
  return [ins("i32.const", 0), ins("local.set", count), ins("i32.const", cell), ins("i32.const", 0), ins("i32.const", el.tam), ins("i32.const", el.ref ? 1 : 0), callMemory("nuevo_array"), ins("drop")];
}

/** At the end of each iteration: the value is taken, if the condition, when there is one, is true. */
function store({ contexto }: OutputTunnelTools, tunnel: OutputTunnel, k: FunctionBody, L: Temporal): Instruction[] {
  const x = contexto(tunnel.id, k);
  const take = takeValue(tunnel, x, L);
  return tunnel.conditional ? [...x.entrada(CONDITION_INPUT), ins("if"), ...take, ins("end")] : take;
}

function takeValue(tunnel: OutputTunnel, x: NodeContext, L: Temporal): Instruction[] {
  if (tunnel.place) return [...copyValue(x.tIn(VALUE_INPUT), x.entrada(VALUE_INPUT), tunnel.place, L), ins("i32.const", tunnel.place), ins("local.set", tunnel.l)];
  if (!tunnel.gathered) return [...x.entrada(VALUE_INPUT), ins("local.set", tunnel.l)];
  if (tunnel.mode === TUNNEL_MODES.indexing) return appendElement(tunnel.gathered, x.entrada(VALUE_INPUT), L);
  return dimensionsOf(x.tIn(VALUE_INPUT)) === 1 ? appendArray(tunnel.gathered, x, L) : appendRows(tunnel.gathered, x, L);
}

/** Grows the gathered array by one and leaves in the local returned where its new last element starts. */
function growByOne({ cell, count, element }: Gathered, L: Temporal): { code: Instruction[]; slot: number } {
  const el = arrayElement(element);
  const [data, slot] = [L("i32"), L("i32")];
  const code = [
    ins("i32.const", cell), get(count), ins("i32.const", 1), ins("i32.add"), ins("i32.const", el.tam), ins("i32.const", el.ref ? 1 : 0), callMemory("nuevo_array"), ins("local.set", data),
    get(data), get(count), ins("i32.const", el.tam), ins("i32.mul"), ins("i32.add"), ins("local.set", slot),
    get(count), ins("i32.const", 1), ins("i32.add"), ins("local.set", count),
  ];
  return { code, slot };
}

/** Indexing: the iteration's value as one more element. */
function appendElement(gathered: Gathered, value: Instruction[], L: Temporal): Instruction[] {
  const { code, slot } = growByOne(gathered, L);
  return [...code, ...storeElement(gathered.element, [get(slot)], value, L)];
}

/** Concatenating a 1D array: its elements after those gathered (R1, R2). */
function appendArray({ cell, count, element }: Gathered, x: NodeContext, L: Temporal): Instruction[] {
  const el = arrayElement(element);
  const [handle, length, source, data] = [L("i32"), L("i32"), L("i32"), L("i32")];
  const target = L("i32");
  return [
    ...x.entrada(VALUE_INPUT), ins("local.tee", handle), callMemory("longitud"), ins("local.set", length), get(handle), callMemory("datos8"), ins("local.set", source),
    ins("i32.const", cell), get(count), get(length), ins("i32.add"), ins("i32.const", el.tam), ins("i32.const", el.ref ? 1 : 0), callMemory("nuevo_array"), ins("local.set", data),
    get(data), get(count), ins("i32.const", el.tam), ins("i32.mul"), ins("i32.add"), ins("local.set", target),
    ...copyRow(element, source, length, target, length, NULL_HANDLE, L),
    get(count), get(length), ins("i32.add"), ins("local.set", count),
  ];
}

/** Concatenating a 2D array: each of its rows as one more gathered row, packed into 2D when the loop ends (R3). */
function appendRows(gathered: Gathered, x: NodeContext, L: Temporal): Instruction[] {
  const rowArray = arrayTypeOf(gathered.element);
  const rowElement = rowArray.array;
  const el = arrayElement(rowElement);
  const [handle, rows, columns, source, row] = [L("i32"), L("i32"), L("i32"), L("i32"), L("i32")];
  const { code: grow, slot } = growByOne(gathered, L);
  const target = L("i32");
  return [
    ...x.entrada(VALUE_INPUT), ins("local.set", handle),
    ...dimensionSize(handle, 0, L), ins("local.set", rows), ...dimensionSize(handle, 1, L), ins("local.set", columns),
    get(handle), callMemory("datos8"), ins("local.set", source),
    ins("i32.const", 0), ins("local.set", row), ins("block"), ins("loop"), get(row), get(rows), ins("i32.ge_s"), ins("br_if", 1),
    ...grow, ...reserveArrayAt(rowArray, [get(slot)], [columns], L), ins("local.set", target),
    ...copyRow(rowElement, source, columns, target, columns, NULL_HANDLE, L),
    get(source), get(columns), ins("i32.const", el.tam), ins("i32.mul"), ins("i32.add"), ins("local.set", source),
    get(row), ins("i32.const", 1), ins("i32.add"), ins("local.set", row), ins("br", 0), ins("end"), ins("end"),
  ];
}

/** After the loop: what comes out. Gathered rows make one 2D block, not an array of arrays (DT-044). */
function finish({ contexto, nuevaCelda }: OutputTunnelTools, tunnel: OutputTunnel, k: FunctionBody, L: Temporal): Instruction[] {
  if (!tunnel.gathered) return [];
  const { cell, element } = tunnel.gathered;
  if (!esArray(element)) return [ins("i32.const", cell), ins("local.set", tunnel.l)];
  const packed = nuevaCelda();
  return [...gatherRowsInto2dArray(arrayTypeOf(contexto(tunnel.id, k).tOut(0)), cell, packed, L), ins("i32.const", packed), ins("local.set", tunnel.l)];
}
