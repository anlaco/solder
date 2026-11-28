// What the bench's clients ask the strict instrument, and how each answer is printed, so that their lines compare.

/** With and without the line feed that a raw socket instrument needs to end a command. */
export const QUERIES = ["*IDN?\n", "*IDN?"];

/** The resources of the strict instrument on `host`: its raw socket and its VXI-11 device, long and short forms. */
export const resourcesOf = (host) => [`TCPIP0::${host}::5025::SOCKET`, `TCPIP0::${host}::inst0::INSTR`, `TCPIP::${host}::INSTR`];

const RESOURCE_COLUMN = 36;
const QUERY_COLUMN = 10;
const ELAPSED_COLUMN = 5;

/** One line per query: resource, query, time, VISA statuses and the reply, with line feeds shown as `\n`. */
export function describeQuery({ resource, query, termChar, elapsedMs, writeStatus, readStatus, reply, closeStatus }) {
  const termCharColumn = termChar === undefined ? "" : ` termchar=${termChar ? "on " : "off"}`;
  return `${resource.padEnd(RESOURCE_COLUMN)} ${JSON.stringify(query).padEnd(QUERY_COLUMN)}${termCharColumn} `
    + `${String(elapsedMs).padStart(ELAPSED_COLUMN)} ms  write=${writeStatus} read=${readStatus} ${JSON.stringify(reply)} close=${closeStatus}`;
}
