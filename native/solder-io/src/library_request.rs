//! A library call as a message (DT-134, amendment of 2026-12-21 §1–2; DT-144): the Call Library Function Node encodes
//! its call inside the module (native/solder-library/src/library_call.rs) and reads the answer there, so what carries it
//! copies bytes and understands nothing of them. This is the executor in the process, shared by wasmtime's import
//! (native/solder-engine/src/native_library.rs) and Node's addon (native/solder-io-node/src/library.rs).
//!
//! ```text
//! CALL    library (u16 length, bytes) · function (u16 length, bytes) · return kind (u8) · flags (u8: 1, Run in UI thread)
//!         · argument count (u16) · each argument: kind (u8) · length (u32) · bytes
//! ANSWER  status (i32) · the returned bytes and each argument's bytes after the call, each as length (u32) · bytes
//! ```
//!
//! Everything is little-endian. A kind of 0 to 9 is a number (i8…i64, u8…u64, f32, f64), by value for an argument; then
//! come a buffer, a handle, a pointer to a handle, a task's record in a cell and a task's object. A return kind is a
//! number's or 20 for nothing, 21 for a C string and 22 for a Pascal string. The status is 0 or LabVIEW's code (7, 12,
//! 15, 1097), and then nothing follows it. An argument by value answers no bytes: a function cannot change it.

use std::sync::mpsc::{Receiver, Sender, TryRecvError, channel};
use std::sync::{LazyLock, Mutex};
use std::thread;
use std::time::{Duration, Instant};

use crate::library::{Argument, Call, CallResult, LibraryCaller, NumberKind, ReturnKind};
use crate::task_records::node::{task_answer, task_object_for};

const NUMBER_KINDS: [NumberKind; 10] = [
    NumberKind::I8, NumberKind::I16, NumberKind::I32, NumberKind::I64, NumberKind::U8, NumberKind::U16, NumberKind::U32, NumberKind::U64, NumberKind::F32, NumberKind::F64,
];
const BUFFER: u8 = 10;
const HANDLE: u8 = 11;
const HANDLE_POINTER: u8 = 12;
const TASK_RECORD_CELL: u8 = 13;
const TASK_OBJECT: u8 = 14;
const RETURNS_NOTHING: u8 = 20;
const RETURNS_C_STRING: u8 = 21;
const RETURNS_PASCAL_STRING: u8 = 22;
const FLAG_UI_THREAD: u8 = 1;
const SUCCESS: i32 = 0;

/// Every library loaded by the process, shared by every Run and every thread that calls.
static LIBRARY_CALLER: LazyLock<LibraryCaller> = LazyLock::new(LibraryCaller::new);

/// The process' one library caller.
pub fn default_library_caller() -> &'static LibraryCaller {
    &LIBRARY_CALLER
}

type Job = Box<dyn FnOnce() + Send>;

/// The one thread that runs the calls set to Run in UI thread, started by the first of them: always the same, as
/// LabVIEW's UI thread is, for the libraries that must be called from one thread.
static UI_THREAD: LazyLock<Mutex<Sender<Job>>> = LazyLock::new(|| {
    let (jobs, incoming) = channel::<Job>();
    thread::Builder::new()
        .name("solder-library-ui-thread".into())
        .spawn(move || {
            while let Some(job) = next_job(&incoming) {
                job();
            }
        })
        .expect("the library UI thread starts");
    Mutex::new(jobs)
});

/// A call decoded from its message, ready to be made on any thread.
#[derive(Debug, PartialEq)]
pub struct LibraryRequest {
    call: Call,
    ui_thread: bool,
    /// What each argument answers.
    answers: Vec<ArgumentAnswer>,
}

/// What an argument's answer carries.
#[derive(Clone, Copy, Debug, PartialEq)]
enum ArgumentAnswer {
    /// Nothing: it went by value.
    Nothing,
    /// The bytes as the function left them.
    Bytes,
    /// The task whose record the cell holds afterwards ([`task_answer`]).
    Task,
}

/// How long the UI thread looks for the next call before it sleeps, as an I/O thread does (native/solder-engine/src/io_threads.rs).
const SPIN: Duration = Duration::from_micros(50);

/// The next job, looked for awake for [`SPIN`] and then asleep; none when nobody can send one any more.
fn next_job(incoming: &Receiver<Job>) -> Option<Job> {
    let deadline = Instant::now() + SPIN;
    while Instant::now() < deadline {
        match incoming.try_recv() {
            Ok(job) => return Some(job),
            Err(TryRecvError::Disconnected) => return None,
            Err(TryRecvError::Empty) => std::hint::spin_loop(),
        }
    }
    incoming.recv().ok()
}

