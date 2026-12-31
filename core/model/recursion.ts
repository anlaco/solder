// OVIs that call themselves, directly or through others (DT-180). Measured in LabVIEW 2026 Q3 on 2026-12-31: a cycle of
// calls runs when none of its OVIs is non-reentrant and at least one has shared-clone reentrancy; the others may be
// preallocated clones, and then each clone of the shared one has its own.

import { isLoadedOvi } from "./polymorphic.ts";
import type { LoadedOvi } from "./catalog-shapes.ts";

export const SHARED_CLONE = "shared-clone";
export const PREALLOCATED = "preallocated";

const reentrancyOf = (ovi: LoadedOvi): string | undefined => ovi.g.vi?.execution?.reentrancy as string | undefined;

/** The OVIs that the nodes of `ovi` call: of a polymorphic one, the instance each node has chosen. */
export const calleesOf = ({ g, cat }: LoadedOvi): LoadedOvi[] =>
  g.nodos.filter((node) => node.tipo === "subvi").map((node) => (cat.calleeOf ? cat.calleeOf(node) : cat.findSubOVI?.(node.config?.vi as string | undefined))).filter(isLoadedOvi);

/** Whether `ovi` is called by itself, through whatever OVIs `through` lets pass. */
export function isRecursive(ovi: LoadedOvi, through: (callee: LoadedOvi) => boolean = () => true): boolean {
  const seen = new Set<LoadedOvi>();
  const pending = [ovi];
  for (let caller = pending.pop(); caller; caller = pending.pop()) {
    for (const callee of calleesOf(caller)) {
      if (callee === ovi) return true;
      if (seen.has(callee) || !through(callee)) continue;
      seen.add(callee);
      pending.push(callee);
    }
  }
  return false;
}

/** Why `ovi` cannot be in the cycle of calls it is in, or null when it can or is in none. */
export function recursionProblem(ovi: LoadedOvi): string | null {
  const reentrancy = reentrancyOf(ovi);
  if (reentrancy === SHARED_CLONE || !isRecursive(ovi)) return null;
  if (reentrancy !== PREALLOCATED) return `"${ovi.key}" calls itself, directly or through the OVIs it calls, and it is not reentrant: recursion needs shared-clone reentrancy (OVI Properties, Execution).`;
  const hasNoSharedClone = isRecursive(ovi, (callee) => reentrancyOf(callee) !== SHARED_CLONE);
  return hasNoSharedClone ? `"${ovi.key}" calls itself through OVIs that are all preallocated clones: one of them needs shared-clone reentrancy (OVI Properties, Execution).` : null;
}
