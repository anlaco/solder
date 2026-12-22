// What the Properties dialog of a build specification shows and decides (DT-145 step 9). Pure: the page only turns DOM
// events into these calls. Measured in LabVIEW 2026 Q3 (labview-captures/reports/2026-12-22-build-specification-dialog.md).

import { LARGEST_VERSION_NUMBER } from "../../../core/model/build-specification.ts";
import { pageOf } from "./specification-pages.ts";
import type { ApplicationSpecification, VersionNumbers } from "../../../core/model/build-specification.ts";
import type { PageId } from "./specification-pages.ts";

/** A row of the project's tree in Source Files; only one with a `path` can start the application. */
export interface SourceRow {
  label: string;
  depth: number;
  path?: string;
}

/** What the dialog opens with. The destination is the folder's whole path, as LabVIEW shows it. */
export interface SpecificationRequest {
  name: string;
  application: ApplicationSpecification;
  /** The names of the project's other specifications. */
  otherNames: string[];
  rows: SourceRow[];
}

/** What it closes with; `build` when its Build button was pressed. */
export interface SpecificationAnswer {
  name: string;
  application: ApplicationSpecification;
  build: boolean;
}

export interface SpecificationState extends SpecificationRequest {
  page: PageId;
  /** The name the destination was last made to follow. */
  followedName: string;
  /** The path of the row selected in Project Files, and whether the startup OVI is selected in its list. */
  selectedPath: string | null;
  startupSelected: boolean;
  /** The question of a specification with no startup OVI, open over the dialog; and what is wrong with a field. */
  asksAboutStartup: boolean;
  problem: string | null;
}

/** LabVIEW's question, asked by OK, in Solder's words. */
export const NO_STARTUP_QUESTION = "This application has no startup OVI, and cannot be built until one is chosen in Source Files. Do you want to continue?";

export const initialState = (request: SpecificationRequest): SpecificationState => ({
  ...request, page: "information", followedName: request.name, selectedPath: null, startupSelected: false, asksAboutStartup: false, problem: null,
});

/** The first page is the one LabVIEW opens on; a greyed one does nothing. */
export const selectPage = (state: SpecificationState, page: PageId): SpecificationState => (pageOf(page).reason ? state : { ...state, page });

const withApplication = (state: SpecificationState, changes: Partial<ApplicationSpecification>): SpecificationState => ({ ...state, application: { ...state.application, ...changes } });

export type TextField = "name" | "targetFilename" | "destination" | "description";
/** What was wrong is no longer said once a field changes. */
export const typeText = (state: SpecificationState, field: TextField, text: string): SpecificationState => withField({ ...state, problem: null }, field, text);
const withField = (state: SpecificationState, field: TextField, text: string): SpecificationState => (field === "name" ? { ...state, name: text } : withApplication(state, { [field]: text }));

const LAST_FOLDER = /[^/\\]+(?=[/\\]*$)/;
/** The name was left: the destination's last folder follows it while it is the name's (measured: it follows; the target filename does not). */
export function leaveName(state: SpecificationState): SpecificationState {
  const { name, followedName, application } = state;
  if (!name.trim() || name === followedName) return state;
  const followed = { ...state, followedName: name };
  if (application.destination.match(LAST_FOLDER)?.[0] !== followedName) return followed;
  // A function, since a `$` in the name is only a character.
  return withApplication(followed, { destination: application.destination.replace(LAST_FOLDER, () => name) });
}

// ——— Source Files ———

export const selectRow = (state: SpecificationState, path: string | null): SpecificationState => ({ ...state, selectedPath: path, startupSelected: false });
export const selectStartup = (state: SpecificationState): SpecificationState => ({ ...state, selectedPath: null, startupSelected: state.application.startup !== undefined });

export const canAddStartup = ({ selectedPath, application }: SpecificationState): boolean => selectedPath !== null && selectedPath !== application.startup;

/** The right arrow: the selected OVI starts the application, in place of the one that did, since an application runs one. */
export const addStartup = (state: SpecificationState): SpecificationState => (canAddStartup(state) ? withApplication({ ...state, selectedPath: null }, { startup: state.selectedPath! }) : state);

/** The left arrow: no OVI starts it. */
export function removeStartup(state: SpecificationState): SpecificationState {
  if (!state.startupSelected) return state;
  const { startup: _removed, ...application } = state.application;
  return { ...state, application, startupSelected: false };
}

// ——— Version Information ———

/** The part `index` of the version typed as `text`; what is not a number is left out. */
export function typeVersion(state: SpecificationState, index: number, text: string): SpecificationState {
  const number = Math.min(Number(text.replace(/\D/g, "")), LARGEST_VERSION_NUMBER);
  return withApplication(state, { version: state.application.version.map((part, place) => (place === index ? number : part)) as VersionNumbers });
}

export const toggleAutoIncrement = (state: SpecificationState): SpecificationState => withApplication(state, { autoIncrement: !state.application.autoIncrement });

// ——— OK and Build ———

/** A program's name is a file's: not a path, nor what Windows does not take, so that a project works on both. */
const NOT_IN_A_FILENAME = /[<>:"/\\|?*\u0000-\u001f]|[. ]$/;

function problemOf({ name, application, otherNames }: SpecificationState): string | null {
  if (!name.trim()) return "The build specification has no name.";
  // The default destination has it as a folder.
  if (NOT_IN_A_FILENAME.test(name)) return `"${name}" cannot name a build specification: its folder takes the name.`;
  if (otherNames.some((other) => other.toLowerCase() === name.toLowerCase())) return `The project already has a build specification named "${name}".`;
  if (!application.targetFilename.trim() || NOT_IN_A_FILENAME.test(application.targetFilename)) return `"${application.targetFilename}" cannot be the name of a program.`;
  if (!application.destination.trim()) return "The build specification has no destination directory.";
  return null;
}

/** What a press of OK or Build gives: the dialog closes with `answer`, or stays as `state`. */
export interface Accepted {
  state: SpecificationState;
  answer?: SpecificationAnswer;
}

const answerOf = ({ name, application }: SpecificationState, build: boolean): SpecificationAnswer => ({ name, application, build });

/** OK, and Build, which needs a startup OVI. What is wrong is said on the page that has it. */
export function accept(current: SpecificationState, build: boolean): Accepted {
  const state = { ...leaveName(current), problem: null };
  const problem = problemOf(state);
  if (problem) return { state: { ...state, page: "information", problem } };
  if (state.application.startup === undefined) return { state: { ...state, page: "source-files", asksAboutStartup: !build, problem: build ? "Choose the startup OVI before building the application." : null } };
  return { state, answer: answerOf(state, build) };
}

/** Yes keeps the specification with no startup OVI; No goes back to the dialog. */
export function answerQuestion(state: SpecificationState, yes: boolean): Accepted {
  const closed = { ...state, asksAboutStartup: false };
  return yes ? { state: closed, answer: answerOf(state, false) } : { state: closed };
}
