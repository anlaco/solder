//! A whole Run on the Rust host (DT-145 §8) for JavaScript: the editor's Runs on wasmtime and the tests start it here,
//! hear its events on the JavaScript thread and write to it by its number. What a Run starts from and what its panel's
//! bytes mean is JavaScript's own (core/runtime/run-start.ts, panel-outbox-reader.mjs); this only carries them.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard};

use napi::Status;
use napi::bindgen_prelude::{BigInt, Buffer, Uint8Array, Unknown};
use napi::threadsafe_function::{ThreadsafeFunction, ThreadsafeFunctionCallMode};
use napi_derive::napi;
use solder_engine::run_host::{Answerer, Ended, Ending, GlobalItem, Question, Reply, RunControl, RunStart, Viewer, start_run};

/// [`RunStart`] as JavaScript gives it; words come as address, value, address, value…
#[napi(object)]
pub struct EngineRunStart {
    pub memory_pages: u32,
    pub maximum_pages: u32,
    pub outbox_cell: u32,
    pub inbox_cell: u32,
    pub words_before: Vec<i32>,
    pub control_values: Uint8Array,
    pub indicator_values: Uint8Array,
    pub words_after: Vec<i32>,
    pub string_cells: Vec<u32>,
    pub strings: Vec<Uint8Array>,
    pub globals: Vec<EngineGlobalItem>,
    pub clump_counts: Vec<u32>,
    pub threads: u32,
    pub windows_paths: bool,
    pub decimal_separator: u32,
    pub random_seed: Option<BigInt>,
    pub former_memory: Option<Uint8Array>,
    pub keep_memory: bool,
    /// The engine session it belongs to, whose abort of last resort reaches it (`engine_kill_group`).
    pub group: Option<u32>,
}

#[napi(object)]
pub struct EngineGlobalItem {
    pub global: String,
    pub signature: String,
    pub slot_cell: u32,
}

/// Something a Run tells: `kind` says which of the other fields it has.
#[napi(object)]
#[derive(Default)]
pub struct EngineRunEvent {
    /// "panel", "applied" (a block written; how many entries were refused, in `numbers`), "error-question", "button-question", "file-question", "question-closed" (taken back: its dialog closes), or how it ended: "done", "aborted", "deadlock", "failed".
    pub kind: String,
    /// The outbox's block, or the memory the Run left when it was asked for.
    pub bytes: Option<Buffer>,
    pub message: Option<String>,
    pub clumps: Option<Vec<String>>,
    /// A question's number, which its answer names.
    pub question: Option<u32>,
    /// The numbers of a question: `[automatic, dialog type, status, code, node]` or `[request, number, second number, multiple]`.
    pub numbers: Option<Vec<i32>>,
    /// Its texts: `[source, message]`, the message and the buttons, or those it is about.
    pub texts: Option<Vec<Buffer>>,
    pub prompt: Option<Buffer>,
    pub start: Option<Buffer>,
}

/// The answer to a question: `stop` ends the Run; the others are a file function's.
#[napi(object)]
pub struct EngineRunReply {
    pub stop: bool,
    pub error: i32,
    pub yes: bool,
    pub text: Option<Uint8Array>,
    pub about_a_file: bool,
    /// The place of the button pressed, for a dialog of buttons.
    pub button: Option<i32>,
}

type OnEvent = ThreadsafeFunction<EngineRunEvent, Unknown<'static>, EngineRunEvent, Status, false>;

/// The Runs going on, by their number, each with its engine session.
static RUNS: LazyLock<Mutex<HashMap<u32, (RunControl, Option<u32>)>>> = LazyLock::new(|| Mutex::new(HashMap::new()));
/// The questions not answered yet, by their number, each with its Run's.
static QUESTIONS: LazyLock<Mutex<HashMap<u32, (u32, Answerer)>>> = LazyLock::new(|| Mutex::new(HashMap::new()));
static NEXT_NUMBER: AtomicU32 = AtomicU32::new(1);

