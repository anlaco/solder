//! The one queue of finished operations of each Run (DT-128 §2). A native import that has to wait for the outside parks
//! its clump through the module's `park_external`, starts the operation on an I/O thread ([`start_external`]) and
//! returns at once, so the thread of the Run goes on with other clumps. When the operation ends, its answer and the
//! bytes it writes are queued as finished for the Run, and the Run's driver is told. The driver then calls [`drain`] on
//! the coordinator's instance, which writes each operation's outputs and only then wakes its clump: a clump never runs
//! again before what its operation gave is in the memory. The queue knows nothing of what an operation is (VISA, a file,
//! a library call, later DAQ and the dialogs).
//!
//! A Run's queue is found by its memory's id, as the Run's module and memory are ([`crate::registry`]).

use std::collections::HashMap;
use std::panic::{catch_unwind, AssertUnwindSafe};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard};

use wasmtime::{AsContextMut, Caller, Error, Instance};

use crate::{io_threads, memory_cells, registry};

/// The module's export that parks the calling clump for an answer from outside and gives its number.
const PARK_EXTERNAL_EXPORT: &str = "park_external";
/// The module's export that wakes a parked clump on a thread's deque with its answer: (thread, clump, answer).
const WAKE_EXTERNAL_EXPORT: &str = "wake_external";

/// What an operation writes into the Run's memory before its clump is woken.
#[derive(Debug, Clone, PartialEq)]
pub enum Output {
    /// Bytes at a fixed address of the node's own (its request record, a number's place).
    Bytes { address: u32, bytes: Vec<u8> },
    /// The bytes of a string block, whose handle is in `cell`: the module resizes the block to hold them.
    Block { cell: u32, bytes: Vec<u8> },
}

/// What an operation gives when it ends: the value its clump resumes with, and what it writes first.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct Completion {
    pub answer: i32,
    pub outputs: Vec<Output>,
}

/// An operation that ended, for the clump it belongs to; `Err` when it failed inside Solder, which ends
/// the Run rather than leave the clump parked for ever.
struct Finished {
    clump: i32,
    outcome: Result<Completion, String>,
}

/// What tells a Run's driver that it has finished operations to drain; called on the I/O thread that finished one.
pub type Notifier = Arc<dyn Fn() + Send + Sync>;

struct RunQueue {
    finished: Vec<Finished>,
    notify: Notifier,
}

static QUEUES: LazyLock<Mutex<HashMap<u32, RunQueue>>> = LazyLock::new(|| Mutex::new(HashMap::new()));

fn queues() -> MutexGuard<'static, HashMap<u32, RunQueue>> {
    // Every change under the lock is one push, insert or take, so a panic leaves nothing half written.
    QUEUES.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// Opens the queue of the Run of memory `run`, whose driver `notify` tells, before the Run starts.
pub fn open_queue(run: u32, notify: Notifier) {
    queues().insert(run, RunQueue { finished: Vec::new(), notify });
}

/// Whether the Run of memory `run` still has its queue: it has not ended.
pub fn has_queue(run: u32) -> bool {
    queues().contains_key(&run)
}

/// Closes the Run's queue when the Run ends: what is in it, and whatever finishes later, is dropped.
pub fn close_queue(run: u32) {
    queues().remove(&run);
}

/// Parks the clump that called the import of `caller` and runs `operation` on an I/O thread; when it ends, it is
/// queued as finished for `run` and the Run's driver is told. The import then returns at once. A Run whose driver
/// opened no queue would never wake the clump: the import fails instead.
pub fn start_external<H>(caller: &mut Caller<'_, H>, run: u32, operation: impl FnOnce() -> Completion + Send + 'static) -> Result<(), Error> {
    start_external_on(caller, run, io_threads::run, || Ok(operation()))
}

