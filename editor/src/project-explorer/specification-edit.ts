// Editing the project's build specifications from the Project Explorer's tree (DT-145 step 9): what a new or changed one
// does to the window's state, and the OVIs its Properties dialog offers. Pure, as project-explorer-edit.mjs.

import { ITEM_KINDS } from "../../../core/model/project.ts";
import { itemAt } from "../../../core/model/project-tree.ts";
import { addSpecification, changeSpecification, specificationsOf } from "../../../core/model/project-specifications.ts";
import { followEdit } from "./project-explorer-edit.mjs";
import { ROW_KINDS, itemNodesOf, placeOfKey, storedPathOfRow } from "./project-explorer-state.mjs";
import type { ApplicationSpecification, VersionNumbers } from "../../../core/model/build-specification.ts";
import type { Project } from "../../../core/model/project.ts";
import type { SourceRow } from "../build-specification/specification-state.ts";

/** What this needs of the window's state (project-explorer-state.mjs). */
export interface ExplorerState {
  project: Project;
  selected: string;
}

/** The name of the selected row's specification, or null. */
export function selectedSpecification(state: ExplorerState): string | null {
  const item = itemAt(state.project, placeOfKey(state.selected));
  return item?.kind === ITEM_KINDS.EXE ? item.name : null;
}

/** Where the specification `name` is in the tree. */
function placeOf(project: Project, name: string): number[] {
  const target = project.items.findIndex((item) => item.kind === ITEM_KINDS.TARGET);
  const build = project.items[target]!.items!.findIndex((item) => item.kind === ITEM_KINDS.BUILD);
  return [target, build, project.items[target]!.items![build]!.items!.findIndex((item) => item.name === name)];
}

/** The specification `name`, or a new one for null, becomes `newName` with `application`, selected and in sight. */
export function specificationSaved<State extends ExplorerState>(state: State, name: string | null, newName: string, application: ApplicationSpecification): State {
  const project = name === null ? addSpecification(state.project, newName, application) : changeSpecification(state.project, name, newName, application);
  if (project === state.project) return state;
  const place = placeOf(project, newName);
  return followEdit(state, project, { select: place, open: place.slice(0, -1) }) as State;
}

/** The specification `name` was built and is left with `version`. The selection stays where the user has it by now. */
export function specificationBuilt<State extends ExplorerState>(state: State, name: string, version: VersionNumbers): State {
  const application = specificationsOf(state.project).find((item) => item.name === name)?.application;
  if (!application || application.version.join() === version.join()) return state;
  return { ...state, project: changeSpecification(state.project, name, name, { ...application, version }) };
}

interface TreeNode {
  key: string;
  kind: string;
  icon?: string;
  label: string;
}

/** The rows of a tree that stay out of Project Files. */
const LEFT_OUT = new Set<string>([ROW_KINDS.PROJECT, ROW_KINDS.DEPENDENCIES, ROW_KINDS.BUILD, ROW_KINDS.EXE, ROW_KINDS.DEPENDENCY_LIBRARY, ROW_KINDS.DEPENDENCY_OVI, ROW_KINDS.DEPENDENCY_TYPE_DEFINITION]);
/** An OVI's own file: a control and a polymorphic OVI are items of the same kind, and neither runs. */
const RUNS = /\.(ovi|sdg|qvi)$/i;

/** The project's items as Source Files shows them, those that can start an application with their stored path. */
export function sourceRows(state: ExplorerState): SourceRow[] {
  return (itemNodesOf(state) as TreeNode[]).filter(({ kind }) => !LEFT_OUT.has(kind)).map(({ key, label }) => {
    const path: string | undefined = storedPathOfRow(state, key);
    // The project's own row, which every key begins with, is not shown.
    return { label, depth: key.split("/").length - 2, ...(path !== undefined && RUNS.test(path) && { path }) };
  });
}
