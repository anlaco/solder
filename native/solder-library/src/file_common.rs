//! What the file functions computed inside the module share (DT-125): LabVIEW's codes and the operations they open
//! with, a Solder path into the system's name of a file, the error a file function raises, and opening the file a
//! function works on (a refnum wired, a path, or the file chosen in its dialog). Measured in LabVIEW 2026 Q3 on Windows:
//! labview-captures/reports/2026-10-26-file-io-behavior.md, 2026-10-28-file-io-gaps.md and 2026-10-29-file-dialogs.md.

use alloc::vec::Vec;

use crate::error_out::{pass_warning, source_of, write};
use crate::file_record::{Record, Request, DONE};
use crate::memory::windows_rules;
use crate::paths::{self, Path, Rules};

/// LabVIEW's codes the functions raise themselves, before or after asking the host.
pub mod codes {
    pub const NO_ERROR: i32 = 0;
    /// A refnum that is not open (measured on Close File and Get File Size).
    pub const INVALID_INPUT: i32 = 1;
    /// A dialog or a confirmation answered Cancel (measured).
    pub const CANCELLED: i32 = 43;
    /// Not A Path, the empty path or a relative path: nothing resolves it (measured).
    pub const NOT_AN_ABSOLUTE_PATH: i32 = 1430;
}

/// Not A Refnum: what a failed open hands on (DT-067 §5).
pub const NOT_A_REFNUM: u32 = 0;

/// Open/Create/Replace File's operations, numbered as its enum (measured).
pub mod operations {
    pub const OPEN: u32 = 0;
    pub const OPEN_OR_CREATE: u32 = 3;
    pub const REPLACE_OR_CREATE: u32 = 4;
    pub const REPLACE_OR_CREATE_WITH_CONFIRMATION: u32 = 5;
}
/// The access the functions other than Open/Create/Replace File open with.
pub const READ_WRITE: u32 = 0;

/// The function whose dialog asks for a file, numbered as core/runtime/file-requests.mjs names them.
#[derive(Clone, Copy)]
#[repr(u32)]
pub enum Dialog {
    OpenCreateReplace = 0,
    WriteText = 1,
    ReadText = 2,
    Delete = 3,
    WriteDelimited = 4,
    ReadDelimited = 5,
}

/// The text a source shows for Not A Path (measured).
pub const NOT_A_PATH_TEXT: &[u8] = b"<Not A Path>";
/// What joins a function's source and the file it names: LabVIEW's <APPEND> mark and a line break (measured).
const FILE_TEXT_MARK: &[u8] = b"<APPEND>\n";

pub fn rules() -> Rules {
    if windows_rules() { Rules::Windows } else { Rules::Posix }
}

/// The system's name of `path`, or none for one no file function can open: Not A Path, the empty path and a relative
/// path are error 1430 in every one of them (measured).
pub fn system_name_of(path: &Path) -> Option<Vec<u8>> {
    if path.kind != paths::ABSOLUTE || path.components.is_empty() {
        return None;
    }
    Some(paths::to_text(path, rules()))
}

/// The path of a name the system gave (a dialog's choice, a closed file's name).
pub fn path_of_name(name: &[u8]) -> Path {
    paths::from_string_bytes(name, rules())
}

/// Writes `path` into the path cell `cell`.
pub fn put_path(cell: u32, path: &Path) {
    unsafe { crate::memory::write_block(cell, &paths::encode(path)) }
}

/// Raises `code` in `error_out` with the function's source and, when the record has one, the file after a line break.
pub fn raise_file_error(record: Record, error_out: u32, code: i32, function_name: &[u8], chain_index: i32) {
    let mut source = unsafe { source_of(function_name, None, chain_index) };
    if record.has_file_text() {
        source.extend_from_slice(FILE_TEXT_MARK);
        source.extend_from_slice(record.name());
    }
    unsafe { write(error_out, true, code, &source) };
}