/// [`start_external`] on the thread `start` runs a job on, for an operation that must be made on one of its own. One that
/// answers why it failed inside Solder ends the Run, as one that panics.
pub fn start_external_on<H>(caller: &mut Caller<'_, H>, run: u32, start: fn(io_threads::Job), operation: impl FnOnce() -> Result<Completion, String> + Send + 'static) -> Result<(), Error> {
    if !queues().contains_key(&run) {
        return Err(Error::msg("this Run's driver drains no finished operations, so an external wait could never end (DT-128 §2)"));
    }
    let clump = park(caller)?;
    start(Box::new(move || {
        let outcome = caught(operation).unwrap_or_else(Err);
        finish(run, Finished { clump, outcome });
    }));
    Ok(())
}

/// Parks the clump that called the import of `caller`, and gives its number, for an answer that [`complete`] brings.
pub fn park<H>(caller: &mut Caller<'_, H>) -> Result<i32, Error> {
    let park = caller
        .get_export(PARK_EXTERNAL_EXPORT)
        .and_then(|export| export.into_func())
        .ok_or_else(|| Error::msg("the module does not export park_external"))?
        .typed::<(), i32>(&*caller)?;
    park.call(&mut *caller, ())
}

/// The answer to `clump` of `run`, parked for something no I/O thread does (a question to the user).
pub fn complete(run: u32, clump: i32, completion: Completion) {
    finish(run, Finished { clump, outcome: Ok(completion) });
}

/// Queues `finished` for `run` and tells its driver; a Run already over has no queue, and the operation is dropped.
fn finish(run: u32, finished: Finished) {
    let notify = {
        let mut queues = queues();
        let Some(queue) = queues.get_mut(&run) else { return };
        queue.finished.push(finished);
        queue.notify.clone()
    };
    // Outside the lock: the driver may drain at once, on this thread.
    notify();
}

/// Writes the outputs of every operation of `run` finished so far and wakes each one's clump on `thread`'s deque,
/// through `instance`, the coordinator's, in `store`. Answers how many it woke; fails when an operation failed.
pub fn drain(mut store: impl AsContextMut, instance: &Instance, thread: i32, run: u32) -> Result<usize, Error> {
    let finished = queues().get_mut(&run).map(|queue| std::mem::take(&mut queue.finished)).unwrap_or_default();
    if finished.is_empty() {
        return Ok(0);
    }
    let memory = registry::memory(run).ok_or_else(|| Error::msg("the Run's memory is gone"))?;
    let resize = instance.get_typed_func::<(i32, i32), i32>(&mut store, memory_cells::RESIZE_EXPORT)?;
    let wake = instance.get_typed_func::<(i32, i32, i32), ()>(&mut store, WAKE_EXTERNAL_EXPORT)?;
    let count = finished.len();
    for Finished { clump, outcome } in finished {
        let completion = outcome.map_err(|reason| Error::msg(format!("an external operation failed inside Solder: {reason}")))?;
        for output in &completion.outputs {
            match output {
                Output::Bytes { address, bytes } => memory_cells::write(&memory, *address as usize, bytes)?,
                Output::Block { cell, bytes } => memory_cells::fill_block(&mut store, &resize, &memory, *cell as i32, bytes)?,
            }
        }
        wake.call(&mut store, (thread, clump, completion.answer))?;
    }
    Ok(count)
}

/// What `operation` answers, or what its panic said: a fault of Solder's fails one operation, never the whole process.
pub fn caught<Answer>(operation: impl FnOnce() -> Answer) -> Result<Answer, String> {
    catch_unwind(AssertUnwindSafe(operation)).map_err(|panic| panic_text(panic.as_ref()))
}

/// What a panic said, when it said it with a string.
fn panic_text(panic: &(dyn std::any::Any + Send)) -> String {
    panic
        .downcast_ref::<&str>()
        .map(|text| text.to_string())
        .or_else(|| panic.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| "a panic with no message".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_panic_is_an_answer_that_says_what_it_said() {
        assert_eq!(caught(|| 7), Ok(7));
        assert_eq!(caught(|| -> i32 { panic!("a fault") }), Err("a fault".into()));
        let port = 5;
        assert_eq!(caught(|| -> i32 { panic!("a fault on {port}") }), Err("a fault on 5".into()));
    }
}
