// A Node worker thread started from a .ts file (DT-135 step 4.1): it answers with an area computed by another .ts.

import { parentPort } from "node:worker_threads";

import { area } from "./shapes.ts";

const square: number = area({ kind: "square", side: 3 });
parentPort?.postMessage(square);
