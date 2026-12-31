//! The questions of a Run to its user: the error dialogs (DT-141) and the file functions' (DT-142). The module decides
//! what is asked and what an answer means; the host reads the question from the node's record, hands it to whoever has a
//! screen, and writes the answer back through the Run's queue of finished operations (DT-128 §2), which wakes the clump.

use wasmtime::{Error, SharedMemory};

use super::RunControl;
use crate::completions::{self, Completion, Output};
use crate::memory_cells;

/// The record of an error dialog (native/solder-library/src/error_dialogs.rs).
mod error_record {
    pub const KIND: u32 = 0;
    pub const DIALOG_TYPE: u32 = 4;
    pub const STATUS: u32 = 8;
    pub const CODE: u32 = 12;
    pub const SOURCE_CELL: u32 = 16;
    pub const MESSAGE_CELL: u32 = 20;
    pub const NODE: u32 = 24;
    /// `Dialog::Automatic`: automatic error handling, which may stop the Run.
    pub const AUTOMATIC: i32 = 1;
}

/// The record of a file function (native/solder-library/src/file_record.rs).
mod file_record {
    pub const REQUEST: u32 = 8;
    pub const REFNUM: u32 = 12;
    pub const NUMBER: u32 = 16;
    pub const SECOND_NUMBER: u32 = 20;
    pub const TEXT_IN: u32 = 32;
    pub const TEXT_OUT: u32 = 36;
    pub const PROMPT: u32 = 40;
    pub const ANSWER_ERROR: u32 = 44;
    pub const ANSWER_BOOLEAN: u32 = 52;
    pub const NAME_CELL: u32 = 68;
    /// `Request::FileDialog`, whose `text in` is the address of four cells instead of a text's cell.
    pub const FILE_DIALOG: i32 = 15;
    pub const FILE_DIALOG_TEXTS: u32 = 4;
}

const CELL_BYTES: u32 = 4;
const NO_CELL: u32 = 0;
/// What the import answers its clump with: the answer is in the record.
const ANSWERED: i32 = 0;

/// What the user is asked. The texts are the module's bytes.
#[derive(Debug, Clone, PartialEq)]
pub enum Question {
    /// An error dialog: automatic error handling's (`automatic`, about the node `node`), or the Simple Error Handler's.
    Error { automatic: bool, dialog_type: i32, status: bool, code: i32, source: Vec<u8>, message: Vec<u8>, node: i32 },
    /// A file function's: its request, two numbers and whether several items may be chosen, as file_record.rs numbers
    /// them; the text it is about (or File Dialog's four), the prompt when there is one, and the start's name.
    File { request: i32, number: i32, second_number: i32, multiple: bool, texts: Vec<Vec<u8>>, prompt: Option<Vec<u8>>, start: Vec<u8> },
}

/// The user's answer.
#[derive(Debug, Clone, PartialEq)]
pub enum Reply {
    /// An error dialog closed, and the Run goes on.
    GoOn,
    /// Stop: the Run ends.
    Stop,
    /// A file function's: LabVIEW's code (0, or 43 for a Cancel), a yes or a no, and the text or the packed names.
    File { error: i32, yes: bool, text: Option<Vec<u8>> },
}

/// Answers one question, once.
pub struct Answerer {
    control: RunControl,
    run: u32,
    clump: i32,
    /// The file function's record and the cell its text goes to; none for an error dialog.
    file: Option<(u32, u32)>,
}

impl Answerer {
    /// Gives the Run the user's answer. One that comes after the Run ended is dropped.
    pub fn answer(self, reply: Reply) {
        let outputs = match (reply, self.file) {
            (Reply::Stop, _) => return self.control.abort(),
            (Reply::File { error, yes, text }, Some((record, text_out))) => {
                let word = |field: u32, value: i32| Output::Bytes { address: record + field, bytes: value.to_le_bytes().to_vec() };
                let mut outputs = vec![word(file_record::ANSWER_ERROR, error), word(file_record::ANSWER_BOOLEAN, i32::from(yes))];
                if let Some(bytes) = text.filter(|_| text_out != NO_CELL) {
                    outputs.push(Output::Block { cell: text_out, bytes });
                }
                outputs
            }
            _ => Vec::new(),
        };
        completions::complete(self.run, self.clump, Completion { answer: ANSWERED, outputs });
    }
}

/// The question in the record at `record`, and what answers it for the parked `clump`.
pub(super) fn read(control: &RunControl, memory: &SharedMemory, run: u32, clump: i32, record: u32, about_a_file: bool) -> Result<(Question, Answerer), Error> {
    let word = |field: u32| -> Result<i32, Error> { Ok(i32::from_le_bytes(memory_cells::read(memory, (record + field) as usize)?)) };
    let text = |cell: u32| memory_cells::block_bytes(memory, cell as i32);
    let answerer = |file| Answerer { control: control.clone(), run, clump, file };
    if !about_a_file {
        let question = Question::Error {
            automatic: word(error_record::KIND)? == error_record::AUTOMATIC,
            dialog_type: word(error_record::DIALOG_TYPE)?,
            status: word(error_record::STATUS)? != 0,
            code: word(error_record::CODE)?,
            source: text(record + error_record::SOURCE_CELL)?,
            message: text(record + error_record::MESSAGE_CELL)?,
            node: word(error_record::NODE)?,
        };
        return Ok((question, answerer(None)));
    }
    let request = word(file_record::REQUEST)?;
    let text_in = word(file_record::TEXT_IN)? as u32;
    let texts = if request == file_record::FILE_DIALOG {
        let cell = |index: u32| -> Result<u32, Error> { Ok(u32::from_le_bytes(memory_cells::read(memory, (text_in + CELL_BYTES * index) as usize)?)) };
        (0..file_record::FILE_DIALOG_TEXTS).map(|index| text(cell(index)?)).collect::<Result<_, _>>()?
    } else if text_in == NO_CELL {
        Vec::new()
    } else {
        vec![text(text_in)?]
    };
    let prompt = word(file_record::PROMPT)? as u32;
    let question = Question::File {
        request,
        number: word(file_record::NUMBER)?,
        second_number: word(file_record::SECOND_NUMBER)?,
        multiple: word(file_record::REFNUM)? != 0,
        texts,
        prompt: if prompt == NO_CELL { None } else { Some(text(prompt)?) },
        start: text(record + file_record::NAME_CELL)?,
    };
    Ok((question, answerer(Some((record, word(file_record::TEXT_OUT)? as u32)))))
}
