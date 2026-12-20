// Stackless clumps (DT-063 §8): a function that may park is rewritten so that it saves its state
// and returns instead of suspending, and goes on from where it stopped when it is called again, on
// any thread. Nothing of a parked clump lives on a stack, so no clump belongs to a thread.
//
// The protocol with the host:
// - A park primitive (an import, or a function of the scheduler in the module itself) either answers
//   at once (it does not park) or asks to park: it sets the global `parking` to 1 and returns. The function then stores the locals it still needs
//   (those read after that point before being written again) and the number of the point where it
//   parked into its frame in the data space, and returns.
// - To resume, the host sets `resumeValue` to what the import finally answers, clears `parking` and
//   calls the function again. Its prologue sees a point number in the frame, restores the locals and
//   rewinds: every statement before that point is skipped, every branch on the way is taken as when
//   it parked (the locals that decided it are the same), and at the point the answer is taken from
//   `resumeValue` instead of calling the import.
// - A call to another function that may park (a synchronous subOVI, which parks only for the
//   debugger) is a park point too: when the callee returns parked, the caller parks as well, and on
//   resume it calls the callee again, which rewinds itself.
//
// WebAssembly has no goto, so rewinding cannot jump into a loop. Each function therefore has more
// than one copy of its code:
// - The running copy is the original with, after each call that may park, a check of `parking`
//   that leaves through one exit outside every loop. A function with debugger hooks (DT-047) has two
//   running copies, with and without them, and takes the one the debug flag asks for when it starts
//   or resumes: an OVI that allows debugging runs at full speed while nobody debugs it, and turning
//   debugging on reaches a loop at its next yield.
// - The rewinding copy runs only when the function is called to resume: each statement that comes
//   before a park point is guarded by "not rewinding", each structure that contains park points is
//   entered only if the point is inside it, and an `if` takes the branch that holds the point. A
//   loop is rewound for one iteration only, the one it parked in, and then goes on in a running copy.
// Park points are numbered in order, so the points of any structure are one range. Measured on a
// compute loop (DT-063 §8): as fast as with JSPI with debugging off, and faster with it allowed.
//
// Frame layout: [point number, i32][padding][local 0][local 1]…, each local in 8 bytes.

import { ins, opcode } from "./instructions.ts";
import { calleeOf, isBranch, isStructure, liveAfterParkCalls, parse, stackEffect, TERMINATORS } from "./stackless-tree.ts";
import type { Item, Label, Root, Structure } from "./stackless-tree.ts";
import type { FunctionType, Instruction, Opcode, ValueType } from "./wasm-encoder.ts";

/** Where the locals live after a park call are saved, filled in once the frame is reserved. */
interface SaveLocals {
  op: "save-locals";
  locals: Set<number>;
}

/** An access to the frame's point number, which gets the frame's address once it is reserved. */
interface PointAccess extends Instruction {
  pointAccess: true;
}

/** The park points inside a structure: the first, the last, and the last of its `then` branch. */
interface ParkRange {
  first: number;
  last: number;
  thenLast: number;
}

/** An instruction of the output before the frame is reserved. */
type PendingInstruction = Instruction | SaveLocals | PointAccess | { op: "restore-locals" };

/** A function as the module holds it, before and after it is rewritten. */
export interface StacklessFunction extends Partial<FunctionType> {
  locales: ValueType[];
  cuerpo: Instruction[];
}

/** What makeStackless needs of the module (see makeStackless). */
export interface StacklessContext {
  importCount: number;
  parkPrimitives: Set<number>;
  typeOfCall(index: number): FunctionType;
  allocateFrame(bytes: number): number;
  parkingGlobal: number;
  resumeValueGlobal: number;
  debugFlagAddress?: number | null;
}

/** What a function's rewriting needs: makeStackless's context with its test of a park call. */
interface RewriteContext extends Omit<StacklessContext, "importCount" | "debugFlagAddress"> {
  isParkCall(instruction: Instruction): boolean;
  debugFlagAddress: number | null;
}

const LOCAL_BYTES = 8;
const FRAME_HEADER_BYTES = 8;
const NOT_PARKED = 0;


/**
 * Rewrites the functions of a module that may park. `functions` are `{ locales, cuerpo }` in module
 * order after `importCount` imports; `parkPrimitives` are the indices of the functions —imports or
 * functions of the module's scheduler— that park the clump themselves and answer through
 * `resumeValue`; `typeOfCall(index)` gives `{ params, results }`; `allocateFrame(bytes)` reserves a frame in
 * the data space; `parkingGlobal` and `resumeValueGlobal` are the indices of the two globals.
 * Returns the rewritten functions and the frame address of each rewritten one.
 */