/// A file function's error out, and DONE: its own error, with the file in the source when the record has one, or a
/// warning that came in. The slots are where the record keeps its error in, its error out and its chain index.
pub fn finish(record: Record, code: i32, function_name: &[u8], [error_in, error_out, chain]: [usize; 3]) -> i32 {
    if code != codes::NO_ERROR {
        raise_file_error(record, record.input(error_out), code, function_name, record.input(chain) as i32);
    } else {
        unsafe { pass_warning(record.input(error_out), record.input(error_in)) };
    }
    DONE
}

/// The file a function works on, as its node wires it.
#[derive(Clone, Copy)]
pub struct FileInput {
    /// A refnum, or a path's cell; nothing when it is unwired.
    pub file: u32,
    pub is_path: bool,
    pub wired: bool,
    /// The dialog an unwired file asks with, and its prompt's cell (0 for the function's own title).
    pub dialog: Dialog,
    pub prompt: u32,
    /// The operation a path or a chosen file is opened with.
    pub operation: u32,
}

/// Where opening the file of a function stands.
pub enum Opened {
    /// A request waits in the record.
    Waits,
    /// The file is open at this refnum; the record's name holds the file's name.
    Ready(u32),
    /// It could not be opened, with this code; the record says the file its source names, and whether it was cancelled.
    Failed(i32),
}

impl Opened {
    pub fn waits(&self) -> bool {
        matches!(self, Opened::Waits)
    }
}

const CHOOSING: u32 = 1;
const NAMING: u32 = 2;
const OPENING: u32 = 3;

/// Starts opening the file of `input`: an unwired file asks with its dialog, a refnum asks for its name, a path is
/// opened by its system's name.
pub fn open_file_of(record: Record, input: FileInput) -> Opened {
    record.set_cancelled(false);
    if !input.wired {
        record.set_number(input.dialog as u32);
        record.set_second_number(input.operation);
        record.set_prompt(input.prompt);
        record.set_text_out(record.name_cell());
        record.set_sub_stage(CHOOSING);
        record.ask(Request::Choose);
        return Opened::Waits;
    }
    if !input.is_path {
        record.set_refnum(input.file);
        record.set_text_out(record.name_cell());
        record.set_sub_stage(NAMING);
        record.ask(Request::Name);
        return Opened::Waits;
    }
    let path = unsafe { paths::read(input.file) };
    record.set_has_file_text(true);
    match system_name_of(&path) {
        None => {
            record.set_name(&paths::to_text(&path, rules()));
            Opened::Failed(codes::NOT_AN_ABSOLUTE_PATH)
        }
        Some(name) => {
            record.set_name(&name);
            ask_to_open(record, input.operation)
        }
    }
}

/// Asks to open the file the record names, with `operation` and read/write access.
pub fn ask_to_open(record: Record, operation: u32) -> Opened {
    record.set_text_in(record.name_cell());
    record.set_number(operation);
    record.set_second_number(READ_WRITE);
    record.set_sub_stage(OPENING);
    record.ask(Request::Open);
    Opened::Waits
}

/// Goes on opening the file of `input` with the host's answer to the request that waited.
pub fn opened_with_answer(record: Record, input: FileInput) -> Opened {
    match record.sub_stage() {
        CHOOSING if !record.answer_boolean() => {
            // A Cancel is error 43 with Not A Path as its file (measured).
            record.set_cancelled(true);
            record.set_has_file_text(true);
            record.set_name(NOT_A_PATH_TEXT);
            Opened::Failed(codes::CANCELLED)
        }
        CHOOSING => {
            record.set_has_file_text(true);
            ask_to_open(record, input.operation)
        }
        // A refnum that is not open is error 1, without a file in the source (measured on Get File Size).
        NAMING if record.name().is_empty() => {
            record.set_has_file_text(false);
            Opened::Failed(codes::INVALID_INPUT)
        }
        NAMING => {
            record.set_has_file_text(true);
            Opened::Ready(input.file)
        }
        _ => {
            record.set_has_file_text(true);
            match record.answer_error() {
                codes::NO_ERROR => Opened::Ready(record.answer_refnum()),
                error => Opened::Failed(error),
            }
        }
    }
}
