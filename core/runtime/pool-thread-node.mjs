// A thread of a pool in Node (node-pool.mjs, thread-lender.mjs): the ports of each Run arrive from the pool, and it says when it is done with one.

import { parentPort } from "node:worker_threads";
import { servePoolThread } from "./pool-thread.mjs";
import { THREAD_IS_FREE } from "./thread-messages.mjs";

servePoolThread(
  (listen) => parentPort.on("message", ({ port }) => listen(port)),
  () => parentPort.postMessage(THREAD_IS_FREE),
);