/// Runs `job`, which must not panic, on the library UI thread, after the ones asked before it.
pub fn run_on_library_ui_thread(job: Job) {
    let sent = UI_THREAD.lock().unwrap_or_else(|poisoned| poisoned.into_inner()).send(job);
    sent.expect("the library UI thread runs as long as the process");
}

/// Whether the call of `message` runs in the UI thread, for whoever carries it to another process and reads no more of it.
pub fn asks_for_ui_thread(message: &[u8]) -> Result<bool, String> {
    let mut reader = Reader { rest: message };
    reader.name_bytes()?;
    reader.name_bytes()?;
    let _return_kind = reader.byte()?;
    Ok(reader.byte()? & FLAG_UI_THREAD != 0)
}

impl LibraryRequest {
    /// The call in `message`, or why it is none: a fault of Solder's own, never the library's.
    pub fn decode(message: &[u8]) -> Result<Self, String> {
        let mut reader = Reader { rest: message };
        let library = reader.name()?;
        let function = reader.name()?;
        let return_kind = return_kind(reader.byte()?)?;
        let ui_thread = reader.byte()? & FLAG_UI_THREAD != 0;
        let count = u16::from_le_bytes(reader.array()?);
        let mut arguments = Vec::with_capacity(count.into());
        let mut answers = Vec::with_capacity(count.into());
        for _ in 0..count {
            let kind = reader.byte()?;
            let (argument, answer) = argument(kind, reader.counted()?)?;
            arguments.push(argument);
            answers.push(answer);
        }
        Ok(Self { call: Call { library, function, return_kind, arguments }, ui_thread, answers })
    }

    /// Whether the call must be made on the library UI thread ([`run_on_library_ui_thread`]).
    pub fn wants_ui_thread(&self) -> bool {
        self.ui_thread
    }

    /// Makes the call on the thread it wants, waiting for the UI thread when that is it, and answers its message.
    pub fn answer(self) -> Vec<u8> {
        if !self.ui_thread {
            return self.answer_here();
        }
        let (answer, answered) = channel();
        run_on_library_ui_thread(Box::new(move || {
            // Whoever asked may be gone: its Run ended.
            let _ = answer.send(self.answer_here());
        }));
        answered.recv().expect("the library UI thread answers every call")
    }

    /// Makes the call on this thread, for whoever took it to the right one, and answers its message.
    pub fn answer_here(self) -> Vec<u8> {
        match LIBRARY_CALLER.call(self.call) {
            Ok(result) => encode_answer(result, &self.answers),
            Err(error) => error.code().to_le_bytes().to_vec(),
        }
    }
}

fn return_kind(kind: u8) -> Result<ReturnKind, String> {
    match kind {
        RETURNS_NOTHING => Ok(ReturnKind::Void),
        RETURNS_C_STRING => Ok(ReturnKind::CString),
        RETURNS_PASCAL_STRING => Ok(ReturnKind::PascalString),
        _ => NUMBER_KINDS.get(usize::from(kind)).copied().map(ReturnKind::Number).ok_or_else(|| format!("a library call asks for a return of kind {kind}")),
    }
}

fn argument(kind: u8, bytes: &[u8]) -> Result<(Argument, ArgumentAnswer), String> {
    let owned = bytes.to_vec();
    Ok(match kind {
        BUFFER => (Argument::Buffer(owned), ArgumentAnswer::Bytes),
        HANDLE => (Argument::Handle(owned), ArgumentAnswer::Bytes),
        HANDLE_POINTER => (Argument::HandlePointer(owned), ArgumentAnswer::Bytes),
        TASK_RECORD_CELL => (Argument::Buffer(owned), ArgumentAnswer::Task),
        TASK_OBJECT => {
            let record: [u8; 8] = bytes.try_into().map_err(|_| "a task is passed as its record's eight bytes".to_string())?;
            let object = task_object_for(u64::from_le_bytes(record) as usize) as u64;
            (Argument::Value { kind: NumberKind::U64, bytes: object.to_le_bytes().to_vec() }, ArgumentAnswer::Nothing)
        }
        _ => {
            let number = *NUMBER_KINDS.get(usize::from(kind)).ok_or_else(|| format!("a library call has an argument of kind {kind}"))?;
            (Argument::Value { kind: number, bytes: owned }, ArgumentAnswer::Nothing)
        }
    })
}

