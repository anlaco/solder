//! The disk requests of the file functions answered in Rust (DT-142): `io.file_request(record)`, whose computing (the
//! paths, the errors and sources, the outputs) the module does itself (native/solder-library/src/file_record.rs and its
//! neighbours). The import reads the request from the node's record on the Run's thread, parks the clump and does it on
//! an I/O thread through the process' one file manager; the answer is written back by the Run's driver when it drains
//! the queue of finished operations ([`crate::completions`]). The questions to the user are another import,
//! `io.file_dialog_request`, answered by whoever has a window. The same requests are answered in JavaScript by
//! core/runtime/file-requests.mjs for V8 and the browser: the two are kept alike.
//!
//! A Run's files left open are closed when the Run ends, as LabVIEW closes them when the VI finishes (measured,
//! labview-captures/reports/2026-10-28-file-io-gaps.md Q6).

use std::collections::{HashMap, HashSet};
use std::sync::{LazyLock, Mutex, MutexGuard};

use solder_io::{default_file_manager, Access, FileError, FileManager, FileRefnum, Operation};
use wasmtime::{Caller, Error, SharedMemory};

use crate::completions::{self, Completion, Output};
use crate::memory_cells;

/// The record's fields the host reads and writes, in bytes: file_record.rs, and `RECORD` in file-requests.mjs.
const RECORD_REQUEST: u32 = 8;
const RECORD_REFNUM: u32 = 12;
const RECORD_NUMBER: u32 = 16;
const RECORD_SECOND_NUMBER: u32 = 20;
const RECORD_COUNT: u32 = 24;
const RECORD_TEXT_IN: u32 = 32;
const RECORD_TEXT_OUT: u32 = 36;
const ANSWER_ERROR: u32 = 44;
const ANSWER_REFNUM: u32 = 48;
const ANSWER_SIZE: u32 = 56;

/// The disk requests, numbered as file_record.rs `Request`.
const OPEN: u32 = 1;
const CLOSE: u32 = 2;
const WRITE: u32 = 3;
const WRITE_LINES: u32 = 4;
const READ: u32 = 5;
const READ_LINE: u32 = 6;
const READ_LINES: u32 = 7;
const SIZE: u32 = 8;
const MOVE_TO_END: u32 = 9;
const DELETE: u32 = 10;
const NAME: u32 = 11;

/// What the import answers its clump with: the answer is in the record.
const ANSWERED: i32 = 0;
const NO_ERROR: i32 = 0;
/// Not A Refnum: what an Open that failed hands on.
const NOT_A_REFNUM: FileRefnum = 0;
/// A request asks for no text back when its `text out` is 0 (file_delimited.rs closing a file it named).
const NO_CELL: u32 = 0;
/// An array block's header before its elements, a cell's bytes, and a packed line's length (file_record.rs).
const ARRAY_HEADER_BYTES: u32 = 8;
const CELL_BYTES: u32 = 4;

/// What a request asks for, with what it needs of the memory already read.
enum Asked {
    Open { name: String, operation: u32, access: u32 },
    Close,
    Write { text: Vec<u8>, convert: bool },
    WriteLines { lines: Vec<Vec<u8>>, convert: bool },
    Read { count: i64, convert: bool },
    ReadLine { convert: bool },
    ReadLines { count: i64 },
    Size,
    MoveToEnd,
    Delete { name: String, entire_hierarchy: bool },
    Name,
}

/// A request read from its record on the Run's thread, so that the I/O thread never reads the memory.
struct FileRequest {
    run: u32,
    record: u32,
    refnum: FileRefnum,
    text_out: u32,
    asked: Asked,
}

/// Answers `io.file_request(record)` for the Run `run` over `memory`: parks the clump and starts the request.
pub fn file_request<H>(caller: &mut Caller<'_, H>, memory: &SharedMemory, run: u32, record: i32) -> Result<i32, Error> {
    let request = FileRequest::read(memory, run, record as u32)?;
    completions::start_external(caller, run, move || request.answer(default_file_manager()))?;
    Ok(ANSWERED)
}

