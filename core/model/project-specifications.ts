// The build specifications of a project (DT-145 step 9): finding, adding and changing the items of kind `exe` under Build
// Specifications, and keeping their startup OVI in step with the items of the tree. Pure, as core/model/project-tree.ts.

import { ITEM_KINDS, inFileOrder, itemsWithPaths, myComputer } from "./project.ts";
import type { ApplicationSpecification } from "./build-specification.ts";
import type { Project, ProjectItem } from "./project.ts";

/** An item of kind `exe`. */
export type SpecificationItem = ProjectItem & { application: ApplicationSpecification };

const isSpecification = (item: ProjectItem): item is SpecificationItem => item.kind === ITEM_KINDS.EXE;

/** The specifications of the project, in the tree's order. */
export const specificationsOf = (project: Project): SpecificationItem[] => (myComputer(project)?.items?.find((item) => item.kind === ITEM_KINDS.BUILD)?.items ?? []).filter(isSpecification);

/** The project with the items under Build Specifications changed by `change`, in the tree's order. */
function withSpecifications(project: Project, change: (items: ProjectItem[]) => ProjectItem[]): Project {
  const inBuild = (item: ProjectItem): ProjectItem => (item.kind === ITEM_KINDS.BUILD ? { ...item, items: inFileOrder(change(item.items ?? [])) } : item);
  return { ...project, items: project.items.map((item) => (item.kind === ITEM_KINDS.TARGET ? { ...item, items: item.items!.map(inBuild) } : item)) };
}

/** The project with a new specification called `name`. */
export const addSpecification = (project: Project, name: string, application: ApplicationSpecification): Project => withSpecifications(project, (items) => [...items, { name, kind: ITEM_KINDS.EXE, application }]);

/** The project with the specification `name` replaced, under `newName`; the same project when there is none. */
export function changeSpecification(project: Project, name: string, newName: string, application: ApplicationSpecification): Project {
  if (!specificationsOf(project).some((item) => item.name === name)) return project;
  return withSpecifications(project, (items) => items.map((item) => (isSpecification(item) && item.name === name ? { ...item, name: newName, application } : item)));
}

/** The project whose specifications start `renamed` where they started `from`; with none, they are left with no startup OVI. */
function withStartupMoved(project: Project, from: string, renamed?: string): Project {
  const moved = ({ startup: _old, ...application }: ApplicationSpecification): ApplicationSpecification => ({ ...application, ...(renamed !== undefined && { startup: renamed }) });
  return withSpecifications(project, (items) => items.map((item) => (isSpecification(item) && item.application.startup === from ? { ...item, application: moved(item.application) } : item)));
}

/**
 * `after`, an edit of `before`, with its specifications following it: an OVI that left the project starts nothing any more,
 * and the one renamed from `renamed.from` to `renamed.to` is still the one that starts.
 */
export function followedBySpecifications(before: Project, after: Project, renamed?: { from: string; to: string }): Project {
  if (after === before) return after;
  const pathsAfter = new Set(itemsWithPaths(after).map((item) => item.path));
  const startups = new Set(specificationsOf(after).map((item) => item.application.startup));
  const gone = itemsWithPaths(before).filter((item) => startups.has(item.path) && !pathsAfter.has(item.path));
  return gone.reduce((project, { path }) => withStartupMoved(project, path!, path === renamed?.from ? renamed?.to : undefined), after);
}
