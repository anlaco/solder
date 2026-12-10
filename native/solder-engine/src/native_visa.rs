//! VISA answered in Rust (DT-128 stage 3): `io.visa_request(record)`, the one import of the VISA functions, whose
//! computing (the error in, the defaults, the error out) the module does itself (native/solder-library/src/visa.rs).
//! The import reads the request from the node's record on the Run's thread, parks the clump and does the I/O on an I/O
//! thread through the process' resource manager; the answer, the session used and what was read are written back by
//! the Run's driver when it drains the queue of finished operations ([`crate::completions`]). The same requests are
//! answered in JavaScript by core/runtime/instrument-io.mjs for V8 and the browser (DT-128 §4): the two are kept alike.
//!
//! The sessions a Run opened by name are the host's (DT-128 §3): Write and Read on a name never opened, or whose session
//! was closed, open it and go on, as LabVIEW does (labview-captures/reports/2026-10-26-visa-edges.md).

use std::collections::HashMap;
use std::sync::{LazyLock, Mutex, MutexGuard};

use solder_io::{default_resource_manager, ResourceManager, SessionId, Status};
use wasmtime::{Caller, Error, SharedMemory};

use crate::completions::{self, Completion, Output};
use crate::memory_cells;

/// The record's fields the host reads and writes, in bytes: native/solder-library/src/visa_record.rs, and `RECORD` in
/// core/runtime/instrument-io.mjs.
const RECORD_REQUEST: u32 = 0;
const RECORD_RESOURCE: u32 = 4;
const RECORD_NUMBER: u32 = 8;
const RECORD_DATA: u32 = 12;
const RECORD_ANSWER_STATUS: u32 = 16;
const RECORD_ANSWER_COUNT: u32 = 20;
/// A VISA resource name cluster holds its name's cell at 0 and its session at 4 (`VISA_RESOURCE_LAYOUT`).
const RESOURCE_SESSION: u32 = 4;

/// The requests, numbered as visa_record.rs `Request`.
const OPEN: u32 = 1;
const WRITE: u32 = 2;
const READ: u32 = 3;
const CLOSE: u32 = 4;

/// No session: a VISA resource name constant, or the session of an Open that failed.
const NO_SESSION: SessionId = 0;
/// What the import answers its clump with: the answer is in the record.
const ANSWERED: i32 = 0;

/// What a request asks for, with what it needs of the memory already read.
enum Asked {
    Open,
    Write { data: Vec<u8> },
    Read { count: usize, data_cell: u32 },
    Close,
}

/// A request read from its record on the Run's thread, so that the I/O thread never reads the memory.
struct VisaRequest {
    record: u32,
    resource_at: u32,
    name: String,
    session: SessionId,
    asked: Asked,
}

/// Answers `io.visa_request(record)` for the Run `run` over `memory`: parks the clump and starts the request.
pub fn visa_request<H>(caller: &mut Caller<'_, H>, memory: &SharedMemory, run: u32, record: i32) -> Result<i32, Error> {
    let request = VisaRequest::read(memory, record as u32)?;
    completions::start_external(caller, run, move || request.answer(run, default_resource_manager()))?;
    Ok(ANSWERED)
}

impl VisaRequest {
    fn read(memory: &SharedMemory, record: u32) -> Result<Self, Error> {
        let word = |offset: u32| -> Result<u32, Error> { Ok(u32::from_le_bytes(memory_cells::read::<4>(memory, (record + offset) as usize)?)) };
        let resource_at = word(RECORD_RESOURCE)?;
        let name = String::from_utf8_lossy(&memory_cells::block_bytes(memory, resource_at as i32)?).into_owned();
        let session = u32::from_le_bytes(memory_cells::read::<4>(memory, (resource_at + RESOURCE_SESSION) as usize)?);
        let asked = match word(RECORD_REQUEST)? {
            OPEN => Asked::Open,
            WRITE => Asked::Write { data: memory_cells::block_bytes(memory, word(RECORD_DATA)? as i32)? },
            READ => Asked::Read { count: word(RECORD_NUMBER)? as usize, data_cell: word(RECORD_DATA)? },
            CLOSE => Asked::Close,
            other => return Err(Error::msg(format!("A VISA function asked for request {other}, which the host does not know."))),
        };
        Ok(Self { record, resource_at, name, session, asked })
    }

