// The threads of a process that runs several OVIs at once (the editor's run process, DT-063 §11 as amended on 2026-12-25). A Run borrows as many as it can use and each thread comes
// back by itself when it is done with it, so an OVI that is open and does not run holds none: a thread takes about 20 MB, and a pool for each open OVI filled the memory.

import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";

import { THREAD_IS_FREE } from "./thread-messages.mjs";

/** How many threads the module can keep busy at once: one a clump, up to the processors. */
export const threadsFor = ({ clumps, planes }, processors = availableParallelism()) => Math.max(1, Math.min(processors, clumps.length + planes.flat().length));

/** `mostIdle` threads at most wait for the next Run; the rest end when they come back. */
export function createThreadLender({ mostIdle = availableParallelism() } = {}) {
  const idle = [];
  /** Every thread that has not ended. */
  const alive = new Set();

  const newThread = () => {
    const worker = new Worker(new URL("./pool-thread-node.mjs", import.meta.url));
    const thread = { worker, loan: null };
    alive.add(thread);
    worker.on("message", (said) => said === THREAD_IS_FREE && comeBack(thread));
    worker.on("error", () => {}); // the Run it was in hears of it by its port, which closes
    worker.on("exit", () => {
      alive.delete(thread);
      if (idle.includes(thread)) idle.splice(idle.indexOf(thread), 1);
    });
    // The threads do not keep the process alive. After the listeners: hearing its messages would.
    worker.unref();
    return thread;
  };

  const comeBack = (thread) => {
    // One that its loan ended is not lent again.
    if (!thread.loan) return;
    thread.loan.delete(thread);
    thread.loan = null;
    if (idle.length < mostIdle) idle.push(thread);
    else thread.worker.terminate();
  };

  return {
    /** `count` threads for a Run: `ports`, one a thread, for its coordinator; and `end()`, which ends the threads that have not come back. */
    lend(count) {
      const loan = new Set(Array.from({ length: count }, () => idle.pop() ?? newThread()));
      const ports = [...loan].map((thread) => {
        const { port1, port2 } = new MessageChannel();
        thread.loan = loan;
        thread.worker.postMessage({ port: port2 }, [port2]);
        return port1;
      });
      return {
        ports,
        end() {
          for (const thread of loan) {
            thread.loan = null;
            thread.worker.terminate();
          }
          loan.clear();
        },
      };
    },
    /** How many threads are alive, and how many of them wait for a Run. */
    count: () => ({ alive: alive.size, idle: idle.length }),
    close: () => Promise.all([...alive].map(({ worker }) => worker.terminate())),
  };
}
