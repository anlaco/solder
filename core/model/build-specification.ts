// The build specification of an application (DT-145 step 9): what an item of kind `exe` under Build Specifications
// holds, as LabVIEW's `.lvproj` keeps an `Item` of `Type="EXE"`. Its name is the item's; only what Solder uses is written.
// The defaults are LabVIEW 2026 Q3's (labview-captures/reports/2026-12-22-build-specification-dialog.md). Pure.

/** Major, minor, fix and build, as LabVIEW's Version Information page shows them. */
export type VersionNumbers = [major: number, minor: number, fix: number, build: number];

export interface ApplicationSpecification {
  /** The user's comment (DT-100 §6). */
  comment?: string;
  /** What the application's program is called, with no extension. */
  targetFilename: string;
  /** The folder it is built in, stored as an item's path is (DT-099 §3). */
  destination: string;
  /** The user's text about the specification. */
  description?: string;
  /** The stored path of the OVI that runs when the application opens; none until it is chosen. */
  startup?: string;
  version: VersionNumbers;
  /** Whether each build raises the version's last number. */
  autoIncrement: boolean;
}

/** The name of a new specification; the next ones are "My Application2", "My Application3"… (measured, with no space). */
export const NEW_SPECIFICATION_NAME = "My Application";
export const NEW_TARGET_FILENAME = "Application";
export const FIRST_VERSION: Readonly<VersionNumbers> = Object.freeze([1, 0, 0, 0]);

/** The largest number of a version's part: Windows keeps each in 16 bits. */
export const LARGEST_VERSION_NUMBER = 0xffff;

/** LabVIEW's default destination is `../builds/<project>/<specification>`, from the project's folder. */
const BUILDS_FOLDER = "builds";
const PROJECT_FILE_EXTENSION = /\.sdproj$/i;
export const defaultDestination = (projectName: string, specificationName: string): string => `../${BUILDS_FOLDER}/${projectName.replace(PROJECT_FILE_EXTENSION, "")}/${specificationName}`;

/** The first name of a new specification that none of `taken` has, whatever the case. */
export function newSpecificationName(taken: string[]): string {
  const used = new Set(taken.map((name) => name.toLowerCase()));
  let name = NEW_SPECIFICATION_NAME;
  for (let number = 2; used.has(name.toLowerCase()); number++) name = `${NEW_SPECIFICATION_NAME}${number}`;
  return name;
}

export const versionText = (version: Readonly<VersionNumbers>): string => version.join(".");
const versionFromText = (text: string): VersionNumbers => text.split(".").map(Number) as VersionNumbers;

/** The version after a build: the last number one more (measured: 1.0.0.3 after three builds); it stays at the largest. */
export const nextVersion = ([major, minor, fix, build]: Readonly<VersionNumbers>): VersionNumbers => [major, minor, fix, Math.min(build + 1, LARGEST_VERSION_NUMBER)];

/** The specification as the `.sdproj` holds it. */
export function applicationToFile({ comment, targetFilename, destination, description, startup, version, autoIncrement }: ApplicationSpecification): Record<string, unknown> {
  return {
    ...(comment !== undefined && { comment }),
    "target-filename": targetFilename,
    destination,
    ...(description && { description }),
    ...(startup !== undefined && { startup }),
    version: versionText(version),
    "auto-increment-version": autoIncrement,
  };
}

/** The specification read from the file, already checked against its schema: any JSON object. */
export function applicationFromFile(file: any): ApplicationSpecification {
  return {
    ...(file.comment !== undefined && { comment: file.comment }),
    targetFilename: file["target-filename"],
    destination: file.destination,
    ...(file.description && { description: file.description }),
    ...(file.startup !== undefined && { startup: file.startup }),
    version: versionFromText(file.version),
    autoIncrement: file["auto-increment-version"],
  };
}
