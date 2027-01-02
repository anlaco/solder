//! The Rust host of a Run (DT-126 §3, DT-145): what WebAssembly cannot do for itself. It makes the memory, starts the
//! threads, carries the bytes of the panel both ways and takes the questions to the user to whoever has a screen. What
//! the OVI computes, the order of its clumps and the panel's state are the module's; the JavaScript host
//! (core/runtime/runtime.mjs) does the same for the browser's engine.
//!
//! The Run has a coordinator, a thread that only answers from outside ([`coordinator`]), and a pool whose threads run
//! the clumps inside the module's own scheduler ([`threads`]).

mod coordinator;
mod fine_timer;
mod questions;
mod threads;

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::mpsc::{Sender, channel};
use std::sync::{Arc, OnceLock};
use std::thread;

use wasmtime::{Error, Module};

pub use questions::{Answerer, Question, Reply};

/// What a Run starts from, prepared where the OVI is compiled (core/runtime/run-start.ts): addresses of the module's
/// memory and bytes to put there. The host does not know what they mean.
#[derive(Debug, Clone, Default)]
pub struct RunStart {
    pub memory_pages: u32,
    pub maximum_pages: u32,
    /// The cell of the block `panel_outbox` gathers and of the one `panel_inbox` applies.
    pub outbox_cell: u32,
    pub inbox_cell: u32,
    /// Words written before the first values are applied, then the values of the controls and of the indicators the
    /// diagram reads, as inbox blocks, then more words and strings.
    pub words_before: Vec<(u32, i32)>,
    pub control_values: Vec<u8>,
    pub indicator_values: Vec<u8>,
    pub words_after: Vec<(u32, i32)>,
    pub strings: Vec<(u32, Vec<u8>)>,
    /// Each global item the Run uses: its global, its signature and the cell its slot goes to (DT-116 §3).
    pub globals: Vec<GlobalItem>,
    /// How many clumps the top-level OVI has, and then each plan: their names in a deadlock's message.
    pub clump_counts: Vec<u32>,
    pub threads: u32,
    pub windows_paths: bool,
    pub decimal_separator: u32,
    /// Random Number's seed; the computer's entropy when there is none.
    pub random_seed: Option<u64>,
    /// The memory a former Run of the same module left, for an OVI that stays loaded (DT-045).
    pub former_memory: Option<Vec<u8>>,
    /// Whether the end of the Run gives its memory.
    pub keep_memory: bool,
}

#[derive(Debug, Clone)]
pub struct GlobalItem {
    pub global: String,
    pub signature: String,
    pub slot_cell: u32,
}

/// What a viewer wants of the panel.
#[derive(Debug, Clone, Copy, PartialEq)]
pub enum Wanted {
    Nothing,
    /// What changed since the last time.
    Changes,
    /// Every value and every property: a screen that has just opened (DT-145 §3).
    Whole,
}

/// Who shows the Run. Every function is called on the coordinator's thread, which waits for it.
pub trait Viewer: Send + 'static {
    /// What it wants of the panel now, asked at every pass. While it wants nothing, the module keeps the newest value of
    /// each object, so a slow screen gets fewer values and never a queue (DT-127 §2).
    fn wants(&mut self) -> Wanted {
        Wanted::Changes
    }
    /// What changed on the panel since the last time: the outbox's block as the module wrote it (DT-126 §6).
    fn panel(&mut self, outbox: Vec<u8>);
    /// One block of what the viewers wrote was applied, and the module refused so many of its entries (DT-127 §5).
    fn applied(&mut self, _refused_entries: u32) {}
    /// A question to the user, answered from any thread, now or later.
    fn ask(&mut self, question: Question, answerer: Answerer);
    /// The question of the record `record` is taken back (DT-189): its dialog closes. Gives what answers it, if the user has not.
    fn take_back(&mut self, record: u32) -> Option<Answerer>;
}

/// How a Run ended.
#[derive(Debug, Clone, PartialEq)]
pub enum Ending {
    Done,
    Aborted,
    /// No clump can go on: the names of the parked ones and what each waits for.
    Deadlock { clumps: Vec<String>, message: String },
    /// A clump trapped, or something failed inside Solder.
    Failed(String),
}

/// A Run that has ended: how, and the memory it left when it was asked for.
#[derive(Debug, Clone)]
pub struct Ended {
    pub ending: Ending,
    pub memory: Option<Vec<u8>>,
}

/// What reaches the coordinator from other threads.
enum Command {
    /// Operations finished outside, or a question was answered: their clumps are to be woken.
    Drain,
    /// A viewer wrote controls: an inbox block (DT-127 §5).
    Write(Vec<u8>),
    Abort,
    /// A clump of the pool asked the user something, and is parked.
    Ask { clump: i32, record: u32, about_a_file: bool },
    /// Who asked the question of this record was stopped (DT-189).
    TakeBack { record: u32 },
    /// A thread of the pool ended.
    ThreadEnded(Result<(), String>),
}

/// A Run going on, to be written to and stopped from any thread.
#[derive(Clone)]
pub struct RunControl {
    commands: Sender<Command>,
    module: Module,
    run: Arc<OnceLock<u32>>,
    killed: Arc<AtomicBool>,
}

impl RunControl {
    /// Hands the module what a viewer wrote to the controls, which checks it at the next pass over the panel. A Run
    /// already over takes nothing.
    pub fn write_controls(&self, inbox_block: Vec<u8>) {
        let _ = self.commands.send(Command::Write(inbox_block));
    }

    /// Abort: the clumps stop at their next yield or wait.
    pub fn abort(&self) {
        let _ = self.commands.send(Command::Abort);
    }

    /// The abort of last resort (DT-114 §5): a clump that never yields traps at its next loop back edge.
    pub fn kill(&self) {
        self.killed.store(true, Ordering::SeqCst);
        crate::kill_all_checks();
        if let Some(&run) = self.run.get() {
            // The threads asleep in the scheduler are woken; a Run already over has none.
            let _ = crate::request_abort(&self.module, run);
        }
    }
}

/// Starts a Run of the module `bytes` on threads of its own and gives its control at once; `on_end` is called once,
/// when no thread of it is left.
pub fn start_run(bytes: &[u8], start: RunStart, viewer: impl Viewer, on_end: impl FnOnce(Ended) + Send + 'static) -> Result<RunControl, Error> {
    let module = crate::compile(bytes)?;
    let (commands, received) = channel();
    let control = RunControl { commands, module, run: Arc::default(), killed: Arc::default() };
    let coordinated = control.clone();
    thread::Builder::new().name("solder run".into()).spawn(move || on_end(coordinator::coordinate(start, coordinated, received, viewer)))?;
    Ok(control)
}
