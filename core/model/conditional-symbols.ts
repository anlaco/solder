// The symbols a Conditional Disable Structure asks about (DT-150): what the diagram is compiled for. Their names are those LabVIEW offers for
// a VI outside a project, and the values, on Linux, what it answers (measured in LabVIEW 2026 Q3,
// labview-captures/reports/2026-12-24-disable-structures.md Q7, Q8); on Windows and macOS, what NI's help says (unverified in LabVIEW).
// Values are texts and are compared as such, upper and lower case told apart.

/** A symbol's name → its value. */
export type ConditionalSymbols = Readonly<Record<string, string>>;

/** The symbols the Configure Condition dialog offers, in its order. */
export const SYMBOL_NAMES: readonly string[] = ["TARGET_TYPE", "TARGET_BITNESS", "RUN_TIME_ENGINE", "OS", "CPU"];

const LINUX = { TARGET_TYPE: "Unix", OS: "Linux" };
const SYSTEMS: Readonly<Record<string, { TARGET_TYPE: string; OS: string }>> = { linux: LINUX, win32: { TARGET_TYPE: "Windows", OS: "Win" }, darwin: { TARGET_TYPE: "Mac", OS: "Mac" } };

/** The symbols of a program for `platform` (Node's name of it), a built application's when `inApplication`. Solder runs on 64-bit systems only. */
export function symbolsFor(platform: string, inApplication = false): ConditionalSymbols {
  return { ...(SYSTEMS[platform] ?? LINUX), TARGET_BITNESS: "64", RUN_TIME_ENGINE: inApplication ? "True" : "False", CPU: "x64" };
}

/** The platform this code runs on: Node's name of it, or what the page's browser says of itself. */
export function currentPlatform(): string {
  const { process, navigator } = globalThis as { process?: { platform?: string }; navigator?: { userAgent?: string } };
  if (process?.platform) return process.platform;
  const agent = navigator?.userAgent ?? "";
  if (agent.includes("Windows")) return "win32";
  return agent.includes("Mac OS") ? "darwin" : "linux";
}
