//! The coordinator of a Run: it prepares the memory, starts the pool, passes over the panel at the display's pace,
//! wakes the clumps whose answer came from outside, and turns Abort and failures into the module's abort flag. It runs
//! no clump, so nothing the diagram does delays the panel or Abort.

use std::collections::VecDeque;
use std::hash::{BuildHasher, RandomState};
use std::sync::mpsc::{Receiver, RecvTimeoutError, TryRecvError};
use std::time::{Duration, Instant};

use wasmtime::{Error, Instance, SharedMemory, Store, TypedFunc};

use super::fine_timer::FineTimer;
use super::threads::{self, PoolHost, failure_text};
use super::{Command, Ended, Ending, RunControl, RunStart, Viewer, Wanted, questions};
use crate::{Killed, clocks, completions, globals, memory_cells};

/// How often it passes over the panel: about a frame of the display (unverified in LabVIEW), as runtime.mjs.
const DISPLAY_PASS: Duration = Duration::from_millis(16);

/// The scheduler's header in the memory and its fields: `SCHEDULER` (core/compiler/linear-memory.ts) and `HEADER`
/// (core/compiler/scheduler-layout.ts).
const SCHEDULER: usize = 144;
const HEADER_CLUMPS: usize = SCHEDULER;
const HEADER_RUN_STATE: usize = SCHEDULER + 44;
const HEADER_PATH_RULES: usize = SCHEDULER + 100;
const HEADER_CLOCK_ORIGIN: usize = SCHEDULER + 104;
const HEADER_VIRTUAL_NOW: usize = SCHEDULER + 112;
const HEADER_DECIMAL_SEPARATOR: usize = SCHEDULER + 120;
const HEADER_RANDOM_STATE: usize = SCHEDULER + 128;
/// `MEMORY_FULL` (core/compiler/heap.ts): not 0 once the memory could not grow.
const MEMORY_FULL: usize = 20;
/// The words of `outOfMemoryError` (core/runtime/scheduler.mjs).
const OUT_OF_MEMORY: &str = "The OVI ran out of memory.";
/// `RUN_STATUS`.
const STATUS_ABORTED: i32 = 2;
const STATUS_DEADLOCK: i32 = 3;
/// `CLUMP_BYTES`, `CLUMP.state`, and what that word holds: `STATE.parked` in its low byte, and over it the `PARK_KIND`.
const CLUMP_BYTES: usize = 112;
const CLUMP_STATE: usize = 4;
const PHASE_MASK: i32 = 0xff;
const PARK_KIND_SHIFT: u32 = 8;
const STATE_PARKED: i32 = 3;
/// Why a parked clump waits, by `PARK_KIND`, for the message of a deadlock.
const PARK_REASONS: [&str; 7] = [
    "", "yields its turn", "waits for a timer", "waits for its turn at a non-reentrant subOVI", "waits for the clumps it started", "waits for an answer from outside", "waits for a queue",
];

const PAGE_BYTES: usize = 65536;

/// How long it looks for the next command awake once it has attended to one, as the I/O threads do ([`crate::io_threads`]):
/// a loop of quick library calls has the next answer before that, and waking a thread that sleeps costs more than a call.
const SPIN: Duration = Duration::from_micros(if cfg!(windows) { 200 } else { 50 });

/// The coordinator's own instance of the module and what it calls in it.
struct Module {
    store: Store<PoolHost>,
    instance: Instance,
    memory: SharedMemory,
    run: u32,
    resize: memory_cells::Resize,
    panel_outbox: TypedFunc<i32, ()>,
    panel_inbox: TypedFunc<(), i32>,
    request_abort: TypedFunc<(), ()>,
}

/// Runs the OVI to its end, and frees what the Run held.
pub(super) fn coordinate(mut start: RunStart, control: RunControl, commands: Receiver<Command>, mut viewer: impl Viewer) -> Ended {
    let _fine_timer = FineTimer::new();
    let run = match crate::new_memory(start.memory_pages, start.maximum_pages) {
        Ok(run) => run,
        Err(error) => return Ended { ending: Ending::Failed(failure_text(&error)), memory: None },
    };
    let _ = control.run.set(run);
    let finished = control.commands.clone();
    completions::open_queue(run, std::sync::Arc::new(move || drop(finished.send(Command::Drain))));
    let ending = run_to_end(&mut start, &control, run, &commands, &mut viewer).unwrap_or_else(|error| Ending::Failed(failure_text(&error)));
    let out_of_memory = matches!(ending, Ending::Failed(_)) && ran_out_of_memory(run);
    let ending = if out_of_memory { Ending::Failed(OUT_OF_MEMORY.to_owned()) } else { ending };
    // A full memory would leave no room to the next Run, which starts afresh instead.
    let memory = crate::memory(run).filter(|_| start.keep_memory && !out_of_memory).map(|memory| memory.data().iter().map(|byte| unsafe { *byte.get() }).collect());
    crate::forget_memory(run);
    Ended { ending, memory }
}

