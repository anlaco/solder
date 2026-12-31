// The methods of a Tree (DT-187): Edit Tree Items, Open/Close and Navigate Tree. The Invoke Node is to call `treeMethod`; what
// each does is the runtime library's (native/solder-library/src/tree_items.rs, panel_tree.rs), which takes every input flat.

import { i32Const } from "../instructions.ts";
import { appendFlatInto, flattenInto } from "../flat-values.ts";
import { callRuntimeLibrary } from "../runtime-functions.ts";
import { valueFlatIn } from "./property-node.ts";
import type { DataType } from "../../model/types.ts";
import type { NodeEmission } from "../compiler-shapes.ts";
import type { Instruction } from "../wasm-encoder.ts";

const TEXTS: DataType = { array: "string" };
/** An element of Add Multiple Items to End's Items. */
const NEW_ITEMS = {
  array: { cluster: [
    { name: "Left Cell String", type: "string" }, { name: "Child Text", type: TEXTS }, { name: "Child Tag", type: "string" },
    { name: "Item Indent", type: "i32" }, { name: "Child Only?", type: "boolean" }, { name: "Glyph Index", type: "i32" },
  ] },
} as DataType;

interface TreeMethod {
  /** Its inputs in LabVIEW's order, with what each is when nothing is wired to it: 0, FALSE or nothing. */
  parameters: { label: string; type: DataType }[];
  gives?: DataType;
}

const parameter = (label: string, type: DataType) => ({ label, type });
const TAG = parameter("Tag", "string");
const NEW_ITEM = [parameter("Left Cell String", "string"), parameter("Child Text", TEXTS), parameter("Child Tag", "string")];
const CHILD_ONLY = parameter("Child Only?", "boolean");

/** By LabVIEW's names, measured with their terminals. The place in the list is the number tree_items.rs knows each by. */
export const TREE_METHODS: Readonly<Record<string, TreeMethod>> = Object.freeze({
  "Edit Tree Items:Add Item": { parameters: [parameter("Parent Tag", "string"), parameter("Child Position", "i32"), ...NEW_ITEM, CHILD_ONLY], gives: "string" },
  "Edit Tree Items:Add Item to End": { parameters: [...NEW_ITEM, parameter("New Item Indentation", "i32"), CHILD_ONLY], gives: "string" },
  "Edit Tree Items:Add Multiple Items to End": { parameters: [parameter("Items", NEW_ITEMS)], gives: TEXTS },
  "Edit Tree Items:Delete Item": { parameters: [TAG, parameter("Delete Children?", "boolean")] },
  "Edit Tree Items:Move Item": { parameters: [TAG, parameter("New Parent", "string"), parameter("New Position", "i32"), parameter("Carry Children?", "boolean")] },
  "Edit Tree Items:Set Tag": { parameters: [TAG, parameter("new tag", "string")], gives: "string" },
  "Open/Close:Item": { parameters: [TAG, parameter("Open?", "boolean")] },
  "Open/Close:All": { parameters: [parameter("Open?", "boolean")] },
  "Navigate Tree:Get Parent Item": { parameters: [TAG], gives: "string" },
  "Navigate Tree:Get Child": { parameters: [TAG], gives: "string" },
  "Navigate Tree:Get Next Item": { parameters: [TAG], gives: "string" },
  "Navigate Tree:Get Previous Item": { parameters: [TAG], gives: "string" },
  "Navigate Tree:Get Path": { parameters: [TAG], gives: TEXTS },
});

/** What a node that calls a method has: the Tree it is linked to, or the code that leaves its refnum. */
export interface TreeMethodCall {
  method: string;
  link: string | null;
  reference: Instruction[];
  /** The code of each parameter's value, in order. */
  arguments: Instruction[][];
  errorIn: Instruction[];
  /** The place of its error out. */
  errorOut: number;
}

/** The code that runs a method, and the code that leaves what it gives: none for a method that gives nothing. */
export function treeMethod(node: NodeEmission, call: TreeMethodCall): { run: Instruction[]; given: Instruction[] } {
  const { parameters, gives } = TREE_METHODS[call.method];
  const [inputs, answer] = [node.celda(), node.celda()];
  const object = call.link === null ? 0 : node.linkPanelObject(call.link, { readsValue: false, writesValue: false });
  const run = [
    ...parameters.flatMap(({ type }, place) => (place === 0 ? flattenInto : appendFlatInto)(type, call.arguments[place], inputs, node.temporal)),
    i32Const(Object.keys(TREE_METHODS).indexOf(call.method)), i32Const(object), ...call.reference, i32Const(inputs), i32Const(answer), ...call.errorIn, i32Const(call.errorOut), i32Const(node.chainIndex),
    callRuntimeLibrary("tree_method"),
  ];
  return { run, given: gives ? valueFlatIn(node, gives, [i32Const(answer)]) : [] };
}
