//! The threads on which external operations wait (DT-128 §2), so that no thread of a Run ever does. An operation may
//! block for as long as the outside takes (an instrument's timeout, a file on a slow disk, a library call that never
//! returns), so the pool is never a fixed number: a job that finds no idle thread gets a new one, and a thread idle for
//! [`IDLE_LIFETIME`] ends. A thread kept idle saves the cost of starting one for each of a loop's many operations.

use std::collections::VecDeque;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Condvar, LazyLock, Mutex, MutexGuard};
use std::time::{Duration, Instant};

/// How long a thread with nothing to do waits for a job before it ends: long enough to serve a loop of operations
/// without starting threads, short enough that a burst leaves none behind for long (a choice, not LabVIEW's).
const IDLE_LIFETIME: Duration = Duration::from_secs(30);

/// How long a thread that has just finished a job looks for the next one before it sleeps: in a loop of short operations
/// (a library call, an instrument on this computer) the next comes within it, and waking a thread that sleeps costs more
/// than the operation (DT-134, "Targets for removing the bridges"; measured in DT-144), on Windows several times more
/// (DT-145, "Windows").
const SPIN: Duration = Duration::from_micros(if cfg!(windows) { 200 } else { 50 });

pub type Job = Box<dyn FnOnce() + Send>;

#[derive(Default)]
struct Queue {
    jobs: VecDeque<Job>,
    /// The threads asleep until a job comes.
    asleep: usize,
    /// The threads looking for a job awake ([`SPIN`]), which take one without being woken. Every queued job has a thread
    /// that looks, one woken for it or one started for it.
    looking: usize,
}

struct Pool {
    queue: Mutex<Queue>,
    job_queued: Condvar,
    /// How many jobs are queued, for a thread that looks for one without the lock.
    queued: AtomicUsize,
}

static POOL: LazyLock<Pool> = LazyLock::new(|| Pool { queue: Mutex::new(Queue::default()), job_queued: Condvar::new(), queued: AtomicUsize::new(0) });

fn queue() -> MutexGuard<'static, Queue> {
    // A job runs outside the lock, so a panic never leaves the queue half changed.
    POOL.queue.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// Runs `job` on a thread of the pool, at once: on one that is awake looking for it, on one that sleeps or on one started
/// for it. The first is preferred, and nobody else is woken: a sleeping thread that took the job of a loop's next library
/// call would call through another connection, whose end in the library host sleeps too (DT-145, "The libraries' process").
pub fn run(job: Job) {
    let mut queue = queue();
    queue.jobs.push_back(job);
    POOL.queued.store(queue.jobs.len(), Ordering::Release);
    if queue.looking >= queue.jobs.len() {
        return;
    }
    if queue.looking + queue.asleep >= queue.jobs.len() {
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
            POOL.queued.store(queue.jobs.len(), Ordering::Release);
            drop(queue);
            job();
            queue = look_for_a_job();
            continue;
        }
        queue.asleep += 1;
        let (woken, wait) = POOL.job_queued.wait_timeout(queue, IDLE_LIFETIME).unwrap_or_else(|poisoned| poisoned.into_inner());
        queue = woken;
        queue.asleep -= 1;
        if wait.timed_out() && queue.jobs.is_empty() {
            return;
        }
    }
}

/// The queue once it has a job, or after [`SPIN`] without one. A job queued as the thread stops looking is in the queue it
/// gives, whose lock it took to stop.
fn look_for_a_job() -> MutexGuard<'static, Queue> {
    queue().looking += 1;
    let deadline = Instant::now() + SPIN;
    while POOL.queued.load(Ordering::Acquire) == 0 && Instant::now() < deadline {
        std::hint::spin_loop();
    }
    let mut queue = queue();
    queue.looking -= 1;
    queue
}

#[cfg(test)]
mod tests {
    use std::sync::mpsc::channel;

    use super::*;

    #[test]
    fn every_job_runs_whether_its_thread_looks_sleeps_or_is_new() {
        let (done, finished) = channel();
        for job in 0..2_000u64 {
            let done = done.clone();
            run(Box::new(move || done.send(job).unwrap()));
            // Some jobs find a thread looking, some one about to sleep and some one asleep.
            std::thread::sleep(Duration::from_micros(job % 80));
        }
        let mut jobs: Vec<u64> = (0..2_000).map(|_| finished.recv_timeout(Duration::from_secs(10)).expect("no job is left waiting")).collect();
        jobs.sort_unstable();
        assert_eq!(jobs, (0..2_000).collect::<Vec<_>>());
    }

    #[test]
    fn jobs_that_wait_for_each_other_each_get_a_thread() {
        const JOBS: usize = 16;
        let all_there = std::sync::Arc::new(std::sync::Barrier::new(JOBS));
        let (done, finished) = channel();
        for _ in 0..JOBS {
            let (all_there, done) = (all_there.clone(), done.clone());
            run(Box::new(move || {
                all_there.wait();
                done.send(()).unwrap();
            }));
        }
        (0..JOBS).for_each(|_| finished.recv_timeout(Duration::from_secs(10)).expect("no job waits for another's thread"));
    }
}