fn run_to_end(start: &mut RunStart, control: &RunControl, run: u32, commands: &Receiver<Command>, viewer: &mut impl Viewer) -> Result<Ending, Error> {
    let mut module = Module::new(control, run)?;
    module.prepare(start)?;
    module.pass_over_panel(start, viewer, &mut VecDeque::new())?;
    let threads = start.threads.max(1);
    module.instance.get_typed_func::<(i32, f64), ()>(&mut module.store, "prepare_run")?.call(&mut module.store, (threads as i32, clocks::epoch_milliseconds()))?;
    for number in 0..threads {
        if let Err(error) = threads::start(control, run, number) {
            // It counts as a thread that failed, so that the others are stopped and waited for.
            let _ = control.commands.send(Command::ThreadEnded(Err(error.to_string())));
        }
    }
    let failure = Coordination { module: &mut module, control, start, commands, viewer, threads, failure: None, written: VecDeque::new() }.until_every_thread_ends();
    match failure {
        Some(failure) => Ok(Ending::Failed(failure)),
        None => module.ending(start),
    }
}

/// The Run while its threads are at work.
struct Coordination<'run, V: Viewer> {
    module: &'run mut Module,
    control: &'run RunControl,
    start: &'run RunStart,
    commands: &'run Receiver<Command>,
    viewer: &'run mut V,
    threads: u32,
    failure: Option<String>,
    /// The inbox blocks not handed to the module yet, each applied by itself: a malformed one ends its own walk, never
    /// another's. The module takes the next once it has none left, which an event that locks the panel delays (DT-146 §5).
    written: VecDeque<Vec<u8>>,
}

impl<V: Viewer> Coordination<'_, V> {
    /// Attends to the Run until no thread is left, and gives what made it fail, if anything did.
    fn until_every_thread_ends(mut self) -> Option<String> {
        let mut going = self.threads;
        let mut next_pass = Instant::now() + DISPLAY_PASS;
        while going > 0 {
            match self.next_command(next_pass) {
                Ok(Command::ThreadEnded(ended)) => {
                    going -= 1;
                    if let Err(failure) = ended {
                        self.fail(failure);
                    }
                }
                Ok(command) => {
                    let done = self.attend(command);
                    self.fail_on_error(done);
                }
                Err(RecvTimeoutError::Timeout) => {}
                // This coordinator holds a sender of its own, so the channel never closes under it.
                Err(RecvTimeoutError::Disconnected) => break,
            }
            if Instant::now() >= next_pass {
                self.pass();
                next_pass = Instant::now() + DISPLAY_PASS;
            }
        }
        self.last_pass();
        self.failure
    }

    /// The next command, looked for awake for [`SPIN`] and then asleep until `deadline`.
    fn next_command(&self, deadline: Instant) -> Result<Command, RecvTimeoutError> {
        let awake_until = (Instant::now() + SPIN).min(deadline);
        while Instant::now() < awake_until {
            match self.commands.try_recv() {
                Ok(command) => return Ok(command),
                Err(TryRecvError::Disconnected) => return Err(RecvTimeoutError::Disconnected),
                Err(TryRecvError::Empty) => std::hint::spin_loop(),
            }
        }
        self.commands.recv_timeout(deadline.saturating_duration_since(Instant::now()))
    }

    fn attend(&mut self, command: Command) -> Result<(), Error> {
        match command {
            Command::Drain => {
                completions::drain(&mut self.module.store, &self.module.instance, self.threads as i32, self.module.run)?;
            }
            Command::Write(block) => {
                // At once, not at the next pass: it may be an event some structure waits for (DT-146 §1).
                self.written.push_back(block);
                self.module.apply_written(self.start, self.viewer, &mut self.written)?;
            }
            Command::Abort => self.module.request_abort.call(&mut self.module.store, ())?,
            Command::Ask { clump, record, about_a_file } => {
                // The panel behind a dialog shows the last values.
                self.module.pass_over_panel(self.start, self.viewer, &mut self.written)?;
                let (question, answerer) = questions::read(self.control, &self.module.memory, self.module.run, clump, record, about_a_file)?;
                self.viewer.ask(question, answerer);
            }
            Command::TakeBack { record } => {
                // One the user has answered meanwhile is no longer there.
                if let Some(answerer) = self.viewer.take_back(record) {
                    answerer.answer_as_closed();
                }
            }
            Command::ThreadEnded(_) => {}
        }
        Ok(())
    }

    fn pass(&mut self) {
        let wanted = self.viewer.wants();
        let shown = if wanted == Wanted::Nothing { Ok(()) } else { self.module.show_panel(self.start, self.viewer, wanted) };
        let passed = shown.and_then(|()| self.module.apply_written(self.start, self.viewer, &mut self.written));
        self.fail_on_error(passed);
    }

    /// The values the Run ended with, wanted or not: there is no later pass to give them.
    fn last_pass(&mut self) {
        let passed = self.module.pass_over_panel(self.start, self.viewer, &mut self.written);
        self.fail_on_error(passed);
    }

    fn fail_on_error(&mut self, done: Result<(), Error>) {
        if let Err(error) = done {
            self.fail(failure_text(&error));
        }
    }

    /// The first failure is the Run's; the others are its threads leaving.
    fn fail(&mut self, failure: String) {
        self.failure.get_or_insert(failure);
        // A Run killed traps at every call; its threads were woken by the kill.
        let _ = self.module.request_abort.call(&mut self.module.store, ());
    }
}