export function makeStackless<F extends StacklessFunction>(functions: F[], { importCount, parkPrimitives, typeOfCall, allocateFrame, parkingGlobal, resumeValueGlobal, debugFlagAddress = null }: StacklessContext): { functions: F[]; frames: number[] } {
  const trees = functions.map((f) => parse(f.cuerpo));
  // A function parks if it calls an import that parks or a function that parks: to a fixed point.
  const parks = new Set<number>();
  const isParkCall = (instruction: Instruction) =>
    instruction.op === "call" && (parkPrimitives.has(calleeOf(instruction)) || parks.has(calleeOf(instruction) - importCount));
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
    const result = rewriteFunction(f, trees[index], { isParkCall, parkPrimitives, typeOfCall, parkingGlobal, resumeValueGlobal, allocateFrame, debugFlagAddress });
    frames.push(result.frame);
    return result.f;
  });
  return { functions: rewritten, frames };
}

/** The park points numbered in order, and the range of the points inside every structure that holds any. */
function numberParkPoints(tree: Root, isParkCall: (instruction: Instruction) => boolean) {
  const pointOf = new Map<Instruction, number>();
  const rangeOf = new Map<Structure, ParkRange>();
  const number = (items: Item[]) => {
    for (const item of items) {
      if (isStructure(item)) {
        const first = pointOf.size + 1;
        number(item.body);
        const thenLast = pointOf.size;
        number(item.elseBody ?? []);
        if (pointOf.size >= first) rangeOf.set(item, { first, last: pointOf.size, thenLast });
      } else if (!isBranch(item) && isParkCall(item)) pointOf.set(item, pointOf.size + 1);
    }
  };
  number(tree.body);
  return { pointOf, rangeOf };
}

/**
 * The output with its frame in place: each save of locals, the restore of every local but `resumeAt`, and each access
 * to the point number, at the frame `frame`.
 */
function fillFrame(code: PendingInstruction[], locales: ValueType[], resumeAt: number, frame: number): Instruction[] {
  const slot = (local: number) => frame + FRAME_HEADER_BYTES + LOCAL_BYTES * local;
  // A local that was not saved is dead where the function parked: what it reads back is never used.
  const saveCode = (locals: Set<number>) => [...locals].sort((first, second) => first - second).flatMap((local) => [ins("i32.const", 0), ins("local.get", local), ins(opcode(`${locales[local]}.store`), slot(local))]);
  const restore = locales.flatMap((type, local) => (local === resumeAt ? [] : [ins("i32.const", 0), ins(opcode(`${type}.load`), slot(local)), ins("local.set", local)]));
  return code.flatMap((instruction) => {
    if ("locals" in instruction) return saveCode(instruction.locals);
    if (instruction.op === "restore-locals") return restore;
    if ("pointAccess" in instruction) return [ins(instruction.op, frame)];
    return [instruction];
  });
}

