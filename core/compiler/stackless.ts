// Stackless clumps (DT-063 §8): a function that may park is rewritten so that it saves its state
// and returns instead of suspending, and goes on from where it stopped when it is called again, on
// any thread. Nothing of a parked clump lives on a stack, so no clump belongs to a thread.
//
// The protocol with the host:
// - A park primitive (an import, or a function of the scheduler in the module itself) either answers
//   at once (it does not park) or asks to park: it sets the global `parking` to 1 and returns. The function then stores the locals it still needs
//   (those read after that point before being written again) and the number of the point where it
//   parked into its frame in the data space, and returns.
// - To resume, the host sets `resumeValue` to what the import finally answers, clears `parking`, sets `rewinding` and
//   calls the function again. Its prologue sees a point number in the frame, restores the locals and
//   rewinds: every statement before that point is skipped, every branch on the way is taken as when
//   it parked (the locals that decided it are the same), and at the point the answer is taken from
//   `resumeValue` instead of calling the import.
//   `rewinding` is cleared there, and only then: a function called with it clear starts, whatever its frame has, which may be
//   what a clump that was stopped for good left there (DT-189).
// - A call to another function that may park (a synchronous subOVI, which parks only for the
//   debugger) is a park point too: when the callee returns parked, the caller parks as well, and on
//   resume it calls the callee again, which rewinds itself.
//   What goes `around` a call that runs on a clone's data (DT-180) is done again then, and undone before the caller looks whether it parked.
//
// WebAssembly has no goto, so rewinding cannot jump into a loop. Each function therefore has more
// than one copy of its code:
// - The running copy is the original with, after each call that may park, a check of `parking`
//   that leaves through one exit outside every loop.
// - The rewinding copy runs only when the function is called to resume: each statement that comes
//   before a park point is guarded by "not rewinding", each structure that contains park points is
//   entered only if the point is inside it, and an `if` takes the branch that holds the point. A
//   loop is rewound for one iteration only, the one it parked in, and then goes on in a running copy.
// Park points are numbered in order, so the points of any structure are one range. Measured on a
// compute loop (DT-063 §8): as fast as with JSPI with debugging off, and faster with it allowed.
//
// A function with debugger hooks (DT-047) has both copies twice (stackless-debugging.ts): once with no trace of the
// hooks, which runs while nobody debugs, and once with them and its locals kept in the frame, not in registers. A hook
// is a park point after every node: with the locals in registers each one saved and restored them, and the time an
// engine took to compile a diagram grew with the square of its nodes (2000 additions: over 20 s in wasmtime, DT-145 §5).
// The function takes one or the other when it starts or resumes, by the debug flag, so turning debugging on
// reaches a loop at its next yield. Both keep the locals in the same frame, so a clump that parked in one goes on in the
// other, but at a hook, which only the second has.
//
// Frame layout: [point number, i32, its sign bit set at a debugger's hook][padding][local 0][local 1]…, each local in 8 bytes.

import { ins, opcode } from "./instructions.ts";
import { offsetIn } from "./clone-data.ts";
import type { CloneData } from "./clone-data.ts";
import { AT_HOOK, clearFrame, frameBytes, hasHooks, homedInFrame, homingInFrame, hookCalls, localSlot, onePerType, restoreLocals, withoutHooks } from "./stackless-debugging.ts";
import { liveAfterParkCalls } from "./stackless-liveness.ts";
import { calleeOf, isBranch, isStructure, numberParkPoints, parkRanges, parse, stackEffect, TERMINATORS, withSurroundings } from "./stackless-tree.ts";
import type { Item, Label, ParkRange, Root, Structure } from "./stackless-tree.ts";
import type { FunctionType, Instruction, Opcode, ValueType } from "./wasm-encoder.ts";

/** A function as the module holds it, before and after it is rewritten. */
export interface StacklessFunction extends Partial<FunctionType> {
  locales: ValueType[];
  cuerpo: Instruction[];
  clone?: CloneData | null;
  /** Its caller changed the data the thread is on, or found it in the table: neither goes on from a park. */
  neverParks?: true;
}

/** What makeStackless needs of the module (see makeStackless). */
export interface StacklessContext {
  importCount: number;
  parkPrimitives: Set<number>;
  typeOfCall(index: number): FunctionType;
  allocateFrame(bytes: number, clone?: CloneData | null): number;
  dataBaseGlobal?: number; // the base of the running clone's data, where the frame of a clone's function is (DT-180)
  parkingGlobal: number;
  rewindingGlobal: number;
  resumeValueGlobal: number;
  debugFlagAddress?: number | null;
}