fn encode_answer(result: CallResult, answers: &[ArgumentAnswer]) -> Vec<u8> {
    let mut message = SUCCESS.to_le_bytes().to_vec();
    put_counted(&mut message, &result.returned);
    for (bytes, answer) in result.arguments.iter().zip(answers) {
        match answer {
            ArgumentAnswer::Nothing => put_counted(&mut message, &[]),
            ArgumentAnswer::Bytes => put_counted(&mut message, bytes),
            ArgumentAnswer::Task => put_counted(&mut message, &task_answer(bytes)),
        }
    }
    message
}

fn put_counted(message: &mut Vec<u8>, bytes: &[u8]) {
    message.extend_from_slice(&(bytes.len() as u32).to_le_bytes());
    message.extend_from_slice(bytes);
}

/// Reads a message from its front; a message that ends too soon is an error.
struct Reader<'a> {
    rest: &'a [u8],
}

impl<'a> Reader<'a> {
    fn take(&mut self, count: usize) -> Result<&'a [u8], String> {
        let (taken, rest) = self.rest.split_at_checked(count).ok_or("a library call's message ends too soon")?;
        self.rest = rest;
        Ok(taken)
    }
    fn array<const N: usize>(&mut self) -> Result<[u8; N], String> {
        Ok(self.take(N)?.try_into().expect("as many bytes as were taken"))
    }
    fn byte(&mut self) -> Result<u8, String> {
        Ok(self.array::<1>()?[0])
    }
    fn counted(&mut self) -> Result<&'a [u8], String> {
        let length = u32::from_le_bytes(self.array()?);
        self.take(length as usize)
    }
    fn name_bytes(&mut self) -> Result<&'a [u8], String> {
        let length = u16::from_le_bytes(self.array()?);
        self.take(length.into())
    }
    /// A name, which the system takes as text.
    fn name(&mut self) -> Result<String, String> {
        Ok(String::from_utf8_lossy(self.name_bytes()?).into_owned())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const I32: u8 = 2;
    const U64: u8 = 7;

    /// The message of a call to the C library's `function`.
    fn message(function: &str, return_kind: u8, flags: u8, arguments: &[(u8, &[u8])]) -> Vec<u8> {
        let mut message = Vec::new();
        for name in ["libc.so.6", function] {
            message.extend_from_slice(&(name.len() as u16).to_le_bytes());
            message.extend_from_slice(name.as_bytes());
        }
        message.extend_from_slice(&[return_kind, flags]);
        message.extend_from_slice(&(arguments.len() as u16).to_le_bytes());
        for (kind, bytes) in arguments {
            message.push(*kind);
            put_counted(&mut message, bytes);
        }
        message
    }

    fn expected(returned: &[u8], arguments: &[&[u8]]) -> Vec<u8> {
        let mut answer = vec![0; 4];
        put_counted(&mut answer, returned);
        arguments.iter().for_each(|bytes| put_counted(&mut answer, bytes));
        answer
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn a_call_is_made_on_either_thread_and_answers_what_the_function_gave_and_wrote() {
        for flags in [0, FLAG_UI_THREAD] {
            let call = message("memset", RETURNS_NOTHING, flags, &[(BUFFER, &[0; 4]), (I32, &65i32.to_le_bytes()), (U64, &4u64.to_le_bytes())]);
            assert_eq!(asks_for_ui_thread(&call), Ok(flags == FLAG_UI_THREAD));
            assert_eq!(LibraryRequest::decode(&call).unwrap().answer(), expected(&[], &[b"AAAA", &[], &[]]));
        }
        let call = message("strlen", U64, 0, &[(BUFFER, b"hello\0")]);
        assert_eq!(LibraryRequest::decode(&call).unwrap().answer(), expected(&5u64.to_le_bytes(), &[b"hello\0"]));
    }

    #[cfg(target_os = "linux")]
    #[test]
    fn a_call_that_cannot_be_made_answers_only_labviews_code() {
        let call = message("no_such_function_here", RETURNS_NOTHING, 0, &[]);
        assert_eq!(LibraryRequest::decode(&call).unwrap().answer(), 15i32.to_le_bytes());
    }

    #[test]
    fn a_message_cut_anywhere_or_with_an_unknown_kind_is_refused() {
        let call = message("strlen", U64, 0, &[(BUFFER, b"hello\0")]);
        for length in 0..call.len() {
            assert!(LibraryRequest::decode(&call[..length]).is_err(), "cut at {length}");
        }
        assert!(LibraryRequest::decode(&message("strlen", 99, 0, &[])).is_err());
        assert!(LibraryRequest::decode(&message("strlen", U64, 0, &[(99, &[])])).is_err());
    }
}
