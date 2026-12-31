//! The one thread that makes the calls set to Run in UI thread, started by the first of them: always the same, as
//! LabVIEW's UI thread is, for the libraries that must be called from one thread. On Windows it also attends to the windows
//! and timers those libraries make, between one call and the next, as any thread that has a window must.

use std::sync::mpsc::{Receiver, RecvError, Sender, TryRecvError, channel};
use std::sync::{LazyLock, Mutex};
use std::thread;
use std::time::{Duration, Instant};

type Job = Box<dyn FnOnce() + Send>;

/// How long a thread looks for what another is about to give it before it sleeps, as an I/O thread does
/// (native/solder-engine/src/io_threads.rs). Longer on Windows, where waking a thread takes several times as long (DT-145,
/// "Windows").
const SPIN: Duration = Duration::from_micros(if cfg!(windows) { 200 } else { 50 });

struct UiThread {
    jobs: Sender<Job>,
    waker: waiting::Waker,
}

static UI_THREAD: LazyLock<Mutex<UiThread>> = LazyLock::new(|| {
    let (jobs, incoming) = channel::<Job>();
    let (say_ready, ready) = channel();
    thread::Builder::new()
        .name("solder-library-ui-thread".into())
        .spawn(move || {
            let _ = say_ready.send(waiting::Waker::of_this_thread());
            while let Ok(job) = look_for(&incoming).unwrap_or_else(|| waiting::wait_for(&incoming)) {
                job();
            }
        })
        .expect("the library UI thread starts");
    Mutex::new(UiThread { jobs, waker: ready.recv().expect("the library UI thread says how to wake it") })
});

/// Runs `job`, which must not panic, on the library UI thread, after the ones asked before it.
pub fn run_on_library_ui_thread(job: Job) {
    let ui_thread = UI_THREAD.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    ui_thread.jobs.send(job).expect("the library UI thread runs as long as the process");
    ui_thread.waker.wake();
}

/// What `incoming` gives, looked for awake for [`SPIN`]; none if nothing came.
fn look_for<T>(incoming: &Receiver<T>) -> Option<Result<T, RecvError>> {
    let deadline = Instant::now() + SPIN;
    while Instant::now() < deadline {
        match incoming.try_recv() {
            Ok(received) => return Some(Ok(received)),
            Err(TryRecvError::Disconnected) => return Some(Err(RecvError)),
            Err(TryRecvError::Empty) => std::hint::spin_loop(),
        }
    }
    None
}

/// What `incoming` gives, looked for awake at first and then asleep.
pub(crate) fn receive_soon<T>(incoming: &Receiver<T>) -> Result<T, RecvError> {
    look_for(incoming).unwrap_or_else(|| incoming.recv())
}

/// How the thread sleeps until its next job.
#[cfg(not(windows))]
mod waiting {
    use super::{Job, Receiver, RecvError};

    /// Sending the job wakes the thread already.
    pub struct Waker;

    impl Waker {
        pub fn of_this_thread() -> Waker {
            Waker
        }
        pub fn wake(&self) {}
    }

    pub fn wait_for(jobs: &Receiver<Job>) -> Result<Job, RecvError> {
        jobs.recv()
    }
}

#[cfg(windows)]
mod waiting {
    use std::ptr::{null, null_mut};
    use std::sync::atomic::{AtomicBool, Ordering, fence};

    use windows_sys::Win32::System::Threading::{GetCurrentThreadId, INFINITE};
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        DispatchMessageW, MSG, MWMO_INPUTAVAILABLE, MsgWaitForMultipleObjectsEx, PM_NOREMOVE, PM_REMOVE, PeekMessageW, PostThreadMessageW, QS_ALLINPUT, TranslateMessage, WM_NULL,
    };

    use super::{Job, Receiver, RecvError, TryRecvError};

    /// Whether the thread is asleep, or about to be: only then is it posted a message, which costs more than a call.
    static ASLEEP: AtomicBool = AtomicBool::new(false);

    /// The thread's number, to post it a message.
    pub struct Waker(u32);

    impl Waker {
        pub fn of_this_thread() -> Waker {
            let mut message = MSG::default();
            // SAFETY: looking for a message has the thread's queue made, without which none can be posted to it.
            unsafe {
                PeekMessageW(&mut message, null_mut(), 0, 0, PM_NOREMOVE);
                Waker(GetCurrentThreadId())
            }
        }

        /// Called once the job is sent: either this sees the thread asleep, or the thread sees the job as it goes to sleep.
        pub fn wake(&self) {
            fence(Ordering::SeqCst);
            if !ASLEEP.load(Ordering::SeqCst) {
                return;
            }
            // SAFETY: it posts a message that says nothing. If a library's own loop takes it, the job is found when the call
            // of that library returns.
            unsafe { PostThreadMessageW(self.0, WM_NULL, 0, 0) };
        }
    }

    /// Attends to the thread's messages until there is a job.
    pub fn wait_for(jobs: &Receiver<Job>) -> Result<Job, RecvError> {
        ASLEEP.store(true, Ordering::SeqCst);
        let job = attend_until_a_job(jobs);
        ASLEEP.store(false, Ordering::SeqCst);
        job
    }

    fn attend_until_a_job(jobs: &Receiver<Job>) -> Result<Job, RecvError> {
        loop {
            // Neither the channel nor this thread may put the look at the jobs before the word that it sleeps.
            fence(Ordering::SeqCst);
            match jobs.try_recv() {
                Ok(job) => return Ok(job),
                Err(TryRecvError::Disconnected) => return Err(RecvError),
                Err(TryRecvError::Empty) => {}
            }
            // SAFETY: it waits for no handle, only for messages, those already in the queue included.
            unsafe { MsgWaitForMultipleObjectsEx(0, null(), INFINITE, QS_ALLINPUT, MWMO_INPUTAVAILABLE) };
            dispatch_messages();
        }
    }

    fn dispatch_messages() {
        let mut message = MSG::default();
        // SAFETY: each message taken is given to the window or the timer it is for, on the thread that made them.
        unsafe {
            while PeekMessageW(&mut message, null_mut(), 0, 0, PM_REMOVE) != 0 {
                TranslateMessage(&message);
                DispatchMessageW(&message);
            }
        }
    }
}