/** What a function's rewriting needs: makeStackless's context with its test of a park call. */
interface RewriteContext extends Omit<StacklessContext, "importCount" | "debugFlagAddress"> {
  isParkCall(instruction: Instruction): boolean;
  debugFlagAddress: number | null;
}

const NOT_PARKED = 0;
const NO_VALUES: FunctionType = { params: [], results: [] };

/**
 * Rewrites the functions of a module that may park. `functions` are `{ locales, cuerpo }` in module
 * order after `importCount` imports; `parkPrimitives` are the indices of the functions —imports or
 * functions of the module's scheduler— that park the clump themselves and answer through
 * `resumeValue`; `typeOfCall(index)` gives `{ params, results }`; `allocateFrame(bytes)` reserves a frame in
 * the data space; `parkingGlobal` and `resumeValueGlobal` are the indices of the two globals.
 * Returns the rewritten functions and the frame address of each rewritten one.
 */
export function makeStackless<F extends StacklessFunction>(functions: F[], { importCount, parkPrimitives, typeOfCall, allocateFrame, dataBaseGlobal, parkingGlobal, rewindingGlobal, resumeValueGlobal, debugFlagAddress = null }: StacklessContext): { functions: F[]; frames: number[] } {
  const trees = functions.map((f) => parse(f.cuerpo));
  // A function parks if it calls an import that parks or a function that parks: to a fixed point.
  const parks = new Set<number>();
  const isParkCall = (instruction: Instruction) =>
    instruction.around !== undefined || instruction.op === "call" && (parkPrimitives.has(calleeOf(instruction)) || parks.has(calleeOf(instruction) - importCount));
  const containsParkCall = (items: Item[]): boolean =>
    items.some((item) => (isStructure(item) ? containsParkCall(item.body) || containsParkCall(item.elseBody ?? []) : !isBranch(item) && isParkCall(item)));
  for (let changed = true; changed; ) {
    changed = false;
    trees.forEach((tree, index) => {
      if (!parks.has(index) && containsParkCall(tree.body)) {
        parks.add(index);
        changed = true;
      }
    });
  }
  const frames: number[] = [];
  const rewritten = functions.map((f, index) => {
    if (!parks.has(index)) return f;
    if (f.neverParks) throw new Error("Stackless: a function that may park is called where that is not looked at.");
    const result = rewriteFunction(f, trees[index], { isParkCall, parkPrimitives, typeOfCall, parkingGlobal, rewindingGlobal, resumeValueGlobal, allocateFrame, debugFlagAddress, dataBaseGlobal });
    frames.push(result.frame);
    return result.f;
  });
  return { functions: rewritten, frames };
}

/** One version of the function: its tree, whose locals are in registers or in the frame. */
interface Version {
  tree: Root;
  localsInFrame: boolean;
  /** What puts an instruction on a local where the locals of this version are: what goes around a call is not in the tree. */
  home(instruction: Instruction): Instruction[];
  /** The structures open around it in the output. */
  nesting: number;
}

/** What the versions of one function share. */
interface FunctionParts {
  /** The function's own locals; the output adds others after them. */
  ownLocals: ValueType[];
  newLocal(type: ValueType): number;
  frame: number;
  frameBase: Instruction; // what an access to the frame starts from: 0, or the base of the clone's data
  resumeAt: number;
  pointOf: Map<Instruction, number>;
  liveAfter: Map<Instruction, number[]>;
  atHook: Set<Item>;
}