/// Closes the files the Run `run` opened and has not closed; called when the Run ends, after its queue is closed.
pub fn close_files_left_open(run: u32) {
    let refnums = opened_by_runs().remove(&run).unwrap_or_default();
    for refnum in refnums {
        // A file another Run closed through the same refnum is closed already: nothing to report.
        let _ = default_file_manager().close(refnum);
    }
}

/// The files each Run opened and has not closed, by the Run's memory id.
static OPENED_BY_RUNS: LazyLock<Mutex<HashMap<u32, HashSet<FileRefnum>>>> = LazyLock::new(|| Mutex::new(HashMap::new()));

fn opened_by_runs() -> MutexGuard<'static, HashMap<u32, HashSet<FileRefnum>>> {
    // Every change under the lock is one insert or remove, so a panic leaves nothing half written.
    OPENED_BY_RUNS.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// Keeps `refnum` as opened by `run`, or closes it at once when the Run has ended while it opened. The check and the
/// insert are one step under the lock, which [`close_files_left_open`] takes after the Run's queue is closed: an Open
/// that ends on either side of the Run's end is closed.
fn keep_opened(manager: &FileManager, run: u32, refnum: FileRefnum) {
    let mut opened = opened_by_runs();
    if completions::has_queue(run) {
        opened.entry(run).or_default().insert(refnum);
    } else {
        drop(opened);
        let _ = manager.close(refnum);
    }
}

fn forget_opened(run: u32, refnum: FileRefnum) {
    if let Some(refnums) = opened_by_runs().get_mut(&run) {
        refnums.remove(&refnum);
    }
}

impl FileRequest {
    fn read(memory: &SharedMemory, run: u32, record: u32) -> Result<Self, Error> {
        let word = |offset: u32| -> Result<u32, Error> { Ok(u32::from_le_bytes(memory_cells::read::<4>(memory, (record + offset) as usize)?)) };
        let count = i64::from_le_bytes(memory_cells::read::<8>(memory, (record + RECORD_COUNT) as usize)?);
        let text_in = word(RECORD_TEXT_IN)?;
        let text_of = |cell: u32| -> Result<String, Error> { Ok(String::from_utf8_lossy(&memory_cells::block_bytes(memory, cell as i32)?).into_owned()) };
        let (number, convert) = (word(RECORD_NUMBER)?, word(RECORD_NUMBER)? != 0);
        let asked = match word(RECORD_REQUEST)? {
            OPEN => Asked::Open { name: text_of(text_in)?, operation: number, access: word(RECORD_SECOND_NUMBER)? },
            CLOSE => Asked::Close,
            WRITE => Asked::Write { text: memory_cells::block_bytes(memory, text_in as i32)?, convert },
            WRITE_LINES => Asked::WriteLines { lines: string_array(memory, text_in)?, convert },
            READ => Asked::Read { count, convert },
            READ_LINE => Asked::ReadLine { convert },
            READ_LINES => Asked::ReadLines { count },
            SIZE => Asked::Size,
            MOVE_TO_END => Asked::MoveToEnd,
            DELETE => Asked::Delete { name: text_of(text_in)?, entire_hierarchy: convert },
            NAME => Asked::Name,
            other => return Err(Error::msg(format!("A file function asked the disk for request {other}, which the host does not know."))),
        };
        Ok(Self { run, record, refnum: word(RECORD_REFNUM)?, text_out: word(RECORD_TEXT_OUT)?, asked })
    }

