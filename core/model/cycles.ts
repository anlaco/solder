// The cycles of a directed graph: which nodes are really in one, apart from those that only come after it
// (spec/03 Rule 9, issue #17). Pure: it knows nothing about diagrams.

/** A directed edge: `de` gives a value to `a`. */
export interface Edge {
  de: string;
  a: string;
}

/** What Tarjan's algorithm keeps of a node while it is being visited. */
interface Visit {
  id: string;
  /** The position of the next successor to look at. */
  next: number;
}

function successorsOf(edges: readonly Edge[]): Map<string, string[]> {
  const successors = new Map<string, string[]>();
  for (const { de, a } of edges) {
    if (!successors.has(de)) successors.set(de, []);
    successors.get(de)!.push(a);
  }
  return successors;
}

/**
 * The strongly connected components of a graph (Tarjan), each after the ones it feeds. Written with a stack of its own
 * and not with recursion: a chain of thousands of nodes would overflow JavaScript's.
 */
export function stronglyConnectedComponents(ids: readonly string[], edges: readonly Edge[]): string[][] {
  const successors = successorsOf(edges);
  const order = new Map<string, number>();
  const lowest = new Map<string, number>();
  const [pending, isPending] = [[] as string[], new Set<string>()];
  const components: string[][] = [];
  const enter = (id: string): Visit => {
    order.set(id, order.size);
    lowest.set(id, order.get(id)!);
    pending.push(id);
    isPending.add(id);
    return { id, next: 0 };
  };
  const lower = (id: string, candidate: number): void => void lowest.set(id, Math.min(lowest.get(id)!, candidate));
  const close = (id: string): void => {
    if (lowest.get(id) !== order.get(id)) return;
    const component = pending.splice(pending.lastIndexOf(id));
    for (const member of component) isPending.delete(member);
    components.push(component);
  };
  for (const root of ids) {
    if (order.has(root)) continue;
    const visits = [enter(root)];
    while (visits.length) {
      const visit = visits.at(-1)!;
      const successor = successors.get(visit.id)?.[visit.next++];
      if (successor === undefined) {
        visits.pop();
        close(visit.id);
        if (visits.length) lower(visits.at(-1)!.id, lowest.get(visit.id)!);
      } else if (!order.has(successor)) visits.push(enter(successor));
      else if (isPending.has(successor)) lower(visit.id, order.get(successor)!);
    }
  }
  return components;
}

/** The edges that are part of a cycle: both ends in one component. One from a node to itself is a cycle of one. */
export function edgesInCycles<E extends Edge>(edges: readonly E[]): E[] {
  const componentOf = new Map<string, number>();
  const ids = [...new Set(edges.flatMap(({ de, a }) => [de, a]))];
  stronglyConnectedComponents(ids, edges).forEach((component, index) => component.forEach((id) => componentOf.set(id, index)));
  return edges.filter(({ de, a }) => componentOf.get(de) === componentOf.get(a));
}