    /// Does the request: VISA's status and count in the record, and what it writes into the resource and the data.
    fn answer(self, run: u32, manager: &ResourceManager) -> Completion {
        let mut outputs = Vec::new();
        let (status, count) = match &self.asked {
            Asked::Open => self.open(run, manager, &mut outputs),
            Asked::Write { data } => self.with_session(run, manager, &mut outputs, |session| {
                let written = manager.write(session, data);
                (written.status, written.count, None)
            }),
            Asked::Read { count, data_cell } => self.with_session(run, manager, &mut outputs, |session| {
                let read = manager.read(session, *count);
                let read_count = read.data.len();
                (read.status, read_count, Some(Output::Block { cell: *data_cell, bytes: read.data }))
            }),
            Asked::Close => (self.close(run, manager), 0),
        };
        outputs.push(Output::Bytes { address: self.record + RECORD_ANSWER_STATUS, bytes: status.0.to_le_bytes().to_vec() });
        outputs.push(Output::Bytes { address: self.record + RECORD_ANSWER_COUNT, bytes: (count as u32).to_le_bytes().to_vec() });
        Completion { answer: ANSWERED, outputs }
    }

    /// Open: every Open gives a session of its own (measured: a new refnum each time), its name out as VISA writes it.
    fn open(&self, run: u32, manager: &ResourceManager, outputs: &mut Vec<Output>) -> (Status, usize) {
        match manager.open(&self.name) {
            Ok(opened) => {
                remember(run, &self.name, opened.session);
                outputs.push(Output::Block { cell: self.resource_at, bytes: opened.name_out.into_bytes() });
                outputs.push(self.session_out(opened.session));
                (Status::SUCCESS, 0)
            }
            Err(status) => (status, 0),
        }
    }

    /// Runs `operation` on the live session of the resource, opened from its name if it has none, and hands that
    /// session on in the resource; an Open that failed answers its status.
    fn with_session(&self, run: u32, manager: &ResourceManager, outputs: &mut Vec<Output>, operation: impl FnOnce(SessionId) -> (Status, usize, Option<Output>)) -> (Status, usize) {
        let session = match session_of(run, manager, &self.name, self.session) {
            Ok(session) => session,
            Err(status) => return (status, 0),
        };
        outputs.push(self.session_out(session));
        let (status, count, written) = operation(session);
        outputs.extend(written);
        (status, count)
    }

    /// Close of the resource's session, which the host only reads: a warning when it is not open.
    fn close(&self, run: u32, manager: &ResourceManager) -> Status {
        if !is_live(manager, self.session) {
            return Status::WARNING_NULL_OBJECT;
        }
        forget_if_remembered(run, &self.name, self.session);
        manager.close(self.session)
    }

    fn session_out(&self, session: SessionId) -> Output {
        Output::Bytes { address: self.resource_at + RESOURCE_SESSION, bytes: session.to_le_bytes().to_vec() }
    }
}

fn is_live(manager: &ResourceManager, session: SessionId) -> bool {
    session != NO_SESSION && manager.attributes(session).is_ok()
}

/// The live session of the resource: the one on its wire, else the one its name opened in this Run, else one opened
/// now from the name; the status of that Open when it failed.
fn session_of(run: u32, manager: &ResourceManager, name: &str, on_the_wire: SessionId) -> Result<SessionId, Status> {
    if let Some(live) = [on_the_wire, remembered(run, name)].into_iter().find(|&session| is_live(manager, session)) {
        return Ok(live);
    }
    let opened = manager.open(name)?;
    remember(run, name, opened.session);
    Ok(opened.session)
}

/// The sessions each Run opened, by resource name.
static SESSIONS_BY_NAME: LazyLock<Mutex<HashMap<u32, HashMap<String, SessionId>>>> = LazyLock::new(|| Mutex::new(HashMap::new()));

fn sessions_by_name() -> MutexGuard<'static, HashMap<u32, HashMap<String, SessionId>>> {
    // Each change under the lock is one insert or remove.
    SESSIONS_BY_NAME.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn remember(run: u32, name: &str, session: SessionId) {
    sessions_by_name().entry(run).or_default().insert(name.to_string(), session);
}

fn remembered(run: u32, name: &str) -> SessionId {
    sessions_by_name().get(&run).and_then(|names| names.get(name).copied()).unwrap_or(NO_SESSION)
}

fn forget_if_remembered(run: u32, name: &str, session: SessionId) {
    if let Some(names) = sessions_by_name().get_mut(&run) {
        if names.get(name) == Some(&session) {
            names.remove(name);
        }
    }
}

/// Forgets the names of a Run that ended. Its sessions stay open, as they do in JavaScript (whether LabVIEW closes them
/// when the VI stops: unverified).
pub fn forget_run(run: u32) {
    sessions_by_name().remove(&run);
}
