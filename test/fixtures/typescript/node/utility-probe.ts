// An Electron utility process started from a .ts file, as the run process is (DT-134, DT-135 step 4.1).

import type { ParentPort } from "electron";

import { area } from "./shapes.ts";

const parentPort: ParentPort = (process as NodeJS.Process & { parentPort: ParentPort }).parentPort;
parentPort.postMessage(area({ kind: "square", side: 4 }));