function rewriteFunction<F extends StacklessFunction>(f: F, tree: Root, context: RewriteContext): { f: F; frame: number } {
  const { isParkCall, parkPrimitives, typeOfCall, parkingGlobal, resumeValueGlobal, debugFlagAddress } = context;
  const locales = [...f.locales];
  const newLocal = (type: ValueType) => locales.push(type) - 1;
  const resumeAt = newLocal("i32");
  const parkedAt = newLocal("i32");
  const liveAfter = liveAfterParkCalls(tree, isParkCall);
  // The running copy leaves through one exit outside every loop, where the locals of the point it
  // parked at are saved: an exit from inside a loop, even one never taken, makes the engine compile
  // the loop worse.
  const runningExit: Label = {};

  const { pointOf, rangeOf } = numberParkPoints(tree, isParkCall);

  const out: PendingInstruction[] = [];
  const labels: Label[] = [tree]; // the structures open in the output; a wrapper is a fresh object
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
  const notRewinding = () => [ins("local.get", resumeAt), ins("i32.eqz")];
  const inRange = (first: number, last: number) => [ins("local.get", resumeAt), ins("i32.const", first), ins("i32.sub"), ins("i32.const", last - first + 1), ins("i32.lt_u")];
  // The frame is reserved once every local is known, at the end: until then the saving and restoring
  // of the locals are placeholders, and an access to the point number is marked to get its address.
  const save = (locals: Set<number> | undefined): SaveLocals => ({ op: "save-locals", locals: locals ?? new Set() });
  const RESTORE = { op: "restore-locals" } as const;
  const pointAccess = (op: Opcode): PointAccess => ({ op, arg: 0, pointAccess: true });
  const setPoint = (point: number | undefined) => [ins("i32.const", 0), ins("i32.const", point), pointAccess("i32.store")];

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
      else out.push(item);
    }
  }

  /**
   * A debugger hook as the compiler emits it (DT-047): the debug flag read, then an `if` with the
   * hook. It starts at `items[index]`.
   */
  const argAt = (items: Item[], index: number) => (items[index] && !isStructure(items[index]) && !isBranch(items[index]) ? items[index].arg : undefined);
  const isDebugHook = (items: Item[], index: number) =>
    debugFlagAddress !== null &&
    items[index]?.op === "i32.const" && argAt(items, index) === debugFlagAddress &&
    items[index + 1]?.op === "i32.load" && !argAt(items, index + 1) &&
    items[index + 2]?.op === "if";
  const hasDebugHooks = (function find(items: Item[]): boolean {
    return items.some((item, index) => isDebugHook(items, index) || (isStructure(item) && (find(item.body) || find(item.elseBody ?? []))));
  })(tree.body);
  const DEBUG_HOOK_LENGTH = 3;

  /**
   * A running copy: the code as it was, parking when a call it makes asks to. Without `debugging`,
   * the debugger's hooks are left out, so that an OVI that allows debugging runs at full speed while
   * nobody debugs it; a clump takes the copy with the hooks when it starts or resumes with the flag set.
   */
  function emitRunning(items: Item[], debugging: boolean) {
    for (let index = 0; index < items.length; index++) {
      const item = items[index];
      if (!debugging && isDebugHook(items, index)) {
        index += DEBUG_HOOK_LENGTH - 1;
        continue;
      }
      if (isStructure(item)) {
        open(item.op, item);
        emitRunning(item.body, debugging);
        if (item.elseBody) {
          out.push(ins("else"));
          emitRunning(item.elseBody, debugging);
        }
        close();
      } else if (isBranch(item)) out.push(ins(item.op, depthOf(item.target)));
      else {
        out.push(item);
        // The call's answer may still be on the stack: the branch leaves it there.
        if (isParkCall(item)) {
          out.push(ins("global.get", parkingGlobal));
          open("if");
          out.push(ins("i32.const", pointOf.get(item)), ins("local.set", parkedAt), ins("br", depthOf(runningExit)));
          close();
        }
      }
    }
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
    const { params, results } = typeOfCall(calleeOf(call));
    if (statement.heights[position] !== params.length) throw new Error("Stackless: values under the arguments of a park point.");
    const answer = results.length ? newLocal(results[0]) : null;
    emitParkCall(call, statement.items.slice(0, position), answer);
    const followed = statement.items.length > position + 1;
    if ((answer === null) === followed) throw new Error("Stackless: a park point's answer is left unused, or its statement goes on without one.");
    return answer;
  }

  function emitParkCheck(call: Instruction) {
    out.push(ins("global.get", parkingGlobal));
    open("if");
    out.push(save(liveAfter.get(call)), ...setPoint(pointOf.get(call)), ins("return"));
    close();
  }

  function emitParkCall(call: Instruction, args: Item[], answer: number | null) {
    const point = pointOf.get(call);
    const answersThroughResumeValue = parkPrimitives.has(calleeOf(call));
    out.push(...notRewinding());
    open("if");
    emitItems(args);
    out.push(call);
    if (answer !== null) out.push(ins("local.set", answer));
    emitParkCheck(call);
    out.push(ins("else"));
    out.push(ins("local.get", resumeAt), ins("i32.const", point), ins("i32.eq"));
    open("if");
    out.push(ins("i32.const", NOT_PARKED), ins("local.set", resumeAt), ...setPoint(NOT_PARKED));
    if (answersThroughResumeValue) {
      if (answer !== null) out.push(ins("global.get", resumeValueGlobal), ins("local.set", answer));
    } else {
      // The callee rewinds itself; it takes no arguments (a subOVI's inputs are in its slots).
      if (args.length) throw new Error("Stackless: a function that parks is called with arguments.");
      out.push(call);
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
    const condition = newLocal("i32");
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
    emitByDebugFlag((debugging) => {
      open("loop", node);
      emitRunning(node.body, debugging);
      close();
    });
    close();
  }

  /** `emit(debugging)` for the copy the debug flag asks for, or the one copy if there are no hooks. */
  function emitByDebugFlag(emit: (debugging: boolean) => void) {
    if (!hasDebugHooks || debugFlagAddress === null) return emit(true);
    out.push(ins("i32.const", debugFlagAddress), ins("i32.load"));
    open("if");
    emit(true);
    out.push(ins("else"));
    emit(false);
    close();
  }

  // Prologue: the point it parked at, if any, and then every other local as it was; then the
  // rewinding copy if it parked, the running one if not.
  const prologue: PendingInstruction[] = [ins("i32.const", 0), pointAccess("i32.load"), ins("local.tee", resumeAt), ins("if"), RESTORE, ins("end")];
  open("block", runningExit);
  out.push(ins("local.get", resumeAt));
  open("if");
  emitSequence(tree.body);
  out.push(ins("else"));
  emitByDebugFlag((debugging) => emitRunning(tree.body, debugging));
  close();
  out.push(ins("return"));
  close();
  for (const [call, point] of pointOf) {
    out.push(ins("local.get", parkedAt), ins("i32.const", point), ins("i32.eq"));
    open("if");
    out.push(save(liveAfter.get(call)), ...setPoint(point), ins("return"));
    close();
  }
  const frame = context.allocateFrame(FRAME_HEADER_BYTES + LOCAL_BYTES * locales.length);
  return { f: { ...f, locales, cuerpo: fillFrame([...prologue, ...out], locales, resumeAt, frame) }, frame };
}
