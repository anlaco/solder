// The methods of a Tree (DT-187) that run: Edit Tree Items, Open/Close and Navigate Tree. LabVIEW 2026 Q3's names, short names,
// parameters and types (labview-captures/reports/2026-12-31-tree-methods.md); the Invoke Node (invoke-node.ts) takes its terminals
// from here, and what each does is the runtime library's (native/solder-library/src/tree_items.rs).

import type { DataType } from "./types.ts";
import type { Method, MethodParameter } from "./invoke-node.ts";

export const TREE_CLASS = "TreeControl";

const TEXTS: DataType = { array: "string" };
/** An element of Add Multiple Items to End's Items. */
const NEW_ITEMS = {
  array: { cluster: [
    { name: "Left Cell String", type: "string" }, { name: "Child Text", type: TEXTS }, { name: "Child Tag", type: "string" },
    { name: "Item Indent", type: "i32" }, { name: "Child Only?", type: "boolean" }, { name: "Glyph Index", type: "i32" },
  ] },
} as DataType;

/** A parameter; with nothing wired to it, it is 0, FALSE or nothing (measured by calling them so). */
const parameter = (name: string, label: string, type: DataType): MethodParameter => ({ name, label, type, default: 0 });
const TAG = parameter("tag", "Tag", "string");
const NEW_ITEM = [parameter("left-cell-string", "Left Cell String", "string"), parameter("child-text", "Child Text", TEXTS), parameter("child-tag", "Child Tag", "string")];
const CHILD_ONLY = parameter("child-only", "Child Only?", "boolean");

/** The place in the list is the number tree_items.rs knows each by, and its parameters go to it in this order. */
export const TREE_METHODS: readonly Method[] = Object.freeze([
  { name: "Edit Tree Items:Add Item", label: "Edit Tree Items.Add Item", parameters: [parameter("parent-tag", "Parent Tag", "string"), parameter("child-position", "Child Position", "i32"), ...NEW_ITEM, CHILD_ONLY], gives: "string" },
  { name: "Edit Tree Items:Add Item to End", label: "Edit Tree Items.Add Item to End", parameters: [...NEW_ITEM, parameter("new-item-indentation", "Item Indent", "i32"), CHILD_ONLY], gives: "string" },
  { name: "Edit Tree Items:Add Multiple Items to End", label: "Edit Tree Items.Add Multiple Items to End", parameters: [parameter("items", "Items", NEW_ITEMS)], gives: TEXTS },
  { name: "Edit Tree Items:Delete Item", label: "Edit Tree Items.Delete", parameters: [TAG, parameter("delete-children", "Delete Children", "boolean")] },
  { name: "Edit Tree Items:Move Item", label: "Edit Tree Items.Move Item", parameters: [TAG, parameter("new-parent", "New Parent", "string"), parameter("new-position", "New Position", "i32"), parameter("carry-children", "Carry Children", "boolean")] },
  { name: "Edit Tree Items:Set Tag", label: "Edit Tree Items.Set Tag", parameters: [parameter("tag", "tag", "string"), parameter("new-tag", "new tag", "string")], gives: "string" },
  { name: "Open/Close:Item", label: "Open/Close.Item", parameters: [TAG, parameter("open", "Open", "boolean")] },
  { name: "Open/Close:All", label: "Open/Close.Open/Close All", parameters: [parameter("open", "Open?", "boolean")] },
  { name: "Navigate Tree:Get Parent Item", label: "Navigate Tree.Get Parent", parameters: [TAG], gives: "string" },
  { name: "Navigate Tree:Get Child", label: "Navigate Tree.Get Child", parameters: [TAG], gives: "string" },
  { name: "Navigate Tree:Get Next Item", label: "Navigate Tree.Get Next", parameters: [TAG], gives: "string" },
  { name: "Navigate Tree:Get Previous Item", label: "Navigate Tree.Get Previous", parameters: [parameter("tag", "tag", "string")], gives: "string" },
  { name: "Navigate Tree:Get Path", label: "Navigate Tree.Get Path", parameters: [parameter("tag", "tag", "string")], gives: TEXTS },
] satisfies Method[]);
