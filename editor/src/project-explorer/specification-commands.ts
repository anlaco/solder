// What the Project Explorer's page does with the build specifications (DT-145 step 9): it asks the main process for their
// dialog, to build, to run and to find an application, and puts in the tree what comes back.

import * as Edit from "./specification-edit.ts";
import type { VersionNumbers } from "../../../core/model/build-specification.ts";
import type { SourceRow, SpecificationAnswer } from "../build-specification/specification-state.ts";
import type { ExplorerState } from "./specification-edit.ts";

interface ProjectBridge {
  saveForSpecification(): Promise<boolean>;
  editSpecification(name: string | null, rows: SourceRow[]): Promise<SpecificationAnswer | null>;
  build(name: string): Promise<VersionNumbers | null>;
  runApplication(name: string): void;
  exploreApplication(name: string): void;
}

interface Deps {
  getState(): ExplorerState;
  /** Shows the next state and says the project changed. */
  edited(state: ExplorerState): void;
  solder?: { project: ProjectBridge };
}

export function createSpecificationCommands({ getState, edited, solder }: Deps) {
  const project = solder?.project;

  async function build(name: string): Promise<void> {
    const version = await project?.build(name);
    if (version) edited(Edit.specificationBuilt(getState(), name, version));
  }

  /** The dialog on the specification `name`, or on a new one for null; its Build button builds it once it is stored. */
  async function openProperties(name: string | null): Promise<void> {
    const answer = await project?.editSpecification(name, Edit.sourceRows(getState()));
    if (!answer) return;
    edited(Edit.specificationSaved(getState(), name, answer.name, answer.application));
    if (answer.build) await build(answer.name);
  }

  /** Saving the project the first time changes its stored paths, so the dialog's rows are read after. */
  async function newApplication(): Promise<void> {
    if (await project?.saveForSpecification()) await openProperties(null);
  }

  const onSelected = (act: (name: string) => unknown) => (): void => {
    const name = Edit.selectedSpecification(getState());
    if (name !== null) act(name);
  };

  return {
    newApplication,
    applicationProperties: onSelected(openProperties),
    buildApplication: onSelected(build),
    runApplication: onSelected((name) => project?.runApplication(name)),
    exploreApplication: onSelected((name) => project?.exploreApplication(name)),
  };
}
