//! The threads on which external operations wait (DT-128 §2), so that no thread of a Run ever does. An operation may
//! block for as long as the outside takes (an instrument's timeout, a file on a slow disk, a library call that never
//! returns), so the pool is never a fixed number: a job that finds no idle thread gets a new one, and a thread idle for
//! [`IDLE_LIFETIME`] ends. A thread kept idle saves the cost of starting one for each of a loop's many operations.

use std::collections::VecDeque;
use std::sync::{Condvar, LazyLock, Mutex, MutexGuard};
use std::time::Duration;

/// How long a thread with nothing to do waits for a job before it ends: long enough to serve a loop of operations
/// without starting threads, short enough that a burst leaves none behind for long (a choice, not LabVIEW's).
const IDLE_LIFETIME: Duration = Duration::from_secs(30);

type Job = Box<dyn FnOnce() + Send>;

#[derive(Default)]
struct Queue {
    jobs: VecDeque<Job>,
    /// The threads waiting for a job now: every queued job has one of them, or a thread started for it.
    idle: usize,
}

struct Pool {
    queue: Mutex<Queue>,
    job_queued: Condvar,
}

static POOL: LazyLock<Pool> = LazyLock::new(|| Pool { queue: Mutex::new(Queue::default()), job_queued: Condvar::new() });

fn queue() -> MutexGuard<'static, Queue> {
    // A job runs outside the lock, so a panic never leaves the queue half changed.
    POOL.queue.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// Runs `job` on a thread of the pool, at once: on an idle thread, or on one started for it.
pub fn run(job: impl FnOnce() + Send + 'static) {
    let mut queue = queue();
    queue.jobs.push_back(Box::new(job));
    if queue.idle >= queue.jobs.len() {
        POOL.job_queued.notify_one();
        return;
    }
    drop(queue);
    std::thread::Builder::new()
        .name("solder-io".into())
        .spawn(serve)
        .expect("the system starts a thread for an external operation");
}

/// A thread of the pool: it runs jobs while there are any and ends after [`IDLE_LIFETIME`] with none.
fn serve() {
    let mut queue = queue();
    loop {
        if let Some(job) = queue.jobs.pop_front() {
            drop(queue);
            job();
            queue = self::queue();
            continue;
        }
        queue.idle += 1;
        let (woken, wait) = POOL.job_queued.wait_timeout(queue, IDLE_LIFETIME).unwrap_or_else(|poisoned| poisoned.into_inner());
        queue = woken;
        queue.idle -= 1;
        if wait.timed_out() && queue.jobs.is_empty() {
            return;
        }
    }
}