impl Module {
    fn new(control: &RunControl, run: u32) -> Result<Module, Error> {
        let host = PoolHost::new(&control.module, control.commands.clone());
        let (mut store, instance) = crate::instantiate(&control.module, run, host, &Killed::from_handle(control.killed.clone()))?;
        Ok(Module {
            memory: crate::memory(run).ok_or_else(|| Error::msg("the Run's memory is gone"))?,
            run,
            resize: instance.get_typed_func(&mut store, memory_cells::RESIZE_EXPORT)?,
            panel_outbox: instance.get_typed_func(&mut store, "panel_outbox")?,
            panel_inbox: instance.get_typed_func(&mut store, "panel_inbox")?,
            request_abort: instance.get_typed_func(&mut store, "request_abort")?,
            store,
            instance,
        })
    }

    /// The memory as the Run starts, in runtime.mjs's order.
    fn prepare(&mut self, start: &mut RunStart) -> Result<(), Error> {
        self.instance.get_typed_func::<(), ()>(&mut self.store, "initialize")?.call(&mut self.store, ())?;
        self.write_word(HEADER_PATH_RULES, i32::from(start.windows_paths))?;
        self.write_word(HEADER_DECIMAL_SEPARATOR, start.decimal_separator as i32)?;
        let seed = start.random_seed.unwrap_or_else(entropy);
        memory_cells::write(&self.memory, HEADER_RANDOM_STATE, &seed.to_le_bytes())?;
        if let Some(former) = start.former_memory.take() {
            self.restore(&former)?;
        }
        self.write_words(&start.words_before)?;
        self.apply(start.inbox_cell, &start.control_values, "panel_inbox")?;
        self.apply(start.inbox_cell, &start.indicator_values, "panel_start")?;
        self.write_words(&start.words_after)?;
        for (cell, bytes) in &start.strings {
            memory_cells::fill_block(&mut self.store, &self.resize, &self.memory, *cell as i32, bytes)?;
        }
        for item in &start.globals {
            self.write_word(item.slot_cell as usize, globals::slot_of(&item.global, &item.signature) as i32)?;
        }
        // A pool runs on the real clock, measured from the epoch (core/runtime/run-clock.mjs).
        memory_cells::write(&self.memory, HEADER_CLOCK_ORIGIN, &0f64.to_le_bytes())?;
        memory_cells::write(&self.memory, HEADER_VIRTUAL_NOW, &f64::NAN.to_le_bytes())
    }

    /// The memory a former Run of the same module left, whole.
    fn restore(&mut self, former: &[u8]) -> Result<(), Error> {
        let missing = former.len().saturating_sub(self.memory.data_size()).div_ceil(PAGE_BYTES);
        if missing > 0 {
            self.memory.grow(missing as u64)?;
        }
        memory_cells::write(&self.memory, 0, former)
    }

    fn write_word(&self, address: usize, value: i32) -> Result<(), Error> {
        memory_cells::write(&self.memory, address, &value.to_le_bytes())
    }

    fn write_words(&self, words: &[(u32, i32)]) -> Result<(), Error> {
        words.iter().try_for_each(|&(address, value)| self.write_word(address as usize, value))
    }

