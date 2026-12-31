// The body of a function as stackless.ts reads it (DT-063 §8): a tree of structures whose branches point at the structure
// they leave, how many values each instruction takes and leaves on the stack, and which locals are live after each park
// call.

import type { FunctionType, Instruction, Opcode } from "./wasm-encoder.ts";

/** A structure of the body's tree: a block, a loop or an `if`, with its `else` branch when it has one. */
export interface Structure {
  op: "block" | "loop" | "if";
  body: Item[];
  elseBody: Item[] | null;
}

/** The tree's root, the function's body; a branch to it leaves the function. */
export interface Root {
  op: "function";
  body: Item[];
}

/** A branch, pointing at the structure it leaves rather than at a depth. */
export interface Branch {
  op: "br" | "br_if";
  target: Structure | Root;
}

/** One item of the body's tree. */
export type Item = Instruction | Structure | Branch;

/** Anything a branch can be counted to: a structure of the tree, or a fresh wrapper of the output (its identity alone). */
export type Label = object;

export const isStructure = (item: Item): item is Structure => "body" in item;
export const isBranch = (item: Item): item is Branch => "target" in item;

/** The index of the function an instruction `call` calls: a number once the runtime library's calls are joined. */
export function calleeOf(instruction: Instruction): number {
  if (typeof instruction.arg !== "number") throw new Error("Stackless: a call whose function is not known yet (join the runtime library's calls first).");
  return instruction.arg;
}

const BLOCK_OPS = new Set(["block", "loop", "if"]);
const isBlockOp = (op: Opcode): op is Structure["op"] => BLOCK_OPS.has(op);
export const TERMINATORS = new Set(["br", "return", "unreachable"]);
const BINARY = /\.(eq|ne|lt|gt|le|ge|lt_[su]|gt_[su]|le_[su]|ge_[su]|add|sub|mul|div|div_[su]|rem_[su]|and|or|xor|shl|shr_[su]|rotl|rotr|min|max)$/;

/** How many values an instruction takes from the stack and leaves on it; a call, by its callee's type. */
export function stackEffect(instruction: Instruction, typeOfCall: (index: number) => FunctionType): [number, number] {
  const { op } = instruction;
  if (op === "call") {
    const { params, results } = typeOfCall(calleeOf(instruction));
    return [params.length, results.length];
  }
  if (op === "nop" || op === "atomic.fence") return [0, 0];
  // The scheduler's only indirect call takes a clump, which has no parameters and no results.
  if (op === "call_indirect") return [1, 0];
  if (op === "data.drop") return [0, 0];
  if (op === "memory.init") return [3, 0];
  if (op.endsWith(".cmpxchg") || op.startsWith("memory.atomic.wait")) return [3, 1];
  if (op.endsWith(".xchg") || op === "memory.atomic.notify") return [2, 1];
  if (op === "drop" || op === "local.set" || op === "global.set" || op === "br_if") return [1, 0];
  if (op === "select") return [3, 1];
  if (op === "local.get" || op === "global.get" || op === "memory.size" || op.endsWith(".const")) return [0, 1];
  if (op === "local.tee" || op === "memory.grow") return [1, 1];
  if (op === "memory.copy" || op === "memory.fill") return [3, 0];
  if (op.includes(".store")) return [2, 0];
  if (op.includes(".load")) return [1, 1];
  if (BINARY.test(op)) return [2, 1];
  return [1, 1]; // the unary operations and conversions
}

/**
 * The body as a tree: an instruction, or a structure `{ op, body, elseBody }`. Every branch points
 * at the structure it leaves (`target`), not at a depth, so wrapping code in new blocks keeps it
 * right. Instructions are copied, since the compiler reuses some instruction objects.
 */