function rewriteFunction<F extends StacklessFunction>(f: F, tree: Root, context: RewriteContext): { f: F; frame: number } {
  const { isParkCall, debugFlagAddress } = context;
  const locales = [...f.locales];
  const newLocal = (type: ValueType) => locales.push(type) - 1;
  const place = context.allocateFrame(frameBytes(f.locales.length), f.clone);
  const [frame, frameBase] = f.clone ? [offsetIn(f.clone, place), ins("global.get", context.dataBaseGlobal)] : [place, ins("i32.const", 0)];
  const resumeAt = newLocal("i32");
  const flag = debugFlagAddress !== null && hasHooks(tree, debugFlagAddress) ? debugFlagAddress : null;
  const parts: FunctionParts = {
    ownLocals: f.locales, newLocal, frame, frameBase, resumeAt, pointOf: numberParkPoints(tree, isParkCall),
    liveAfter: liveAfterParkCalls(tree, f.locales.length, isParkCall), // from the whole body, hooks included: what one version saves, the other may go on with
    atHook: flag === null ? new Set() : hookCalls(tree, flag),
  };
  const inRegisters = (body: Root, nesting: number) => [...restoreLocals(parts), ...emitVersion({ tree: body, localsInFrame: false, home: (instruction) => [instruction], nesting }, parts, context)];
  const home = homingInFrame(f.locales, frame, onePerType(newLocal));
  const readPoint = [ins("global.get", context.rewindingGlobal), ins("if"), frameBase, ins("i32.load", frame), ins("local.set", resumeAt), ins("end")];
  if (flag === null) return { f: { ...f, locales, cuerpo: [...readPoint, ...inRegisters(tree, 0)] }, frame: place };
  const cuerpo = [
    ...readPoint,
    ins("local.get", resumeAt), ins("i32.const", 0), ins("i32.lt_s"), ins("i32.const", flag), ins("i32.load"), ins("i32.or"),
    ins("if"),
    ins("local.get", resumeAt), ins("i32.const", ~AT_HOOK), ins("i32.and"), ins("local.tee", resumeAt), ins("i32.eqz"),
    ins("if"), ...clearFrame(frame, f.locales.length), ins("end"),
    ...emitVersion({ tree: homedInFrame(tree, home), localsInFrame: true, home, nesting: 1 }, parts, context),
    ins("else"),
    ...inRegisters(withoutHooks(tree, flag), 1),
    ins("end"),
  ];
  return { f: { ...f, locales, cuerpo }, frame: place };
}

