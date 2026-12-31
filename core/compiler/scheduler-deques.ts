// The deques of ready clumps, one a thread (pool-scheduler.ts): Chase and Lev's, whose owner pushes and takes at the bottom
// while the others steal from the top, and which grow when a Run makes more clumps than the module has (DT-180).

import { ins } from "./instructions.ts";
import { NONE, get, ifThen, k, readHeader, set, tee } from "./scheduler-code.ts";
import { DEQUE, DEQUE_BYTES, DEQUE_SLOTS_HEADER_BYTES } from "./scheduler-layout.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import type { SchedulerTools } from "./scheduler-code.ts";
import type { Instruction } from "./wasm-encoder.ts";

/** The address of place `index` (an I64 local) in the slots at `slots` (a local). */
export const slot = (slots: number, index: number): Instruction[] => [
  get(slots), k(DEQUE_SLOTS_HEADER_BYTES), ins("i32.add"), get(index), ins("i32.wrap_i64"), get(slots), ins("i32.load"), ins("i32.and"), k(4), ins("i32.mul"), ins("i32.add"),
];
/** The slots of the deque at `deque` (a local). */
export const slotsOf = (deque: number): Instruction[] => [get(deque), ins("i32.atomic.load", DEQUE.slots)];

export const dequeFunctions = (tools: SchedulerTools): RuntimeFunction[] => [...ownerFunctions(tools), ...takingFunctions(tools)];

/** A deque's record and slots, and its owner's push. */
function ownerFunctions({ fn, call }: SchedulerTools): RuntimeFunction[] {
  return [
    fn("deque", ["i32"], ["i32"], [], [...readHeader("deques"), get(0), k(DEQUE_BYTES), ins("i32.mul"), ins("i32.add")]),
    // new_slots(mask) → an empty block of mask + 1 clump ids.
    fn("new_slots", ["i32"], ["i32"], ["i32"], [
      get(0), k(1), ins("i32.add"), k(4), ins("i32.mul"), k(DEQUE_SLOTS_HEADER_BYTES), ins("i32.add"), call("asignar"), tee(1), get(0), ins("i32.store"), get(1),
    ]),
    // grow_deque(deque, slots) → slots twice as big with the same clumps. The old ones stay as they are: a thief may be
    // reading them, and what it read is good if it then wins `top`.
    fn("grow_deque", ["i32", "i32"], ["i32"], ["i32", "i64", "i64"], [
      get(1), ins("i32.load"), k(1), ins("i32.shl"), k(1), ins("i32.or"), call("new_slots"), set(2),
      get(0), ins("i64.atomic.load", DEQUE.top), set(3), get(0), ins("i64.atomic.load", DEQUE.bottom), set(4),
      ins("block"), ins("loop"),
      get(3), get(4), ins("i64.ge_s"), ins("br_if", 1),
      ...slot(2, 3), ...slot(1, 3), ins("i32.atomic.load"), ins("i32.store"),
      get(3), ins("i64.const", 1), ins("i64.add"), set(3), ins("br", 0),
      ins("end"), ins("end"),
      get(0), get(2), ins("i32.atomic.store", DEQUE.slots), get(2),
    ]),

    // push(thread, clump): onto the bottom of the thread's own deque; only its owner pushes there.
    fn("push", ["i32", "i32"], [], ["i32", "i64", "i32"], [
      get(0), call("deque"), tee(2), ins("i64.atomic.load", DEQUE.bottom), set(3), ...slotsOf(2), set(4),
      ...ifThen([get(3), get(2), ins("i64.atomic.load", DEQUE.top), ins("i64.sub"), get(4), ins("i32.load"), ins("i64.extend_i32_u"), ins("i64.gt_s")], [get(2), get(4), call("grow_deque"), set(4)]),
      ...slot(4, 3), get(1), ins("i32.atomic.store"),
      get(2), get(3), ins("i64.const", 1), ins("i64.add"), ins("i64.atomic.store", DEQUE.bottom),
      k(0), call("notify_work"),
    ]),
  ];
}

/** The newest clump, for the owner, and the oldest, for a thief. */
function takingFunctions({ fn, call }: SchedulerTools): RuntimeFunction[] {
  return [
    // take_own(thread) → the newest clump of the thread's own deque, or -1.
    fn("take_own", ["i32"], ["i32"], ["i32", "i64", "i64", "i32", "i32"], [
      get(0), call("deque"), set(1),
      get(1), ins("i64.atomic.load", DEQUE.bottom), ins("i64.const", 1), ins("i64.sub"), set(2),
      get(1), get(2), ins("i64.atomic.store", DEQUE.bottom),
      get(1), ins("i64.atomic.load", DEQUE.top), set(3),
      ...ifThen([get(3), get(2), ins("i64.gt_s")], [get(1), get(2), ins("i64.const", 1), ins("i64.add"), ins("i64.atomic.store", DEQUE.bottom), k(NONE), ins("return")]),
      ...slotsOf(1), set(5), ...slot(5, 2), ins("i32.atomic.load"), set(4),
      // The last one: a thief may take it at the same time, and only one of them wins it.
      ...ifThen([get(3), get(2), ins("i64.eq")], [
        ...ifThen([get(1), get(3), get(3), ins("i64.const", 1), ins("i64.add"), ins("i64.atomic.rmw.cmpxchg", DEQUE.top), get(3), ins("i64.ne")], [k(NONE), set(4)]),
        get(1), get(2), ins("i64.const", 1), ins("i64.add"), ins("i64.atomic.store", DEQUE.bottom),
      ]),
      get(4),
    ]),

    // steal(victim) → the oldest clump of the victim's deque, or -1 (empty, or another thief won it).
    fn("steal", ["i32"], ["i32"], ["i32", "i64", "i64", "i32", "i32"], [
      get(0), call("deque"), set(1),
      get(1), ins("i64.atomic.load", DEQUE.top), set(2),
      get(1), ins("i64.atomic.load", DEQUE.bottom), set(3),
      ...ifThen([get(2), get(3), ins("i64.ge_s")], [k(NONE), ins("return")]),
      ...slotsOf(1), set(5), ...slot(5, 2), ins("i32.atomic.load"), set(4),
      ...ifThen([get(1), get(2), get(2), ins("i64.const", 1), ins("i64.add"), ins("i64.atomic.rmw.cmpxchg", DEQUE.top), get(2), ins("i64.ne")], [k(NONE), ins("return")]),
      get(4),
    ]),
  ];
}
