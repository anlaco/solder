// Which locals of a function are live after each call that may park (DT-063 §8): the only ones it has to save. Saving every local would keep them
// all alive across the whole function, and the engine would then spill a loop's values out of its registers.

import { isBranch, isStructure } from "./stackless-tree.ts";
import type { Branch, Item, Label, Root, Structure } from "./stackless-tree.ts";
import type { Instruction } from "./wasm-encoder.ts";

const BITS_PER_WORD = 32;

/**
 * A set of locals, a bit for each. In a diagram of loops inside loops nearly every local is live in nearly every one of them, and with a Set for
 * each, joining them was most of the time to compile it (issue #10).
 */
class LocalSet {
  private readonly words: Uint32Array;
  constructor(words: Uint32Array) {
    this.words = words;
  }
  static ofLocals(count: number): LocalSet {
    return new LocalSet(new Uint32Array(Math.ceil(count / BITS_PER_WORD)));
  }
  copy(): LocalSet {
    return new LocalSet(this.words.slice());
  }
  add(local: number): void {
    this.words[Math.floor(local / BITS_PER_WORD)] |= 1 << local % BITS_PER_WORD;
  }
  delete(local: number): void {
    this.words[Math.floor(local / BITS_PER_WORD)] &= ~(1 << local % BITS_PER_WORD);
  }
  clear(): void {
    this.words.fill(0);
  }
  /** Adds those of `other`; says whether any was new. */
  addAll(other: LocalSet): boolean {
    let grew = false;
    for (let index = 0; index < this.words.length; index++) {
      const joined = (this.words[index] | other.words[index]) >>> 0;
      grew ||= joined !== this.words[index];
      this.words[index] = joined;
    }
    return grew;
  }
  /** The locals, from the first to the last. */
  toArray(): number[] {
    const locals: number[] = [];
    this.words.forEach((word, index) => {
      for (let bit = 0; bit < BITS_PER_WORD; bit++) if (word & (1 << bit)) locals.push(index * BITS_PER_WORD + bit);
    });
    return locals;
  }
}

/** For each park call of `tree`, whose function has `localCount` locals, those read after it before being written again, in order. */
export function liveAfterParkCalls(tree: Root, localCount: number, isParkCall: (instruction: Instruction) => boolean): Map<Instruction, number[]> {
  const liveness = new Liveness(tree, localCount, isParkCall);
  return new Map([...liveness.ofParkCalls()].map(([call, live]) => [call, live.toArray()]));
}

/** Reads a function's body backwards. */
class Liveness {
  private readonly tree: Root;
  private readonly nothing: LocalSet;
  private readonly isParkCall: (instruction: Instruction) => boolean;
  /** A structure → the locals live where a branch to it goes. */
  private readonly atLabel = new Map<Label, LocalSet>();
  private readonly afterCall = new Map<Instruction, LocalSet>();
  constructor(tree: Root, localCount: number, isParkCall: (instruction: Instruction) => boolean) {
    this.tree = tree;
    this.nothing = LocalSet.ofLocals(localCount);
    this.isParkCall = isParkCall;
  }

  ofParkCalls(): Map<Instruction, LocalSet> {
    this.before(this.tree.body, this.nothing);
    return this.afterCall;
  }

  /** The locals live before `items`, when `after` are live after them. */
  private before(items: Item[], after: LocalSet): LocalSet {
    let live = after.copy();
    for (const item of items.toReversed()) {
      if (isStructure(item)) live = item.op === "loop" ? this.beforeLoop(item, live) : this.beforeBlock(item, live);
      else if (isBranch(item)) this.passBranch(item, live);
      else this.passInstruction(item, live);
    }
    return live;
  }

  /** A branch to a loop goes back to its start: what is live there is found by repeating until nothing is added. */
  private beforeLoop(loop: Structure, after: LocalSet): LocalSet {
    const atStart = this.atLabel.get(loop) ?? this.nothing.copy();
    this.atLabel.set(loop, atStart);
    while (atStart.addAll(this.before(loop.body, after)));
    return atStart.copy();
  }

  private beforeBlock(block: Structure, after: LocalSet): LocalSet {
    this.atLabel.set(block, after);
    const live = this.before(block.body, after);
    live.addAll(block.elseBody ? this.before(block.elseBody, after) : after);
    return live;
  }

  private passBranch({ op, target }: Branch, live: LocalSet): void {
    if (op === "br") live.clear();
    live.addAll(this.atLabel.get(target) ?? this.nothing);
  }

  private passInstruction(instruction: Instruction, live: LocalSet): void {
    const { op, arg } = instruction;
    if (op === "return" || op === "unreachable") live.clear();
    else if (op === "local.get") live.add(Number(arg));
    else if (op === "local.set" || op === "local.tee") live.delete(Number(arg));
    else if (this.isParkCall(instruction)) {
      // The call is made again when the function goes on, with the same locals.
      for (const { op: before, arg: local } of instruction.around?.before ?? []) if (before === "local.get") live.add(Number(local));
      this.afterCall.set(instruction, live.copy());
    }
  }
}
