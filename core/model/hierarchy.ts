// A VI and the subOVIs it calls, loaded together, as LabVIEW loads a statically
// linked subOVI with its caller (DT-045).
//
// Pure: it neither reads files nor knows about paths. Whoever loads the
// hierarchy (the command line, the editor) passes these functions:
// - `resolvePath(callerKey, relativePath)`: the key of the OVI that a caller
//   refers to with that path (the caller stores it relative to itself).
// - `loadOVI(key, cat)`: the diagram of that OVI read with `cat`, or `null` if it
//   cannot be found.
// - `loadPolymorphic(key)`: a polymorphic OVI (`.sdp`, DT-074) read with
//   core/model/polymorphic.ts `readPolymorphic`, or `null` if it cannot be found.
//   Its instances, resolved relative to the `.sdp`, are loaded with it: Automatic
//   needs all their connectors.
// - `loadTypeDefinition(key)`: a type definition (`.octl`, DT-096) read with
//   core/model/type-definition.ts `readTypeDefinition`, or `null` if it cannot be
//   found or read. Its path is resolved relative to the OVI that follows it.
// Each OVI gets its own view of the catalog, in which the ports of its `subvi`
// nodes come from the connector of the OVI they call (spec/03 Rule 4). A subOVI
// is loaded the first time its caller needs its ports, which can be while the
// caller itself is being read (its wires end on those ports).

import { conSubOVIs } from "./graph.ts";
import { GLOBAL_VARIABLE } from "./global-variable.ts";
import { constantPathsOpened, linkedStaticReferences } from "./ovi-references.ts";
import { recursionProblem } from "./recursion.ts";
import { isLoadedOvi, isPolymorphicPath } from "./polymorphic.ts";
import { missingTypeDefinitionReason, typeDefinitionInstances } from "./type-definition.ts";
import type { Catalog, FoundOvi, LoadedOvi, LoadedPolymorphic } from "./catalog-shapes.ts";
import type { Graph } from "./graph-shapes.ts";
import type { Polymorphic } from "./polymorphic.ts";
import type { TypeDefinition } from "./type-definition.ts";

/** What the loader of a hierarchy is given: how to resolve a stored path and how to read each kind of file. */
export interface HierarchyLoaders {
  resolvePath: (callerKey: string, storedPath: string) => string;
  loadOVI: (key: string, cat: Catalog) => Graph | null;
  loadPolymorphic?: (key: string) => Polymorphic | null;
  loadTypeDefinition?: (key: string) => TypeDefinition | null;
}

/** An entry of the hierarchy's Error list: the OVI, the reason, and the object it is about when there is one. */
export interface HierarchyError {
  vi: string;
  motivo: string;
  node?: string;
}

/** A hierarchy as `loadHierarchy` loads it. */
export interface Hierarchy {
  root: string;
  ovis: Map<string, LoadedOvi | LoadedPolymorphic>;
  typeDefinitions: Map<string, TypeDefinition | null>;
  errors: HierarchyError[];
}

/**
 * Loads the hierarchy under `rootKey`. Returns `{ root, ovis, typeDefinitions, errors }`: `ovis`
 * maps each key to `{ key, g, cat }` (callees before callers), or for a
 * polymorphic OVI to `{ key, polymorphic, instances }` with each instance's
 * entry (null if it could not be loaded); `typeDefinitions` maps the key of each
 * `.octl` followed to what it holds, or null when it is missing; `errors` lists the
 * OVIs that could not be loaded, those in a cycle of calls that cannot be recursive
 * (DT-180), and each object whose type definition is missing (DT-096 §3).
 */
