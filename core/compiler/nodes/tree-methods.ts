// An Invoke Node of a Tree's method (DT-187): Edit Tree Items, Open/Close and Navigate Tree. What each does is the runtime library's
// (native/solder-library/src/tree_items.rs, panel_tree.rs), which takes every input flat, in the order of core/model/tree-methods.ts.

import { TREE_METHODS } from "../../model/tree-methods.ts";
import { isLinkedInvoke } from "../../model/invoke-node.ts";
import { i32Const, ins } from "../instructions.ts";
import { appendFlatInto, flattenInto } from "../flat-values.ts";
import { callRuntimeLibrary } from "../runtime-functions.ts";
import { valueFlatIn } from "./property-node.ts";
import { errorPlace } from "./synchronization-emission.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

/** The library's object when the refnum says which. */
const BY_REFNUM = 0;

/** Calls the method of the node, on the Tree it is linked to or on the one its refnum names. */
export function treeMethod(node: NodeEmission): Instruction[] {
  const { config } = node.nodo;
  const number = TREE_METHODS.findIndex(({ name }) => name === config?.method);
  const { parameters, gives } = TREE_METHODS[number];
  const isLinked = isLinkedInvoke(node.nodo);
  const [refnum, inputs, answer, errorOut] = [node.temporal("i32"), node.celda(), node.celda(), errorPlace(node)];
  const object = isLinked ? node.linkPanelObject(String(config?.link), { readsValue: false, writesValue: false }) : BY_REFNUM;
  const errorIn = isLinked ? 0 : 1;
  return [
    ...(isLinked ? [i32Const(BY_REFNUM)] : node.entrada(0)), ins("local.set", refnum),
    ...parameters.flatMap(({ type }, place) => (place === 0 ? flattenInto : appendFlatInto)(type, node.entrada(errorIn + 1 + place), inputs, node.temporal)),
    i32Const(number), i32Const(object), ins("local.get", refnum), i32Const(inputs), i32Const(answer), ...node.entrada(errorIn), i32Const(errorOut), i32Const(node.chainIndex),
    callRuntimeLibrary("tree_method"),
    ...(isLinked ? [] : [ins("local.get", refnum)]), i32Const(errorOut), ...(gives ? valueFlatIn(node, gives, [i32Const(answer)]) : []),
  ];
}
