// The Global Variable (DT-116): a node that reads or writes one item of a global, whose value lives in the engine's
// store of globals and not in this Run's memory. The module flattens the value into a string block (flat-values.ts)
// and imports three functions that move those bytes: `global_read`, `global_write` and `global_init`. Each item the
// module uses has a cell where the runtime writes the item's slot in the store when the Run starts (`globalItems`).
// Part of compileOVI (compile-ovi.ts): `ovi` is the state of the OVI being compiled, shared by its parts.

import { globalVariableProblems, itemObject, writesItsItem } from "../model/global-variable.ts";
import { esCluster } from "../model/types.ts";
import { importIndex } from "./host-imports.ts";
import { ins } from "./instructions.ts";
import { isByReference } from "./memory-ops.ts";
import { defaultValueCode } from "./subovi-calls.ts";
import { flattenInto, isFlattenable, unflattenFrom } from "./flat-values.ts";
import { clusterLayout } from "./wasm-types.ts";
import { isLoadedOvi } from "../model/polymorphic.ts";
import type { Catalog, LoadedOvi } from "../model/catalog-shapes.ts";
import type { DiagramNode, Graph } from "../model/graph-shapes.ts";
import type { DataType } from "../model/types.ts";
import type { CompileError, ModuleState, NodeEmission } from "./compiler-shapes.ts";
import type { OviCompilation } from "./ovi-compilation.ts";
import type { Instruction } from "./wasm-encoder.ts";

/** What createGlobalVariables adds to the OVI being compiled. */
export interface GlobalVariables {
  emitGlobalVariable(node: NodeEmission): Instruction[];
}

/** What `global_read` answers when the store holds no value for the item yet: the module then gives it the default. */
export const GLOBAL_ABSENT = 1;

/** A slot's cell holds an I32, the item's slot in the store. */
const SLOT_CELL_BYTES = 4;

/** A node's configured text setting (its global's path, its item), or undefined when it has none. */
const textSetting = (node: DiagramNode, name: "global" | "item"): string | undefined => {
  const value = node.config?.[name];
  return typeof value === "string" ? value : undefined;
};

/** What breaks OVI `g` because of its global nodes (DT-116 §8), as the compiler's errors. */
export function globalVariableErrors(g: Graph, cat: Catalog): CompileError[] {
  const problems = globalVariableProblems(g, {
    globalOf: (node) => {
      const found = cat.findGlobal?.(textSetting(node, "global"));
      return isLoadedOvi(found) ? found : null;
    },
    isWired: (node) => g.cables.some((wire) => wire.de.nodo === node.id || wire.a.nodo === node.id),
  });
  return problems.map((problem) => ({ nodo: problem.node, motivo: problem.text }));
}

/**
 * The name of an item in the store of globals: its global's key, its label and its type. An open front panel of the
 * global finds its items' slots by the same names (editor/src/window/global-panel-store.mjs).
 */
export const globalItemSignature = (globalKey: string, item: string, type: DataType): string => JSON.stringify([globalKey, item, type]);

/**
 * The cell of the item `item` of the global `globalKey`, of type `type`, shared by every node of the module that uses
 * it. The type is part of the item's identity in the store, so a Run compiled against an older layout of the global
 * never reads bytes laid out for another type.
 */
function slotCellOf(module: ModuleState, globalKey: string, item: string, type: DataType): number {
  const signature = globalItemSignature(globalKey, item, type);
  const known = module.globalItems.find((entry) => entry.signature === signature);
  if (known) return known.slotCell;
  const slotCell = module.bufer(SLOT_CELL_BYTES, SLOT_CELL_BYTES);
  module.globalItems.push({ signature, globalKey, item, slotCell });
  return slotCell;
}

const callImport = (name: string): Instruction[] => [ins("call", importIndex(name)), ins("drop")];

/** The node's global and item; the errors above refuse a node without them before anything is emitted. */
function itemOf(cat: Catalog, node: DiagramNode): { global: LoadedOvi; object: DiagramNode } {
  const global = cat.findGlobal?.(textSetting(node, "global"));
  const object = isLoadedOvi(global) ? itemObject(global, textSetting(node, "item")) : undefined;
  if (!isLoadedOvi(global) || !object) throw new Error(`Global Variable "${node.name}" names no item of a global that is loaded.`);
  return { global, object };
}

/** Writes the value wired into the node: flattened into its cell, the bytes handed to the store. */
function emitWrite(e: NodeEmission, slot: Instruction[], cell: number, type: DataType): Instruction[] {
  return [...flattenInto(type, e.entrada(0), cell, e.temporal), ...slot, ins("i32.const", cell), ...callImport("global_write")];
}

/**
 * Reads the item: the store's bytes into the node's cell, read back into a value. The first read of an item the
 * store holds no value for flattens the global's default (stage 1 Q4: a global loads with its saved default) and
 * gives it to the store, which keeps it only if no other Run gave one first.
 */
function emitRead(e: NodeEmission, slot: Instruction[], cell: number, type: DataType, object: DiagramNode): Instruction[] {
  // Each call is a statement of its own, its answer kept in a local: the stackless rewrite parks one call at a time.
  const answer = e.temporal("i32");
  const read = [...slot, ins("i32.const", cell), ins("call", importIndex("global_read")), ins("local.set", answer)];
  const giveDefault = [
    ...flattenInto(type, defaultValueCode(e, type, object.config?.value), cell, e.temporal),
    ...slot, ins("i32.const", cell), ...callImport("global_init"),
    ...read,
  ];
  const target = !isByReference(type) ? null : esCluster(type) ? e.bufer(clusterLayout(type).tam) : e.celda();
  const isAbsent = [ins("local.get", answer), ins("i32.const", GLOBAL_ABSENT), ins("i32.eq")];
  return [...read, ...isAbsent, ins("if"), ...giveDefault, ins("end"), ...unflattenFrom(type, cell, target, e.temporal)];
}

export function createGlobalVariables({ cat, module }: OviCompilation): GlobalVariables {
  function emitGlobalVariable(e: NodeEmission): Instruction[] {
    const { global, object } = itemOf(cat, e.nodo);
    const writes = writesItsItem(e.nodo);
    const type = writes ? e.tIn(0) : e.tOut(0);
    if (!isFlattenable(type)) throw new Error(`Global Variable "${e.nodo.name}" carries a type the compiler cannot move to the store yet.`);
    const slot = [ins("i32.const", slotCellOf(module, global.key ?? "", textSetting(e.nodo, "item") ?? "", type)), ins("i32.atomic.load")];
    const cell = e.celda();
    return writes ? emitWrite(e, slot, cell, type) : emitRead(e, slot, cell, type, object);
  }
  return { emitGlobalVariable };
}
