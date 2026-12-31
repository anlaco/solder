// The two versions of a function with debugger hooks (DT-047, DT-145 §5) that stackless.ts emits: one with the hooks
// taken out, and one with them whose locals live in the function's frame, so that parking at a hook, after every node,
// has nothing to save and resuming nothing to restore.

import { ins, opcode } from "./instructions.ts";
import { isBranch, isStructure } from "./stackless-tree.ts";
import type { Branch, Item, Root, Structure } from "./stackless-tree.ts";
import type { Instruction, ValueType } from "./wasm-encoder.ts";

const FRAME_HEADER_BYTES = 8;
const LOCAL_BYTES = 8;
/** The bit of the frame's point number that says the point is a hook, which only the version with the hooks has. */
export const AT_HOOK = 0x80000000 | 0;

/** The bytes of a frame that keeps `localCount` locals. */
export const frameBytes = (localCount: number) => FRAME_HEADER_BYTES + LOCAL_BYTES * localCount;

/** Where the frame at `frame` keeps `local`. */
export const localSlot = (frame: number, local: number) => frame + FRAME_HEADER_BYTES + LOCAL_BYTES * local;

/** Every local of the frame at 0, as WebAssembly starts them. */
export const clearFrame = (frame: number, localCount: number): Instruction[] => [
  ins("i32.const", localSlot(frame, 0)), ins("i32.const", 0), ins("i32.const", LOCAL_BYTES * localCount), ins("memory.fill"),
];

/** A hook as the compiler emits it (debug-hooks.ts): the debug flag read, then an `if` with the hook. */
const HOOK_LENGTH = 3;

const argumentOf = (item: Item | undefined) => (item && !isStructure(item) && !isBranch(item) ? item.arg : undefined);

/** The `if` of the hook that starts at `items[index]`, if one does. */
function hookAt(items: Item[], index: number, debugFlagAddress: number): Structure | null {
  const [address, load, body] = items.slice(index, index + HOOK_LENGTH);
  const readsFlag = address?.op === "i32.const" && argumentOf(address) === debugFlagAddress && load?.op === "i32.load" && !argumentOf(load);
  return readsFlag && body && isStructure(body) && body.op === "if" ? body : null;
}

/** Every hook of `items`, at any depth. */
function hooksOf(items: Item[], debugFlagAddress: number): Structure[] {
  return items.flatMap((item, index) => {
    const hook = hookAt(items, index, debugFlagAddress);
    if (hook) return [hook];
    return isStructure(item) ? [...hooksOf(item.body, debugFlagAddress), ...hooksOf(item.elseBody ?? [], debugFlagAddress)] : [];
  });
}

export const hasHooks = (tree: Root, debugFlagAddress: number) => hooksOf(tree.body, debugFlagAddress).length > 0;

/** The instructions inside the hooks of `tree`: a call that parks among them parks at a hook. */
export const hookCalls = (tree: Root, debugFlagAddress: number): Set<Item> => new Set(hooksOf(tree.body, debugFlagAddress).flatMap((hook) => hook.body));

/**
 * `tree` with the items of every sequence changed by `change`, its structures made anew and its branches pointing at
 * the new ones. An instruction `change` leaves alone stays the same object, by which its park point is known.
 */
function rebuild(tree: Root, change: (items: Item[]) => Item[]): Root {
  const renewed = new Map<Structure | Root, Structure | Root>();
  const sequence = (items: Item[]): Item[] => change(items).map((item) => (isStructure(item) ? structure(item) : isBranch(item) ? branch(item) : item));
  const structure = (old: Structure): Structure => {
    const made: Structure = { op: old.op, body: [], elseBody: null };
    renewed.set(old, made);
    made.body = sequence(old.body);
    if (old.elseBody) made.elseBody = sequence(old.elseBody);
    return made;
  };
  const branch = (old: Branch): Branch => ({ op: old.op, target: renewed.get(old.target) ?? old.target });
  const root: Root = { op: "function", body: [] };
  renewed.set(tree, root);
  root.body = sequence(tree.body);
  return root;
}

/** `tree` with no trace of its hooks. */
export function withoutHooks(tree: Root, debugFlagAddress: number): Root {
  return rebuild(tree, (items) => {
    const kept: Item[] = [];
    for (let index = 0; index < items.length; index++) {
      if (hookAt(items, index, debugFlagAddress)) index += HOOK_LENGTH - 1;
      else kept.push(items[index]);
    }
    return kept;
  });
}

/** A local of each type, made by `newLocal` when it is first asked for. */
export function onePerType(newLocal: (type: ValueType) => number): (type: ValueType) => number {
  const locals = new Map<ValueType, number>();
  return (type) => {
    const local = locals.get(type) ?? newLocal(type);
    locals.set(type, local);
    return local;
  };
}

/**
 * What makes an instruction on a local of `types` one on its place in the frame at `frame`; any other is left as the same object. A store takes
 * its address under the value, so the value waits in the scratch local `scratchOf(type)`.
 */
export const homingInFrame = (types: ValueType[], frame: number, scratchOf: (type: ValueType) => number) => (instruction: Instruction): Instruction[] => {
  if (!instruction.op.startsWith("local.")) return [instruction];
  const local = Number(instruction.arg);
  const type = types[local];
  const slot = localSlot(frame, local);
  if (instruction.op === "local.get") return [ins("i32.const", 0), ins(opcode(`${type}.load`), slot)];
  const scratch = scratchOf(type);
  const store = [ins("local.set", scratch), ins("i32.const", 0), ins("local.get", scratch), ins(opcode(`${type}.store`), slot)];
  return instruction.op === "local.tee" ? [...store, ins("local.get", scratch)] : store;
};

/** `tree` with its instructions changed by `home` (homingInFrame). */
export const homedInFrame = (tree: Root, home: (instruction: Instruction) => Instruction[]): Root =>
  rebuild(tree, (items) => items.flatMap((item): Item[] => (isStructure(item) || isBranch(item) ? [item] : home(item))));

/** When the function resumes, its own locals as they were: one that was not saved was dead where it parked. */
export function restoreLocals({ ownLocals, frame, frameBase, resumeAt }: { ownLocals: ValueType[]; frame: number; frameBase: Instruction; resumeAt: number }): Instruction[] {
  const restore = ownLocals.flatMap((type, local) => [frameBase, ins(opcode(`${type}.load`), localSlot(frame, local)), ins("local.set", local)]);
  return [ins("local.get", resumeAt), ins("if"), ...restore, ins("end")];
}