    /// Hands the module `block`, in the inbox's form, and has its export `apply_export` check it and apply it.
    fn apply(&mut self, inbox_cell: u32, block: &[u8], apply_export: &str) -> Result<(), Error> {
        if block.is_empty() {
            return Ok(());
        }
        memory_cells::fill_block(&mut self.store, &self.resize, &self.memory, inbox_cell as i32, block)?;
        self.instance.get_typed_func::<(), i32>(&mut self.store, apply_export)?.call(&mut self.store, ())?;
        Ok(())
    }

    /// What changed on the panel goes to the viewer, and then what the viewers wrote into the module.
    fn pass_over_panel(&mut self, start: &RunStart, viewer: &mut impl Viewer, written: &mut VecDeque<Vec<u8>>) -> Result<(), Error> {
        self.show_panel(start, viewer, Wanted::Changes)?;
        self.apply_written(start, viewer, written)
    }

    /// The outbox's block to the viewer, with what it wants, if there is any.
    fn show_panel(&mut self, start: &RunStart, viewer: &mut impl Viewer, wanted: Wanted) -> Result<(), Error> {
        self.panel_outbox.call(&mut self.store, i32::from(wanted == Wanted::Whole))?;
        let outbox = memory_cells::block_bytes(&self.memory, start.outbox_cell as i32)?;
        if !outbox.is_empty() {
            viewer.panel(outbox);
        }
        Ok(())
    }

    /// What the viewers wrote into the module, one block after another, until it keeps something of one: the panel is locked.
    fn apply_written(&mut self, start: &RunStart, viewer: &mut impl Viewer, written: &mut VecDeque<Vec<u8>>) -> Result<(), Error> {
        let mut holds = self.inbox_holds(start)?;
        while holds || !written.is_empty() {
            if !holds && let Some(block) = written.pop_front() {
                memory_cells::fill_block(&mut self.store, &self.resize, &self.memory, start.inbox_cell as i32, &block)?;
            }
            let refused = self.panel_inbox.call(&mut self.store, ())?;
            holds = self.inbox_holds(start)?;
            if !holds || refused > 0 {
                viewer.applied(refused as u32);
            }
            if holds {
                break;
            }
        }
        Ok(())
    }

    /// Whether the module keeps entries of the last block it was handed.
    fn inbox_holds(&self, start: &RunStart) -> Result<bool, Error> {
        Ok(!memory_cells::block_bytes(&self.memory, start.inbox_cell as i32)?.is_empty())
    }

    /// How a Run whose threads have all ended without failing did end.
    fn ending(&self, start: &RunStart) -> Result<Ending, Error> {
        Ok(match self.read_word(HEADER_RUN_STATE)? {
            STATUS_ABORTED => Ending::Aborted,
            STATUS_DEADLOCK => self.deadlock(start)?,
            _ => Ending::Done,
        })
    }

    /// The parked clumps of a Run that cannot go on, named as the module's exports are (`c0`, `p0c1`), and why each waits.
    fn deadlock(&self, start: &RunStart) -> Result<Ending, Error> {
        let records = self.read_word(HEADER_CLUMPS)? as u32 as usize;
        let names = start.clump_counts.iter().enumerate().flat_map(|(group, &count)| (0..count).map(move |index| if group == 0 { format!("c{index}") } else { format!("p{}c{index}", group - 1) }));
        let mut clumps = Vec::new();
        let mut reasons = Vec::new();
        for (id, name) in names.enumerate() {
            let record = records + id * CLUMP_BYTES;
            let state = self.read_word(record + CLUMP_STATE)?;
            if state & PHASE_MASK == STATE_PARKED {
                let reason = PARK_REASONS.get((state >> PARK_KIND_SHIFT) as usize).copied().unwrap_or_default();
                reasons.push(format!("{name} {reason}"));
                clumps.push(name);
            }
        }
        let who = if reasons.is_empty() { "no clump can run".to_owned() } else { reasons.join("; ") };
        Ok(Ending::Deadlock { clumps, message: format!("The OVI can no longer go on: {who}.") })
    }

    fn read_word(&self, address: usize) -> Result<i32, Error> {
        Ok(i32::from_le_bytes(memory_cells::read(&self.memory, address)?))
    }
}

/// Did a thread ask the heap for more than the memory can grow to (DT-148 §8)?
fn ran_out_of_memory(run: u32) -> bool {
    crate::memory(run).and_then(|memory| memory_cells::read::<4>(&memory, MEMORY_FULL).ok()).is_some_and(|word| i32::from_le_bytes(word) != 0)
}

/// 64 bits of the computer's entropy, which the standard library keys its hash maps with.
fn entropy() -> u64 {
    RandomState::new().hash_one(0)
}