export function parse(body: Instruction[]): Root {
  const root: Root = { op: "function", body: [] };
  const open: Array<{ node: Structure | Root; list: Item[] }> = [{ node: root, list: root.body }];
  const innermost = () => open[open.length - 1];
  for (const instruction of body) {
    const { list } = innermost();
    if (isBlockOp(instruction.op)) {
      const node: Structure = { op: instruction.op, body: [], elseBody: null };
      list.push(node);
      open.push({ node, list: node.body });
    } else if (instruction.op === "else") {
      const top = innermost();
      if (top.node.op === "function") throw new Error("Stackless: an else outside every if.");
      const elseBody: Item[] = [];
      top.node.elseBody = elseBody;
      top.list = elseBody;
    } else if (instruction.op === "end") {
      open.pop();
    } else if (instruction.op === "br" || instruction.op === "br_if") {
      list.push({ op: instruction.op, target: open[open.length - 1 - calleeOf(instruction)].node });
    } else list.push({ ...instruction });
  }
  return root;
}

const sameSet = (first: Set<number>, second: Set<number>) => first.size === second.size && [...first].every((local) => second.has(local));
const union = (first: Set<number>, second: Set<number>) => new Set([...first, ...second]);

/**
 * For each park call, the locals that are read after it before being written again: the only
 * ones it has to save. Saving every local would keep them all alive across the whole function,
 * and the engine would then spill a loop's values out of its registers.
 */
export function liveAfterParkCalls(tree: Root, isParkCall: (instruction: Instruction) => boolean): Map<Instruction, Set<number>> {
  const liveAtLabel = new Map<Label, Set<number>>(); // a structure → the locals live where a branch to it goes
  const liveAfter = new Map<Instruction, Set<number>>();
  const liveAtTarget = (target: Label) => (target === tree ? new Set<number>() : liveAtLabel.get(target) ?? new Set<number>());
  function backward(items: Item[], liveOut: Set<number>): Set<number> {
    let live = new Set(liveOut);
    for (let index = items.length - 1; index >= 0; index--) {
      const item = items[index];
      if (isStructure(item) && item.op === "loop") {
        // A branch to a loop goes back to its start: the body's own live-in, to a fixed point.
        let entry = liveAtLabel.get(item) ?? new Set<number>();
        for (;;) {
          liveAtLabel.set(item, entry);
          const next = union(entry, backward(item.body, live));
          if (sameSet(next, entry)) break;
          entry = next;
        }
        live = new Set(entry);
      } else if (isStructure(item)) {
        liveAtLabel.set(item, live);
        const thenIn = backward(item.body, live);
        live = union(thenIn, item.elseBody ? backward(item.elseBody, live) : live);
      } else if (isBranch(item)) live = item.op === "br" ? new Set(liveAtTarget(item.target)) : union(live, liveAtTarget(item.target));
      else if (item.op === "return" || item.op === "unreachable") live = new Set();
      else if (item.op === "local.get") live.add(Number(item.arg));
      else if (item.op === "local.set" || item.op === "local.tee") live.delete(Number(item.arg));
      else if (isParkCall(item)) liveAfter.set(item, new Set(live));
    }
    return live;
  }
  backward(tree.body, new Set());
  return liveAfter;
}

/** The park points inside a structure: the first, the last, and the last of its `then` branch. */
export interface ParkRange {
  first: number;
  last: number;
  thenLast: number;
}

/** The park points of the function's body, numbered in order from 1. */
export function numberParkPoints(tree: Root, isParkCall: (instruction: Instruction) => boolean): Map<Instruction, number> {
  const pointOf = new Map<Instruction, number>();
  const number = (items: Item[]) => {
    for (const item of items) {
      if (isStructure(item)) {
        number(item.body);
        number(item.elseBody ?? []);
      } else if (!isBranch(item) && isParkCall(item)) pointOf.set(item, pointOf.size + 1);
    }
  };
  number(tree.body);
  return pointOf;
}

/** The range of the points inside every structure of `tree` that holds any. */
export function parkRanges(tree: Root, pointOf: Map<Instruction, number>): Map<Structure, ParkRange> {
  const rangeOf = new Map<Structure, ParkRange>();
  const pointsIn = (items: Item[]): number[] =>
    items.flatMap((item) => {
      if (!isStructure(item)) return isBranch(item) ? [] : (pointOf.get(item) ?? []);
      const inThen = pointsIn(item.body);
      const points = [...inThen, ...pointsIn(item.elseBody ?? [])];
      if (points.length) rangeOf.set(item, { first: points[0], last: points[points.length - 1], thenLast: inThen.at(-1) ?? 0 });
      return points;
    });
  pointsIn(tree.body);
  return rangeOf;
}
