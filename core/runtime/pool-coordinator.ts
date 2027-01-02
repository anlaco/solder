// The coordinator of a Run on a pool of threads (DT-063 §9-11), each behind a port (pool-thread.mjs). The threads take the module and the
// memory once and then run as many rounds as the Run has: one, or those of Run Continuously (DT-160), which costs a message a thread.

import { HEADER } from "../compiler/scheduler-layout.ts";
import { SCHEDULER } from "../compiler/memory-map.ts";
import { memoryAccess } from "./memory-access.mjs";
import { sharedClock } from "./run-clock.mjs";

/** How often the coordinator passes over the panel while a pool runs: about one frame of the display (unverified in LabVIEW). */
const DISPLAY_PASS_MS = 16;

/** What the coordinator calls of the module (pool-scheduler.ts SCHEDULER_EXPORTS). */
interface SchedulerExports {
  prepare_run(threads: number, now: number): void;
  request_abort(): void;
  drain_finished(thread: number): number;
  is_stopped(clump: number): number;
  wake_external(thread: number, clump: number, answer: number): void;
}

/** What a thread of the pool says (pool-thread.mjs). */
interface ThreadMessage {
  externalWait?: { name: string; clump: number; args: unknown[] };
  debugValue?: [node: number, output: number, value: unknown];
  /** The record of a question to the user that is taken back (DT-189). */
  takenBack?: number;
  error?: { message: string; abortado: boolean };
}

/** A port to a thread: Node's or the page's MessagePort. */
interface ThreadPort {
  onmessage: ((event: { data: ThreadMessage }) => void) | null;
  postMessage(message: object): void;
  close(): void;
}

export interface PoolOptions {
  exports: SchedulerExports;
  engine: { name: string; forThreads(bytes: Uint8Array, memory: unknown): Promise<unknown>; shareWithThreads(memory: unknown): void };
  memory: unknown;
  bytes: Uint8Array;
  /** What each thread needs of the compiled OVI, and the rules it reads paths with. */
  threadStart: object;
  ports: ThreadPort[];
  externalWaits: Record<string, (...args: any[]) => unknown>;
  takeBack(record: number): void;
  onDebugValue: (node: number, output: number, value: unknown) => void;
  passOverPanel: () => void;
  applyInbox: () => void;
  inbox: { onWrite?: (() => void) | null };
  signal?: AbortSignal | undefined;
  setDrainFinished: (drain: () => void) => void;
}

/**
 * The pool of one Run, ready to run its rounds. `round()` runs the clumps once and gives the RUN_STATUS they ended with, or rejects when one
 * failed; `close()` lets the threads go. The coordinator answers the external waits the threads ask for (a dialog, the debugger, an
 * instrument), passes over the panel at the display's pace, and turns Abort and failures into the memory's abort flag.
 */
export async function createPoolCoordinator({ exports, engine, memory, bytes, threadStart, ports, externalWaits, takeBack, onDebugValue, passOverPanel, applyInbox, inbox, signal, setDrainFinished }: PoolOptions) {
  const forThreads = await engine.forThreads(bytes, memory);
  // The threads grow the memory while the coordinator reads it (the panel, the answers to their waits).
  engine.shareWithThreads(memory);
  const coordinatorThread = ports.length;
  let failure: unknown = null;
  const fail = (error: unknown): void => {
    failure ??= error;
    try {
      exports.request_abort();
    } catch {
      // A Run killed by the abort of last resort (DT-114 §5) traps at every call; its threads were woken by the kill.
    }
  };
  // A pass calls into the module (its outbox, DT-126 §6), which traps once the Run is killed (DT-114 §5): the trap
  // ends the Run instead of escaping from a timer.
  const orFail = (step: () => void) => (): void => {
    try {
      step();
    } catch (error) {
      fail(error);
    }
  };
  const answerExternalWait = ({ name, clump, args }: NonNullable<ThreadMessage["externalWait"]>): void => {
    Promise.resolve()
      .then(() => {
        const answer = externalWaits[name]!(...args);
        // The threads' ports have no order between them: that the question is taken back may have been heard before it was asked.
        if (exports.is_stopped(clump)) takeBack(args[0] as number);
        return answer;
      })
      .then((answer) => exports.wake_external(coordinatorThread, clump, Number(answer) | 0))
      .catch(fail);
  };
  const abortRun = (): void => exports.request_abort();
  /** The end of each thread's part in the round in progress. */
  let threadsRunning = 0;
  let roundEnded = (): void => {};
  const hear = ({ externalWait, debugValue, takenBack, error }: ThreadMessage): void => {
    if (externalWait) return answerExternalWait(externalWait);
    if (debugValue) return onDebugValue(...debugValue);
    if (takenBack !== undefined) return takeBack(takenBack);
    if (error) fail(Object.assign(new Error(error.message), { abortado: error.abortado }));
    if (--threadsRunning === 0) roundEnded();
  };
  for (const port of ports) port.onmessage = ({ data }) => hear(data);

  /** What a thread is told: at the first round what it instantiates the module from, then only that there is another. */
  let messageOf = (thread: number): object => ({ start: { engine: engine.name, forThreads, thread, ...threadStart } });
  const passes = setInterval(orFail(passOverPanel), DISPLAY_PASS_MS);
  // What the operator does reaches an Event Structure at once, not at the next pass (DT-146 §1).
  inbox.onWrite = orFail(applyInbox);
  // An operation finished in Rust for a clump of any thread: woken on the coordinator's deque, as a JavaScript answer is.
  setDrainFinished(orFail(() => void exports.drain_finished(coordinatorThread)));

  return {
    async round(): Promise<number> {
      exports.prepare_run(ports.length, sharedClock());
      // Only after prepare_run, which clears the abort flag; and an Abort pressed while the module compiled has already
      // fired, so it is read here rather than waited for.
      if (signal?.aborted) abortRun();
      else signal?.addEventListener("abort", abortRun, { once: true });
      const ended = new Promise<void>((resolve) => (roundEnded = resolve));
      threadsRunning = ports.length;
      ports.forEach((port, thread) => port.postMessage(messageOf(thread)));
      messageOf = () => ({ round: true });
      await ended;
      signal?.removeEventListener("abort", abortRun);
      if (failure) throw failure;
      return memoryAccess(memory).load32(SCHEDULER + HEADER.runState);
    },
    close(): void {
      clearInterval(passes);
      inbox.onWrite = null;
      for (const port of ports) port.close();
    },
  };
}
