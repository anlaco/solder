// Solder's VISA inside a Run (DT-065 §4, DT-066, DT-128). Each VISA function is computed inside the module
// (native/solder-library/src/visa.rs), which asks the host only for the I/O through the node's request record:
// `io.visa_request(record)` reads what it asks, talks to the instrument and writes the answer back, while the clump is
// parked. No thread of the Run ever blocks on an instrument.
//
// `io` is Solder's VISA: the addon in Node (native/solder-io-node), or the editor's I/O process through a message port
// (io-protocol.mjs). Its operations answer VISA's status codes, at once or by a promise.

import { memoryAccess } from "./memory-access.mjs";

/** VISA's VI_SUCCESS. A positive status is a warning, a negative one an error. */
const VI_SUCCESS = 0;

/** VISA's VI_WARN_NULL_OBJECT: what Close gives for a session that is not open (measured as 0x3FFF0082). */
const VI_WARN_NULL_OBJECT = 1073676418;

/** No session yet: a VISA resource name constant, or the session of an Open that failed. */
const NO_SESSION = 0;

/** What the import answers its clump with: the answer is in the record. */
const ANSWERED = 0;

/** The record's fields the host reads and writes, in bytes (visa_record.rs). */
const RECORD = Object.freeze({ request: 0, resource: 4, number: 8, data: 12, answerStatus: 16, answerCount: 20 });

/** The requests, numbered as visa_record.rs `Request`. */
const REQUEST = Object.freeze({ OPEN: 1, WRITE: 2, READ: 3, CLOSE: 4 });

/**
 * The VISA requests of a Run over `memory`: `visa_request(record)` → ANSWERED or a promise of it, and, not imports, the
 * live session of a resource and the I/O for VISA's Property Node (DT-072 §5). `host` is the Run's createHostFunctions;
 * `compilado` gives the layout of the VISA resource name. Without `io` (an editor with no I/O process yet), a request
 * fails the Run, but a Close, which has nothing to close.
 */
export function createVisaFunctions({ io, host, memory, compilado }) {
  const view = () => memoryAccess(memory).view();
  const { leerCluster, ponerCluster, putBytes, readBytes } = host;
  const resourceLayout = compilado.disposicionVisa;
  const readResource = (address) => leerCluster(address, resourceLayout);
  const writeResource = (address, resource) => ponerCluster(address, resourceLayout, resource);
  const requireIo = () => {
    if (!io) throw new Error("Instrument I/O is not available in this Run.");
    return io;
  };
  const sessions = createResourceSessions(writeResource);
  const handlers = {
    [REQUEST.OPEN]: openRequest(writeResource),
    [REQUEST.WRITE]: async (visa, fields, answer) => {
      const session = await sessions.sessionOf(visa, fields.resource, fields.resourceAt);
      if (session.status !== undefined) return answer(session.status, 0);
      const { count, status } = await visa.write(session.session, readBytes(fields.data));
      return answer(status, count);
    },
    [REQUEST.READ]: async (visa, fields, answer) => {
      const session = await sessions.sessionOf(visa, fields.resource, fields.resourceAt);
      if (session.status !== undefined) return answer(session.status, 0);
      const { data, status } = await visa.read(session.session, fields.number >>> 0);
      putBytes(fields.data, data);
      return answer(status, data.length);
    },
    [REQUEST.CLOSE]: async (visa, fields, answer) => answer(await sessions.close(visa, fields.resource), 0),
  };

  return {
    // Not an import: the live session of a resource name for VISA's Property Node (DT-072 §5), opened from the name
    // when it has none, as Write and Read do (measured: the Property Node opens a never-opened or closed name).
    instrSession: (resource, resourceOut) => sessions.sessionOf(requireIo(), resource, resourceOut),
    instrIo: () => requireIo(),
    visa_request: (record) => {
      const fields = fieldsOf(view(), record, readResource);
      const handler = handlers[fields.request];
      if (!handler) throw new Error(`A VISA function asked for request ${fields.request}, which the host does not know.`);
      const answer = (status, count) => {
        view().setInt32(record + RECORD.answerStatus, status, true);
        view().setUint32(record + RECORD.answerCount, count, true);
      };
      if (!io && fields.request === REQUEST.CLOSE) return answer(VI_WARN_NULL_OBJECT, 0), ANSWERED;
      return Promise.resolve(handler(requireIo(), fields, answer)).then(() => ANSWERED);
    },
  };
}

/** The record's fields a handler reads: the request, the resource (its address and value), the number and the data's cell. */
function fieldsOf(memoryView, record, readResource) {
  const word = (offset) => memoryView.getInt32(record + offset, true);
  const resourceAt = word(RECORD.resource);
  return { request: word(RECORD.request), resourceAt, resource: readResource(resourceAt), number: word(RECORD.number), data: word(RECORD.data) };
}

/**
 * Open: the session already open on the name, from any Run, or a new one (measured,
 * labview-captures/reports/2026-12-10-visa-open-on-open-name.md); its name out as VISA writes it.
 */
function openRequest(writeResource) {
  return async (visa, fields, answer) => {
    const name = fields.resource["resource name"];
    const { session, status, nameOut } = await visa.open(name);
    if (status >= 0) {
      writeResource(fields.resourceAt, { "resource name": nameOut ?? name, session });
    }
    return answer(status, 0);
  };
}

/**
 * A resource's live session (DT-128 §3, amended): the one on its wire, else the one open on its name in the process'
 * resource manager, from any Run (measured: LabVIEW finds it by the name alone, from another VI, after the VI that opened
 * it stopped or left memory, labview-captures/reports/2026-12-10-visa-session-lifetime.md). Write and Read on a name with
 * none open it from the name and go on (labview-captures/reports/2026-10-26-visa-edges.md), and hand the session on in
 * the resource out.
 */
function createResourceSessions(writeResource) {
  const isLive = async (visa, session) => session !== NO_SESSION && (await visa.attributes(session)).status === VI_SUCCESS;
  const liveSession = async (visa, resource) => {
    if (await isLive(visa, resource.session)) return resource.session;
    return await visa.sessionNamed(resource["resource name"]);
  };
  const use = (resource, resourceOut, session) => {
    if (resourceOut) writeResource(resourceOut, { ...resource, session });
    return { session };
  };
  return {
    /** The live session of `resource`, opened from its name if it has none: `{ session }`, or `{ status }` when that Open failed. */
    async sessionOf(visa, resource, resourceOut) {
      const live = await liveSession(visa, resource);
      if (live !== NO_SESSION) return use(resource, resourceOut, live);
      const opened = await visa.open(resource["resource name"]);
      if (opened.status < 0) return { status: opened.status };
      return use(resource, resourceOut, opened.session);
    },
    /** Closes the session of `resource` (measured: Close of a name with refnum 0 closes it): its status, or a warning when there is none. */
    async close(visa, resource) {
      const live = await liveSession(visa, resource);
      return live === NO_SESSION ? VI_WARN_NULL_OBJECT : visa.close(live);
    },
  };
}

/** The names of the VISA imports, the ones a pool thread hands to the coordinator. */
export const VISA_FUNCTION_NAMES = ["visa_request"];