export function loadHierarchy(rootKey: string, baseCatalog: Catalog, { resolvePath, loadOVI, loadPolymorphic = () => null, loadTypeDefinition = () => null }: HierarchyLoaders): Hierarchy {
  const ovis = new Map<string, LoadedOvi | LoadedPolymorphic>();
  const typeDefinitions = new Map<string, TypeDefinition | null>();
  const loading = new Set<string>();
  const errors: HierarchyError[] = [];
  const fail = (vi: string, motivo: string) => {
    if (!errors.some((e) => e.vi === vi && e.motivo === motivo)) errors.push({ vi, motivo });
  };
  const loadPolymorphicOVI = (key: string, callerKey: string | null): LoadedPolymorphic | null => {
    const polymorphic = loadPolymorphic(key);
    if (!polymorphic) {
      fail(callerKey ?? key, `The polymorphic OVI "${key}" cannot be found.`);
      return null;
    }
    // An instance is an OVI: a polymorphic OVI's instances are not polymorphic themselves.
    const instances = polymorphic.instances.map((instance) => load(resolvePath(key, instance.path), key) as LoadedOvi | null);
    const entry: LoadedPolymorphic = { key, polymorphic, instances };
    ovis.set(key, entry);
    return entry;
  };
  // A missing `.octl` breaks the OVI that follows it, once per object, as LabVIEW's Error list (DT-096 §3).
  const loadTypeDefinitionsOf = (oviKey: string, g: Graph) => {
    for (const node of typeDefinitionInstances(g)) {
      const definitionKey = resolvePath(oviKey, node.config!.typedef!.path);
      if (!typeDefinitions.has(definitionKey)) typeDefinitions.set(definitionKey, loadTypeDefinition(definitionKey));
      if (!typeDefinitions.get(definitionKey)) errors.push({ vi: oviKey, motivo: missingTypeDefinitionReason(node.label?.text), node: node.name });
    }
  };
  // A global a Global Variable links (DT-116): loaded as any OVI, but a missing one is the node's error ("Global OVI is
  // missing", core/model/global-variable.ts), not the hierarchy's.
  const loadGlobal = (key: string, callerKey: string): FoundOvi => (ovis.has(key) ? ovis.get(key) : load(key, callerKey, { missingIsTheCallersError: true }));
  // An OVI that calls itself (DT-180) asks for its own connector while it is being read: it is read apart, without what
  // it calls, and what is found then is filled in once the whole OVI is.
  const recursive = new Map<string, LoadedOvi>();
  const connectorOfLoading = (key: string): LoadedOvi | null => {
    const known = recursive.get(key);
    if (known) return known;
    const cat = conSubOVIs(baseCatalog, () => null, () => null);
    const g = loadOVI(key, cat);
    if (!g) return null;
    const entry: LoadedOvi = { key, g, cat };
    recursive.set(key, entry);
    return entry;
  };
  const load = (key: string, callerKey: string | null, { missingIsTheCallersError = false } = {}): LoadedOvi | LoadedPolymorphic | null => {
    if (ovis.has(key)) return ovis.get(key)!;
    if (isPolymorphicPath(key)) return loadPolymorphicOVI(key, callerKey);
    if (loading.has(key)) {
      // A cycle goes through a caller: the root has none and is loaded first.
      return connectorOfLoading(key);
    }
    loading.add(key);
    const findGlobal = (relativePath: string | undefined) => (relativePath == null ? null : loadGlobal(resolvePath(key, relativePath), key));
    // A subOVI node names its callee (`config.vi`); one that names none finds nothing at the path it resolves to.
    const cat = conSubOVIs(baseCatalog, (relativePath) => load(resolvePath(key, relativePath!), key), findGlobal);
    const g = loadOVI(key, cat);
    if (!g) {
      loading.delete(key);
      if (!missingIsTheCallersError) fail(callerKey ?? key, `The OVI "${key}" cannot be found.`);
      return null;
    }
    // Subvi and global nodes whose ports nobody asked for while reading (no wires) are loaded too.
    // `conSubOVIs` gave the catalog both finders.
    for (const node of g.nodos.filter((n) => n.tipo === "subvi")) cat.findSubOVI!(node.config?.vi as string | undefined);
    for (const node of linkedStaticReferences(g)) cat.findSubOVI!(node.config!.vi as string);
    // What is not there is the error of opening it, when the program runs.
    for (const path of constantPathsOpened(g)) cat.findGlobal!(path);
    for (const node of g.nodos.filter((n) => n.tipo === GLOBAL_VARIABLE)) cat.findGlobal!(node.config?.global as string | undefined);
    loadTypeDefinitionsOf(key, g);
    loading.delete(key);
    const entry: LoadedOvi = Object.assign(recursive.get(key) ?? {}, { key, g, cat });
    ovis.set(key, entry);
    return entry;
  };
  load(rootKey, null);
  if (recursive.size > 0) {
    for (const ovi of [...ovis.values()].filter(isLoadedOvi)) {
      const problem = recursionProblem(ovi);
      if (problem) fail(ovi.key!, problem);
    }
  }
  return { root: rootKey, ovis, typeDefinitions, errors };
}
