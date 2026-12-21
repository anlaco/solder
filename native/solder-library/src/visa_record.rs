//! The request record of a VISA function (DT-128): a place of the node where the function keeps its inputs between its
//! steps, the request the clump parks on (`io.visa_request`, answered by the host, core/runtime/instrument-io.mjs and,
//! natively, native/solder-engine) and the answer the host writes back. The layout is shared with the hosts:
//! `VISA_RECORD` in core/compiler/nodes/visa.ts.
//!
//! The host reads the resource (a VISA resource name cluster: the name's cell at 0, the session at 4) and writes the
//! session it used back into it, so that a name never opened is opened by the host and its session handed on, as
//! LabVIEW does (labview-captures/reports/2026-10-26-visa-edges.md). Everything else is the module's.

/// The record's bytes: core/compiler/nodes/visa.ts `VISA_RECORD_BYTES`.
pub const RECORD_BYTES: usize = 64;
/// How many inputs of its node a function keeps in the record.
pub const INPUT_SLOTS: usize = 8;

const REQUEST: usize = 0;
const RESOURCE: usize = 4;
const NUMBER: usize = 8;
const DATA: usize = 12;
const ANSWER_STATUS: usize = 16;
const ANSWER_COUNT: usize = 20;
const INPUTS: usize = 32;

/// What the host is asked to do, numbered as core/runtime/instrument-io.mjs reads them.
#[derive(Clone, Copy)]
#[repr(u32)]
pub enum Request {
    /// Open the name of the resource with a timeout of `number` ms: the status; the session and the name as VISA
    /// writes it into the resource.
    Open = 1,
    /// Write the string of `data` to the resource, opening its name if it has no live session: the status and the count.
    Write = 2,
    /// Read up to `number` bytes from the resource into the string of `data`, opening as Write does: the status and
    /// the count.
    Read = 3,
    /// Close the resource's session: the status (a warning when it is not open). The resource is the node's input,
    /// which the host only reads.
    Close = 4,
    /// The resource's live session, opened from its name when it has none: the status; the session into the resource.
    /// The Property Node asks it once, before its rows (instr_property_node.rs).
    Session = 5,
    /// Read the attribute numbered `data` of the resource's session: the status and its value as the count.
    GetAttribute = 6,
    /// Write `number` to the attribute numbered `data` of the resource's session: the status.
    SetAttribute = 7,
}

/// What a step answers its clump: done, or a request waits in the record.
pub const DONE: i32 = 0;
pub const REQUEST_WAITS: i32 = 1;

/// The request record at an address of the Run's memory.
#[derive(Clone, Copy)]
pub struct Record(pub u32);

impl Record {
    fn get(self, offset: usize) -> u32 {
        unsafe { *((self.0 as usize + offset) as *const u32) }
    }
    fn set(self, offset: usize, value: u32) {
        unsafe { *((self.0 as usize + offset) as *mut u32) = value }
    }

    /// The node's input `index` that the function kept.
    pub fn input(self, index: usize) -> u32 {
        self.get(INPUTS + 4 * index)
    }
    pub fn keep_inputs(self, inputs: &[u32]) {
        for (index, &input) in inputs.iter().take(INPUT_SLOTS).enumerate() {
            self.set(INPUTS + 4 * index, input);
        }
    }

    /// Asks the host for `request` about the resource cluster at `resource`; the other fields it reads are set first.
    /// Answers REQUEST_WAITS.
    pub fn ask(self, request: Request, resource: u32) -> i32 {
        self.set(RESOURCE, resource);
        self.set(REQUEST, request as u32);
        REQUEST_WAITS
    }
    pub fn set_number(self, number: u32) {
        self.set(NUMBER, number)
    }
    /// Changes the kept input `index`.
    pub fn keep_input(self, index: usize, value: u32) {
        self.set(INPUTS + 4 * index, value);
    }
    /// The cell of the string the request writes, or the host reads into; for an attribute's requests, its number.
    pub fn set_data(self, cell: u32) {
        self.set(DATA, cell)
    }
    /// VISA's status: 0 for success, a positive warning or a negative error.
    pub fn answer_status(self) -> i32 {
        self.get(ANSWER_STATUS) as i32
    }
    pub fn answer_count(self) -> u32 {
        self.get(ANSWER_COUNT)
    }
}
