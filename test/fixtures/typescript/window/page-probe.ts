// A window's module served as TypeScript by the scheme (DT-135 step 4.1). It reports in its title what ran: an
// imported .ts, a Web Worker from a .ts, and the line an error thrown here names, which must be the line written.

import { square } from "./page-square.ts";

function lineOfThrow(): number {
  try {
    const thrown: Error = new Error("thrown on the marked line"); // MARK: the error's line
    throw thrown;
  } catch (error) {
    const stack: string = (error as Error).stack ?? "";
    const frame = /page-probe\.ts:(\d+):\d+/.exec(stack);
    return frame ? Number(frame[1]) : -1;
  }
}

function workerAnswer(): Promise<number> {
  const worker = new Worker(new URL("./page-worker.ts", import.meta.url), { type: "module" });
  return new Promise((resolve) => worker.addEventListener("message", (event: MessageEvent<number>) => resolve(event.data)));
}

const report = { imported: square(6), worker: await workerAnswer(), errorLine: lineOfThrow() };
document.title = `REPORT ${JSON.stringify(report)}`;