/** The rewinding and the running copy of `version`, and the exit of the running one; the function returns in all of them. */
function emitVersion(version: Version, parts: FunctionParts, context: RewriteContext): Instruction[] {
  const { isParkCall, parkPrimitives, typeOfCall, parkingGlobal, rewindingGlobal, resumeValueGlobal } = context;
  const { tree, localsInFrame, home } = version;
  const { ownLocals, newLocal, frame, frameBase, resumeAt, pointOf, liveAfter, atHook } = parts;
  // The running copy leaves through one exit outside every loop, where the locals of the point it
  // parked at are saved: an exit from inside a loop, even one never taken, makes the engine compile
  // the loop worse.
  const runningExit: Label = {};
  const parkedAt = newLocal("i32");
  const exits: Instruction[] = []; // the calls the running copy may park at
  const rangeOf = parkRanges(tree, pointOf);

  const out: Instruction[] = [];
  // The structures open in the output; a wrapper is a fresh object.
  const labels: Label[] = [tree, ...Array.from({ length: version.nesting }, () => ({}))];
  // While a loop is rewound for one iteration, going on to its next iteration is leaving that copy.
  const retarget = new Map<Label, Label>();
  const depthOf = (target: Label) => labels.length - 1 - labels.lastIndexOf(retarget.get(target) ?? target);
  const open = (op: Opcode, label: Label = {}) => {
    out.push(ins(op));
    labels.push(label);
  };
  const close = () => {
    out.push(ins("end"));
    labels.pop();
  };
  // The answer of a park point and the condition of an `if` are read before the next one is written, so one local of
  // each type serves them all. With one for each, an engine looks for the value it had where nothing wrote it, back to
  // the start of the function, and the time to compile grows with the square of the points (measured, DT-145 §5).
  const shared = onePerType(newLocal);
  const notRewinding = () => [ins("local.get", resumeAt), ins("i32.eqz")];
  const inRange = (first: number, last: number) => [ins("local.get", resumeAt), ins("i32.const", first), ins("i32.sub"), ins("i32.const", last - first + 1), ins("i32.lt_u")];
  const pointNumber = (call: Instruction) => (pointOf.get(call) ?? 0) | (atHook.has(call) ? AT_HOOK : 0);
  const setPoint = (point: number) => [frameBase, ins("i32.const", point), ins("i32.store", frame)];
  /** The live locals saved, unless they are in the frame already, the point kept, and out. */
  const park = (call: Instruction) => {
    const live = localsInFrame ? [] : liveAfter.get(call) ?? [];
    const save = live.flatMap((local) => [frameBase, ins("local.get", local), ins(opcode(`${ownLocals[local]}.store`), localSlot(frame, local))]);
    return [...save, ...setPoint(pointNumber(call)), ins("return")];
  };

  function emitItems(items: Item[]) {
    for (const item of items) {
      if (isStructure(item)) {
        open(item.op, item);
        emitItems(item.body);
        if (item.elseBody) {
          out.push(ins("else"));
          emitItems(item.elseBody);
        }
        close();
      } else if (isBranch(item)) out.push(ins(item.op, depthOf(item.target)));
      else out.push(...withSurroundings(item, home));
    }
  }

  /** A running copy: the code as it was, parking when a call it makes asks to. */
  function emitRunning(items: Item[]) {
    for (const item of items) {
      if (isStructure(item)) {
        open(item.op, item);
        emitRunning(item.body);
        if (item.elseBody) {
          out.push(ins("else"));
          emitRunning(item.elseBody);
        }
        close();
      } else if (isBranch(item)) out.push(ins(item.op, depthOf(item.target)));
      else {
        out.push(...withSurroundings(item, home));
        if (isParkCall(item)) emitRunningExit(item);
      }
    }
  }

  /** Out of the running copy if the call parked; its answer may still be on the stack, and is left there. */
  function emitRunningExit(call: Instruction) {
    out.push(ins("global.get", parkingGlobal));
    open("if");
    if (localsInFrame) out.push(...park(call));
    else {
      if (!exits.includes(call)) exits.push(call);
      out.push(ins("i32.const", pointNumber(call)), ins("local.set", parkedAt), ins("br", depthOf(runningExit)));
    }
    close();
  }

  /** The statements of a sequence: runs of items from an empty stack to an empty stack. */
  function statements(items: Item[]): Array<{ items: Item[]; heights: number[] }> {
    const list: Array<{ items: Item[]; heights: number[] }> = [];
    let current: Item[] = [];
    let height = 0;
    const heights: number[] = []; // the height before each item of `current`
    for (const item of items) {
      heights.push(height);
      current.push(item);
      if (isStructure(item)) height -= item.op === "if" ? 1 : 0;
      else if (TERMINATORS.has(item.op)) height = 0;
      else if (isBranch(item)) height -= 1; // br_if takes its condition
      else {
        const [taken, left] = stackEffect(item, typeOfCall);
        height += left - taken;
      }
      if (height === 0) {
        list.push({ items: current, heights: [...heights] });
        current = [];
        heights.length = 0;
      }
    }
    if (current.length) throw new Error("Stackless: a sequence ends with values left on the stack.");
    return list;
  }

  const parksInside = (item: Item) => (isStructure(item) ? rangeOf.has(item) : !isBranch(item) && isParkCall(item));

  function emitSequence(items: Item[]) {
    const list = statements(items);
    const lastParking = list.findLastIndex((statement) => statement.items.some(parksInside));
    let guarded: Item[] = [];
    const flush = () => {
      if (!guarded.length) return;
      out.push(...notRewinding());
      open("if");
      emitItems(guarded);
      close();
      guarded = [];
    };
    const plain = (items: Item[], index: number) => {
      if (index < lastParking) guarded.push(...items);
      else {
        flush();
        emitItems(items);
      }
    };
    list.forEach((statement, index) => {
      const parking = statement.items.map((item, position) => (parksInside(item) ? position : -1)).filter((position) => position >= 0);
      if (!parking.length) return plain(statement.items, index);
      if (parking.length > 1) throw new Error("Stackless: two park points in one statement.");
      flush();
      const position = parking[0];
      const item = statement.items[position];
      const prefix = statement.items.slice(0, position);
      if (isStructure(item)) {
        if (statement.items.length > position + 1) throw new Error("Stackless: a structure that parks is followed by more of its statement.");
        emitStructure(item, prefix);
        return;
      }
      if (isBranch(item)) throw new Error("Stackless: a branch cannot park.");
      const answer = emitParkStatement(item, statement, position);
      if (answer !== null) plain([ins("local.get", answer), ...statement.items.slice(position + 1)], index);
    });
    flush();
  }

  /**
   * The park call at `position` of `statement`, with the arguments before it; gives the local its answer is kept in, which
   * the rest of the statement reads, or null when it answers nothing (then nothing may follow it).
   */
  function emitParkStatement(call: Instruction, statement: { items: Item[]; heights: number[] }, position: number): number | null {
    const { params, results } = call.around ? NO_VALUES : typeOfCall(calleeOf(call));
    if (statement.heights[position] !== params.length) throw new Error("Stackless: values under the arguments of a park point.");
    const answer = results.length ? shared(results[0]) : null;
    emitParkCall(call, statement.items.slice(0, position), answer);
    const followed = statement.items.length > position + 1;
    if ((answer === null) === followed) throw new Error("Stackless: a park point's answer is left unused, or its statement goes on without one.");
    return answer;
  }

  function emitParkCheck(call: Instruction) {
    out.push(ins("global.get", parkingGlobal));
    open("if");
    out.push(...park(call));
    close();
  }

  function emitParkCall(call: Instruction, args: Item[], answer: number | null) {
    const answersThroughResumeValue = !call.around && parkPrimitives.has(calleeOf(call));
    out.push(...notRewinding());
    open("if");
    emitItems(args);
    out.push(...withSurroundings(call, home));
    if (answer !== null) out.push(ins("local.set", answer));
    emitParkCheck(call);
    out.push(ins("else"));
    out.push(ins("local.get", resumeAt), ins("i32.const", pointOf.get(call)), ins("i32.eq"));
    open("if");
    out.push(ins("i32.const", NOT_PARKED), ins("local.set", resumeAt));
    if (answersThroughResumeValue) {
      out.push(ins("i32.const", 0), ins("global.set", rewindingGlobal));
      if (answer !== null) out.push(ins("global.get", resumeValueGlobal), ins("local.set", answer));
    } else {
      // The callee rewinds itself; it takes no arguments (a subOVI's inputs are in its slots).
      if (args.length) throw new Error("Stackless: a function that parks is called with arguments.");
      out.push(...withSurroundings(call, home));
      emitParkCheck(call);
    }
    close();
    close();
  }

  function parkRangeOf(node: Structure): ParkRange {
    const range = rangeOf.get(node);
    if (!range) throw new Error("Stackless: a structure with no park point inside is emitted as one that parks.");
    return range;
  }

  function emitStructure(node: Structure, prefix: Item[]) {
    const { first, last, thenLast } = parkRangeOf(node);
    const enter = () => [...notRewinding(), ...inRange(first, last), ins("i32.or")];
    if (node.op === "loop") {
      if (prefix.length) throw new Error("Stackless: a loop that parks has values before it.");
      emitLoop(node, first, last);
      return;
    }
    if (node.op !== "if") {
      if (prefix.length) throw new Error("Stackless: a block that parks has values before it.");
      out.push(...enter());
      open("if");
      open(node.op, node);
      emitSequence(node.body);
      close();
      close();
      return;
    }
    // The condition is computed when running; when rewinding, the branch that holds the point is taken.
    const condition = shared("i32");
    out.push(...notRewinding());
    open("if");
    emitItems(prefix);
    out.push(ins("local.set", condition));
    out.push(ins("else"));
    out.push(...(thenLast >= first ? inRange(first, thenLast) : [ins("i32.const", 0)]), ins("local.set", condition));
    close();
    out.push(...enter());
    open("if");
    out.push(ins("local.get", condition));
    open("if", node);
    emitSequence(node.body);
    if (node.elseBody) {
      out.push(ins("else"));
      emitSequence(node.elseBody);
    }
    close();
    close();
  }

  /**
   * A loop while rewinding: not rewinding, straight to its running copy; rewinding to a point inside
   * it, the iteration it parked in, then the running copy for the next ones; rewinding to a point
   * after it, the loop had already ended and is skipped.
   */
  function emitLoop(node: Structure, first: number, last: number) {
    const after: Label = {};
    const nextIteration: Label = {};
    open("block", after);
    open("block", nextIteration);
    out.push(...notRewinding(), ins("br_if", depthOf(nextIteration)));
    out.push(...inRange(first, last), ins("i32.eqz"), ins("br_if", depthOf(after)));
    retarget.set(node, nextIteration);
    emitSequence(node.body);
    retarget.delete(node);
    // The body ended without going on to another iteration: the loop is over.
    out.push(ins("br", depthOf(after)));
    close();
    open("loop", node);
    emitRunning(node.body);
    close();
    close();
  }

  open("block", runningExit);
  if (rangeOf.size || tree.body.some((item) => !isStructure(item) && !isBranch(item) && isParkCall(item))) {
    out.push(ins("local.get", resumeAt));
    open("if");
    emitSequence(tree.body);
    out.push(ins("return"));
    close();
  }
  emitRunning(tree.body);
  out.push(ins("return"));
  close();
  for (const call of exits) {
    out.push(ins("local.get", parkedAt), ins("i32.const", pointNumber(call)), ins("i32.eq"));
    open("if");
    out.push(...park(call));
    close();
  }
  out.push(ins("return"));
  return out;
}