fn locked<T>(map: &'static LazyLock<Mutex<T>>) -> MutexGuard<'static, T> {
    // Each change under these locks is one insert or one removal.
    map.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// JavaScript as a Run's viewer: each event is queued for its thread.
struct JsViewer {
    run: u32,
    on_event: Arc<OnEvent>,
}

fn tell(on_event: &OnEvent, event: EngineRunEvent) {
    // The JavaScript thread may be gone, and then no one hears.
    on_event.call(event, ThreadsafeFunctionCallMode::NonBlocking);
}

impl Viewer for JsViewer {
    fn panel(&mut self, outbox: Vec<u8>) {
        tell(&self.on_event, EngineRunEvent { kind: "panel".into(), bytes: Some(outbox.into()), ..Default::default() });
    }

    fn applied(&mut self, refused_entries: u32) {
        tell(&self.on_event, EngineRunEvent { kind: "applied".into(), numbers: Some(vec![refused_entries as i32]), ..Default::default() });
    }

    fn ask(&mut self, question: Question, answerer: Answerer) {
        let number = NEXT_NUMBER.fetch_add(1, Ordering::Relaxed);
        locked(&QUESTIONS).insert(number, (self.run, answerer));
        let event = EngineRunEvent { question: Some(number), ..Default::default() };
        tell(
            &self.on_event,
            match question {
                Question::Error { automatic, dialog_type, status, code, source, message, node } => {
                    EngineRunEvent { kind: "error-question".into(), numbers: Some(vec![automatic.into(), dialog_type, status.into(), code, node]), texts: Some(vec![source.into(), message.into()]), ..event }
                }
                Question::Buttons { message, buttons } => {
                    let texts = std::iter::once(message).chain(buttons).map(Buffer::from).collect();
                    EngineRunEvent { kind: "button-question".into(), texts: Some(texts), ..event }
                }
                Question::File { request, number, second_number, multiple, texts, prompt, start } => EngineRunEvent {
                    kind: "file-question".into(),
                    numbers: Some(vec![request, number, second_number, multiple.into()]),
                    texts: Some(texts.into_iter().map(Buffer::from).collect()),
                    prompt: prompt.map(Buffer::from),
                    start: Some(start.into()),
                    ..event
                },
            },
        );
    }

    fn take_back(&mut self, record: u32) -> Option<Answerer> {
        let mut questions = locked(&QUESTIONS);
        let number = questions.iter().find(|(_, (run, answerer))| *run == self.run && answerer.record() == record).map(|(number, _)| *number)?;
        let (_, answerer) = questions.remove(&number)?;
        tell(&self.on_event, EngineRunEvent { kind: "question-closed".into(), question: Some(number), ..Default::default() });
        Some(answerer)
    }
}

fn ending_event(Ended { ending, memory }: Ended) -> EngineRunEvent {
    let event = EngineRunEvent { bytes: memory.map(Buffer::from), ..Default::default() };
    match ending {
        Ending::Done => EngineRunEvent { kind: "done".into(), ..event },
        Ending::Aborted => EngineRunEvent { kind: "aborted".into(), ..event },
        Ending::Deadlock { clumps, message } => EngineRunEvent { kind: "deadlock".into(), clumps: Some(clumps), message: Some(message), ..event },
        Ending::Failed(message) => EngineRunEvent { kind: "failed".into(), message: Some(message), ..event },
    }
}

fn pairs(words: &[i32]) -> Vec<(u32, i32)> {
    words.chunks_exact(2).map(|pair| (pair[0] as u32, pair[1])).collect()
}

fn run_start(start: EngineRunStart) -> RunStart {
    RunStart {
        memory_pages: start.memory_pages,
        maximum_pages: start.maximum_pages,
        outbox_cell: start.outbox_cell,
        inbox_cell: start.inbox_cell,
        words_before: pairs(&start.words_before),
        control_values: start.control_values.to_vec(),
        indicator_values: start.indicator_values.to_vec(),
        words_after: pairs(&start.words_after),
        strings: start.string_cells.into_iter().zip(start.strings.iter().map(|text| text.to_vec())).collect(),
        globals: start.globals.into_iter().map(|item| GlobalItem { global: item.global, signature: item.signature, slot_cell: item.slot_cell }).collect(),
        clump_counts: start.clump_counts,
        threads: start.threads,
        windows_paths: start.windows_paths,
        decimal_separator: start.decimal_separator,
        random_seed: start.random_seed.map(|seed| seed.get_u64().1),
        former_memory: start.former_memory.map(|memory| memory.to_vec()),
        keep_memory: start.keep_memory,
    }
}

/// Starts a Run of the module `bytes` on the Rust host and gives its number; `on_event` hears it until it ends.
#[napi]
pub fn engine_run_start(bytes: Uint8Array, start: EngineRunStart, on_event: OnEvent) -> napi::Result<u32> {
    let number = NEXT_NUMBER.fetch_add(1, Ordering::Relaxed);
    let group = start.group;
    let on_event = Arc::new(on_event);
    let viewer = JsViewer { run: number, on_event: on_event.clone() };
    // Held until the control is kept, so that a Run that ends at once finds it to remove.
    let mut runs = locked(&RUNS);
    let control = start_run(&bytes, run_start(start), viewer, move |ended| {
        locked(&RUNS).remove(&number);
        // What the user was still asked has no Run to answer to.
        locked(&QUESTIONS).retain(|_, (run, _)| *run != number);
        tell(&on_event, ending_event(ended));
    })
    .map_err(|error| napi::Error::from_reason(format!("{error:?}")))?;
    runs.insert(number, (control, group));
    Ok(number)
}

fn with_run(number: u32, act: impl FnOnce(&RunControl)) {
    // A Run already over takes nothing more.
    let control = locked(&RUNS).get(&number).map(|(control, _)| control.clone());
    if let Some(control) = control {
        act(&control);
    }
}

/// The abort of last resort for every Run of an engine session (DT-114 §5).
pub(crate) fn kill_group(group: u32) {
    let members: Vec<RunControl> = locked(&RUNS).values().filter(|(_, owner)| *owner == Some(group)).map(|(control, _)| control.clone()).collect();
    members.iter().for_each(RunControl::kill);
}

/// What a viewer wrote to the controls, an inbox block (DT-127 §5).
#[napi]
pub fn engine_run_write(run: u32, block: Uint8Array) {
    with_run(run, |control| control.write_controls(block.to_vec()));
}

#[napi]
pub fn engine_run_abort(run: u32) {
    with_run(run, RunControl::abort);
}

/// The abort of last resort (DT-114 §5).
#[napi]
pub fn engine_run_kill(run: u32) {
    with_run(run, RunControl::kill);
}

#[napi]
pub fn engine_run_answer(question: u32, reply: EngineRunReply) {
    let Some((_, answerer)) = locked(&QUESTIONS).remove(&question) else { return };
    answerer.answer(match reply {
        EngineRunReply { stop: true, .. } => Reply::Stop,
        EngineRunReply { about_a_file: true, error, yes, text, .. } => Reply::File { error, yes, text: text.map(|text| text.to_vec()) },
        EngineRunReply { button: Some(pressed), .. } => Reply::Button(pressed),
        _ => Reply::GoOn,
    });
}
