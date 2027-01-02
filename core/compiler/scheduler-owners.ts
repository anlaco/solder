// Which run owns what a clump obtains (DT-190): a queue, a notifier, a user event or a registration belongs to the run at the top, the program's or that of an
// OVI that Run OVI or an asynchronous call runs, and never to a subOVI. Part of the scheduler (pool-scheduler.ts), as the scopes of DT-189 are: a group of
// clumps takes its owner from the clump that starts it, so whatever a run calls knows whose it is. The numbers, and what each owns, are the runtime library's
// (native/solder-library/src/run_owners.rs).

import { ins } from "./instructions.ts";
import { get, set, tee } from "./scheduler-code.ts";
import { CLUMP, GROUP } from "./scheduler-layout.ts";
import type { RuntimeFunction } from "./compiler-shapes.ts";
import type { ScopeTools } from "./scheduler-scopes.ts";

/** The functions of this file, in the order they go in the module. */
export function ownerFunctions({ fn, call, currentClump }: Pick<ScopeTools, "fn" | "call" | "currentClump">): RuntimeFunction[] {
  const begun = ins("i32.load", CLUMP.ownerBegun);
  const ofTheGroup = [get(0), ins("i32.load", CLUMP.group), call("group_record"), ins("i32.load", GROUP.owner)];
  return [
    // current_owner() → the run that owns what the calling clump obtains: the one it makes, or the one its group is part of.
    fn("current_owner", [], ["i32"], ["i32"], [...currentClump, call("clump_record"), set(0), get(0), begun, ...ofTheGroup, get(0), begun, ins("select")]),
    // own_from_now(owner) → the one before: what the calling clump runs, in itself or as groups, obtains for `owner`, 0 for its group's.
    fn("own_from_now", ["i32"], ["i32"], ["i32"], [...currentClump, call("clump_record"), tee(1), begun, get(1), get(0), ins("i32.store", CLUMP.ownerBegun)]),
  ];
}