    /// Does the request on the disk: its error, and what it writes into the record and its text out.
    fn answer(self, manager: &FileManager) -> Completion {
        let mut outputs = Vec::new();
        let error = match &self.asked {
            Asked::Open { name, operation, access } => self.open(manager, name, *operation, *access, &mut outputs),
            Asked::Close => match manager.close(self.refnum) {
                Ok(name) => {
                    forget_opened(self.run, self.refnum);
                    self.text(&mut outputs, name.into_bytes());
                    NO_ERROR
                }
                Err(error) => {
                    self.text(&mut outputs, Vec::new());
                    error.0
                }
            },
            Asked::Write { text, convert } => code_of(manager.write_text(self.refnum, text, *convert).err()),
            Asked::WriteLines { lines, convert } => code_of(manager.write_lines(self.refnum, lines, *convert).err()),
            Asked::Read { count, convert } => self.read_text(&mut outputs, manager.read_text(self.refnum, *count, *convert)),
            Asked::ReadLine { convert } => self.read_text(&mut outputs, manager.read_line(self.refnum, *convert)),
            Asked::ReadLines { count } => {
                let read = manager.read_lines(self.refnum, *count);
                self.text(&mut outputs, packed_lines(&read.lines));
                code_of(read.error)
            }
            Asked::Size => self.size(manager, &mut outputs),
            Asked::MoveToEnd => code_of(manager.move_to_end(self.refnum).err()),
            Asked::Delete { name, entire_hierarchy } => code_of(manager.delete(name, *entire_hierarchy).err()),
            Asked::Name => {
                self.text(&mut outputs, manager.name(self.refnum).unwrap_or_default().into_bytes());
                NO_ERROR
            }
        };
        outputs.push(Output::Bytes { address: self.record + ANSWER_ERROR, bytes: error.to_le_bytes().to_vec() });
        Completion { answer: ANSWERED, outputs }
    }

    /// Open/Create/Replace File: the refnum, Not A Refnum when it failed; an operation or access out of range is an
    /// invalid input, as the addon answers it.
    fn open(&self, manager: &FileManager, name: &str, operation: u32, access: u32, outputs: &mut Vec<Output>) -> i32 {
        let opened = match (Operation::from_number(operation), Access::from_number(access)) {
            (Some(operation), Some(access)) => manager.open(name, operation, access),
            _ => Err(FileError::INVALID_INPUT),
        };
        let (refnum, error) = match opened {
            Ok(refnum) => {
                keep_opened(manager, self.run, refnum);
                (refnum, NO_ERROR)
            }
            Err(error) => (NOT_A_REFNUM, error.0),
        };
        outputs.push(Output::Bytes { address: self.record + ANSWER_REFNUM, bytes: refnum.to_le_bytes().to_vec() });
        error
    }

    fn read_text(&self, outputs: &mut Vec<Output>, read: solder_io::TextRead) -> i32 {
        self.text(outputs, read.text);
        code_of(read.error)
    }

    fn size(&self, manager: &FileManager, outputs: &mut Vec<Output>) -> i32 {
        let (size, error) = match manager.size(self.refnum) {
            Ok(size) => (size as i64, NO_ERROR),
            Err(error) => (0, error.0),
        };
        outputs.push(Output::Bytes { address: self.record + ANSWER_SIZE, bytes: size.to_le_bytes().to_vec() });
        error
    }

    /// The text of the answer into `text out`, unless the request asked for none.
    fn text(&self, outputs: &mut Vec<Output>, bytes: Vec<u8>) {
        if self.text_out != NO_CELL {
            outputs.push(Output::Block { cell: self.text_out, bytes });
        }
    }
}

fn code_of(error: Option<FileError>) -> i32 {
    error.map_or(NO_ERROR, |error| error.0)
}

/// The strings of a 1D array of strings whose cell is `cell`, each its bytes.
fn string_array(memory: &SharedMemory, cell: u32) -> Result<Vec<Vec<u8>>, Error> {
    let block = u32::from_le_bytes(memory_cells::read::<4>(memory, cell as usize)?);
    if block == 0 {
        return Ok(Vec::new());
    }
    let count = u32::from_le_bytes(memory_cells::read::<4>(memory, block as usize)?);
    (0..count).map(|index| memory_cells::block_bytes(memory, (block + ARRAY_HEADER_BYTES + CELL_BYTES * index) as i32)).collect()
}

/// Lines packed as file_record.rs `packed_lines` reads them: each its length (4 bytes, little-endian) and its bytes.
fn packed_lines(lines: &[Vec<u8>]) -> Vec<u8> {
    let mut packed = Vec::with_capacity(lines.iter().map(|line| CELL_BYTES as usize + line.len()).sum());
    for line in lines {
        packed.extend_from_slice(&(line.len() as u32).to_le_bytes());
        packed.extend_from_slice(line);
    }
    packed
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn packed_lines_are_each_length_then_bytes() {
        assert_eq!(packed_lines(&[b"ab".to_vec(), Vec::new()]), [2, 0, 0, 0, b'a', b'b', 0, 0, 0, 0]);
    }
}
