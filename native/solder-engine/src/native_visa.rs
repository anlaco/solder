//! VISA answered in Rust (DT-128 stage 3): `io.visa_request(record)`, the one import of the VISA functions
//! and of a VISA session's Property Node (DT-143), whose
//! computing (the error in, the defaults, the error out) the module does itself (native/solder-library/src/visa.rs).
//! The import reads the request from the node's record on the Run's thread, parks the clump and does the I/O on an I/O
//! thread through the process' resource manager; the answer, the session used and what was read are written back by
//! the Run's driver when it drains the queue of finished operations ([`crate::completions`]). The same requests are
//! answered in JavaScript by core/runtime/instrument-io.mjs for V8 and the browser (DT-128 §4): the two are kept alike.
//!
//! A resource's open sessions are found by its name in the process' resource manager (DT-128 §3, amended): Write, Read
//! and Close on a name whose wire carries no live session use the session open on that name, from any Run, as LabVIEW
//! does (labview-captures/reports/2026-12-10-visa-session-lifetime.md); Write and Read on a name with none open it and
//! go on (labview-captures/reports/2026-10-26-visa-edges.md).

use solder_io::{default_resource_manager, ResourceManager, SessionId, Status};
use wasmtime::{Caller, Error, SharedMemory};

use crate::completions::{self, Completion, Output};
use crate::memory_cells;
use crate::visa_attributes;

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
const SESSION: u32 = 5;
const GET_ATTRIBUTE: u32 = 6;
const SET_ATTRIBUTE: u32 = 7;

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
    Session,
    GetAttribute { attribute: u32 },
    SetAttribute { attribute: u32, value: u32 },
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
    completions::start_external(caller, run, move || request.answer(default_resource_manager()))?;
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
            SESSION => Asked::Session,
            GET_ATTRIBUTE => Asked::GetAttribute { attribute: word(RECORD_DATA)? },
            SET_ATTRIBUTE => Asked::SetAttribute { attribute: word(RECORD_DATA)?, value: word(RECORD_NUMBER)? },
            other => return Err(Error::msg(format!("A VISA function asked for request {other}, which the host does not know."))),
        };
        Ok(Self { record, resource_at, name, session, asked })
    }

    /// Does the request: VISA's status and count in the record, and what it writes into the resource and the data.
    fn answer(self, manager: &ResourceManager) -> Completion {
        let mut outputs = Vec::new();
        let (status, count) = match &self.asked {
            Asked::Open => self.open(manager, &mut outputs),
            Asked::Write { data } => self.with_session(manager, &mut outputs, |session| {
                let written = manager.write(session, data);
                (written.status, written.count, None)
            }),
            Asked::Read { count, data_cell } => self.with_session(manager, &mut outputs, |session| {
                let read = manager.read(session, *count);
                let read_count = read.data.len();
                (read.status, read_count, Some(Output::Block { cell: *data_cell, bytes: read.data }))
            }),
            Asked::Close => (self.close(manager), 0),
            Asked::Session => self.with_session(manager, &mut outputs, |_| (Status::SUCCESS, 0, None)),
            // The node's session was found once, before its rows, and is on the resource.
            Asked::GetAttribute { attribute } => visa_attributes::read(manager, self.session, *attribute),
            Asked::SetAttribute { attribute, value } => (visa_attributes::write(manager, self.session, *attribute, *value), 0),
        };
        outputs.push(Output::Bytes { address: self.record + RECORD_ANSWER_STATUS, bytes: status.0.to_le_bytes().to_vec() });
        outputs.push(Output::Bytes { address: self.record + RECORD_ANSWER_COUNT, bytes: (count as u32).to_le_bytes().to_vec() });
        Completion { answer: ANSWERED, outputs }
    }

    /// Open: the session already open on the name, from any Run, or a new one (measured,
    /// labview-captures/reports/2026-12-10-visa-open-on-open-name.md); its name out as VISA writes it.
    fn open(&self, manager: &ResourceManager, outputs: &mut Vec<Output>) -> (Status, usize) {
        match manager.open(&self.name) {
            Ok(opened) => {
                outputs.push(Output::Block { cell: self.resource_at, bytes: opened.name_out.into_bytes() });
                outputs.push(self.session_out(opened.session));
                (Status::SUCCESS, 0)
            }
            Err(status) => (status, 0),
        }
    }

    /// Runs `operation` on the live session of the resource, opened from its name if it has none, and hands that
    /// session on in the resource; an Open that failed answers its status.
    fn with_session(&self, manager: &ResourceManager, outputs: &mut Vec<Output>, operation: impl FnOnce(SessionId) -> (Status, usize, Option<Output>)) -> (Status, usize) {
        let session = match session_of(manager, &self.name, self.session) {
            Ok(session) => session,
            Err(status) => return (status, 0),
        };
        outputs.push(self.session_out(session));
        let (status, count, written) = operation(session);
        outputs.extend(written);
        (status, count)
    }

    /// Close of the resource's session, which the host only reads: the one on its wire, else the one open on its name
    /// (measured: Close of a name with refnum 0 closes it); a warning when there is none.
    fn close(&self, manager: &ResourceManager) -> Status {
        match live_session(manager, &self.name, self.session) {
            Some(session) => manager.close(session),
            None => Status::WARNING_NULL_OBJECT,
        }
    }

    fn session_out(&self, session: SessionId) -> Output {
        Output::Bytes { address: self.resource_at + RESOURCE_SESSION, bytes: session.to_le_bytes().to_vec() }
    }
}

fn is_live(manager: &ResourceManager, session: SessionId) -> bool {
    session != NO_SESSION && manager.attributes(session).is_ok()
}

/// The live session on the resource's wire, else the one open on its name.
fn live_session(manager: &ResourceManager, name: &str, on_the_wire: SessionId) -> Option<SessionId> {
    if is_live(manager, on_the_wire) {
        return Some(on_the_wire);
    }
    manager.session_named(name)
}

/// The live session of the resource, or one opened now from its name; the status of that Open when it failed.
fn session_of(manager: &ResourceManager, name: &str, on_the_wire: SessionId) -> Result<SessionId, Status> {
    match live_session(manager, name, on_the_wire) {
        Some(session) => Ok(session),
        None => manager.open(name).map(|opened| opened.session),
    }
}
