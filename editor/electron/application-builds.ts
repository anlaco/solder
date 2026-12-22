// The builds of the editor (DT-145 step 9): each in a process of its own (build-process.ts), with LabVIEW's two windows,
// "Build status" while it goes on and "Build Errors" if it fails
// (labview-captures/reports/2026-12-22-build-specification-dialog.md Q8). Electron is given from outside (`host`), so the
// rules are tried without it (test/editor/application-builds.test.mjs).

import path from "node:path";

import type { BuildStage } from "../../application/build/build-ovi.ts";
import type { BuildStatus } from "../src/build-status/build-status-view.ts";
import type { BuildOrder, BuildReport } from "./build-process.ts";

/** A window of a build, as the host gives it. */
export interface StatusWindow {
  show(status: BuildStatus): void;
  close(): void;
}

/** A build process: what it says, its end, and how to end it. */
export interface BuildProcess {
  start(order: BuildOrder): void;
  onReport(listener: (report: BuildReport) => void): void;
  onExit(listener: () => void): void;
  kill(): void;
}

export interface BuildHost {
  fork(): BuildProcess;
  /** Opens a window of `kind`; `onPress` hears its buttons, and "close" when the user closes it. */
  openWindow(kind: "status" | "errors", onPress: (action: string) => void): StatusWindow;
  explore(folder: string): void;
}

const STAGE_TEXT: Record<BuildStage, (ovi: string) => string> = {
  loading: (ovi) => `Loading ${ovi}...`,
  building: () => "Building the application...",
};
const STARTING = "Starting the build...";
const ENDED_ALONE = "The process that builds the application ended without saying why. Build it again.";
const PATH_ON_DIAGRAM = "A library whose path is wired on a diagram is not in the application: it has to be where that path says.";

/** What whoever delivers the application has to know, as Build status says it. */
function warningsOf({ systemLibraries, pathsFromDiagram }: Extract<BuildReport, { built: unknown }>["built"]): string[] {
  const libraries = systemLibraries.length ? [`It needs these libraries of the system: ${systemLibraries.join(", ")}.`] : [];
  return [...libraries, ...(pathsFromDiagram ? [PATH_ON_DIAGRAM] : [])];
}

export function createApplicationBuilds(host: BuildHost) {
  /** The folders being built: two builds into one would mix their files. */
  const building = new Set<string>();

  function showErrors(name: string, reasons: string[]): void {
    const window = host.openWindow("errors", () => window.close());
    window.show({ phase: "failed", name, reasons });
  }

  /** Builds `order` for the specification `name`; whether it was built. A failure is shown here. */
  function build(name: string, order: BuildOrder): Promise<boolean> {
    const folder = path.resolve(order.outputFolder);
    if (building.has(folder)) return Promise.resolve(false);
    building.add(folder);
    return new Promise((resolve) => {
      let ended = false;
      const buildProcess = host.fork();
      const window = host.openWindow("status", (action) => {
        if (action === "explore") host.explore(folder);
        // Cancel, and closing the window, end a build that goes on.
        if (!ended) end(false);
        window.close();
      });
      const end = (built: boolean) => {
        ended = true;
        building.delete(folder);
        buildProcess.kill();
        resolve(built);
      };
      const fail = (reasons: string[]) => {
        end(false);
        window.close();
        showErrors(name, reasons);
      };
      window.show({ phase: "building", name, message: STARTING });
      buildProcess.onReport((report) => {
        if (ended) return;
        if ("stage" in report) return window.show({ phase: "building", name, message: STAGE_TEXT[report.stage](path.basename(order.ovi)) });
        if ("failed" in report) return fail(report.failed);
        end(true);
        window.show({ phase: "done", name, folder, warnings: warningsOf(report.built) });
      });
      buildProcess.onExit(() => {
        if (!ended) fail([ENDED_ALONE]);
      });
      buildProcess.start(order);
    });
  }

  return { build, showErrors };
}
