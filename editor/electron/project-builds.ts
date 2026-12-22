// The build specifications of an open project (DT-145 step 9): what the Project Explorer's page asks for them. The page
// edits the tree (project-explorer-edit.mjs); here a stored path becomes a path of the disk, the dialog is shown, and an
// application is built, run or found. Electron is given from outside (`host`).

import { existsSync } from "node:fs";
import path from "node:path";

import { FIRST_VERSION, NEW_TARGET_FILENAME, defaultDestination, newSpecificationName, nextVersion } from "../../core/model/build-specification.ts";
import { specificationsOf } from "../../core/model/project-specifications.ts";
import { readProject } from "../../core/model/project.ts";
import { projectItemPath, storedProjectPath } from "./project-paths.mjs";
import { projectName } from "./project-registry.mjs";
import type { ApplicationSpecification, VersionNumbers } from "../../core/model/build-specification.ts";
import type { SpecificationAnswer, SpecificationRequest, SourceRow } from "../src/build-specification/specification-state.ts";
import type { createApplicationBuilds } from "./application-builds.ts";
import type { BuildOrder } from "./build-process.ts";

/** An open project, as project-registry.mjs keeps it. */
export interface ProjectEntry {
  path: string | null;
  untitledNumber: number | null;
  current: string;
}

export interface ProjectBuildsHost<Owner> {
  builds: ReturnType<typeof createApplicationBuilds>;
  /** Shows the Properties dialog; null when it was cancelled. */
  editSpecification(request: SpecificationRequest, owner?: Owner): Promise<SpecificationAnswer | null>;
  /** The texts of the OVI at `key` and of every OVI it calls, as they are in the editor. */
  oviTexts(key: string): Promise<Record<string, string>>;
  /** What a build needs of this Solder. */
  buildSettings(): Pick<BuildOrder, "programsFolder" | "panelStyle" | "solder" | "oviLibRoot">;
  run(program: string): void;
  explore(folder: string): void;
  say(owner: Owner | undefined, title: string, message: string): void;
}

const EXECUTABLE_EXTENSION = process.platform === "win32" ? ".exe" : "";
const NO_STARTUP = "The build specification has no startup OVI. Choose one in Source Files, in its Properties, before building the application.";
const notBuilt = (missing: string): string => `The application is not built yet: choose Build first. There is no ${missing}`;

export function createProjectBuilds<Owner>(host: ProjectBuildsHost<Owner>) {
  const specificationNamed = (entry: ProjectEntry, name: string) => specificationsOf(readProject(entry.current)).find((item) => item.name === name)?.application;
  const onDisk = (entry: ProjectEntry, stored: string): string => path.resolve(projectItemPath(entry.path, stored));

  /** What a new specification of `entry` starts with; its destination is stored as the file will hold it. */
  function newApplication(entry: ProjectEntry, name: string): ApplicationSpecification {
    return { targetFilename: NEW_TARGET_FILENAME, destination: defaultDestination(projectName(entry), name), version: [...FIRST_VERSION], autoIncrement: true };
  }

  /**
   * The Properties dialog on the specification `name`, or on a new one for null, with the OVIs of `rows` to choose from:
   * the specification to store, or null when it was cancelled.
   */
  async function edit(entry: ProjectEntry, name: string | null, rows: SourceRow[], owner?: Owner): Promise<SpecificationAnswer | null> {
    const names = specificationsOf(readProject(entry.current)).map((item) => item.name);
    const shownName = name ?? newSpecificationName(names);
    const stored = name === null ? newApplication(entry, shownName) : specificationNamed(entry, name);
    if (!stored) return null;
    const application = { ...stored, destination: onDisk(entry, stored.destination) };
    const answer = await host.editSpecification({ name: shownName, application, otherNames: names.filter((other) => other !== name), rows }, owner);
    // A path typed with no folder before it is from the project's.
    return answer && { ...answer, application: { ...answer.application, destination: storedProjectPath(entry.path, onDisk(entry, answer.application.destination)) } };
  }

  /** Builds the specification `name`: the version it is left with, or null when nothing was built. */
  async function build(entry: ProjectEntry, name: string): Promise<VersionNumbers | null> {
    const application = specificationNamed(entry, name);
    if (!application) return null;
    if (application.startup === undefined) {
      host.builds.showErrors(name, [NO_STARTUP]);
      return null;
    }
    const ovi = projectItemPath(entry.path, application.startup);
    const built = await host.builds.build(name, {
      ovi, texts: await host.oviTexts(ovi), name: application.targetFilename, outputFolder: onDisk(entry, application.destination), version: application.version.join("."), ...host.buildSettings(),
    });
    if (!built) return null;
    return application.autoIncrement ? nextVersion(application.version) : application.version;
  }

  /** The program and the folder of the specification `name`. */
  function placeOf(entry: ProjectEntry, name: string) {
    const application = specificationNamed(entry, name);
    if (!application) return null;
    const folder = onDisk(entry, application.destination);
    return { folder, program: path.join(folder, `${application.targetFilename}${EXECUTABLE_EXTENSION}`) };
  }

  function run(entry: ProjectEntry, name: string, owner?: Owner): void {
    const place = placeOf(entry, name);
    if (place && existsSync(place.program)) host.run(place.program);
    else if (place) host.say(owner, name, notBuilt(place.program));
  }

  function explore(entry: ProjectEntry, name: string, owner?: Owner): void {
    const place = placeOf(entry, name);
    if (place && existsSync(place.folder)) host.explore(place.folder);
    else if (place) host.say(owner, name, notBuilt(place.folder));
  }

  return { edit, build, run, explore };
}
