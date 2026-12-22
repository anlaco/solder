//! The Run's side: which host a Run calls, and what its calls answer when the host fails (DT-134, amendment of
//! 2026-12-21 §7). One host serves every library and every Run of this process. When it ends, a Run that had called it
//! gets error 1097 from then on, since what its libraries kept is gone; the next Run starts another.

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::{Arc, LazyLock, Mutex, MutexGuard};
use std::thread;
use std::time::Duration;

use crate::host_process::HostProcess;
use crate::protocol::to_run;

/// LabVIEW's code for an exception inside a library's code (DT-080 §2), alone in the answer, as every error is.
const EXTERNAL_CODE_EXCEPTION: i32 = 1097;

/// How long a call of a Run that was aborted may still take before its host is ended: the patience of the Run's own abort
/// of last resort (native/solder-runtime/src/main.rs).
const ABORT_PATIENCE: Duration = Duration::from_millis(500);

/// How the host is started and what it is told.
#[derive(Clone, Debug, Default, PartialEq)]
pub struct HostSettings {
    /// The host's program.
    pub program: PathBuf,
    /// Where a library named with no folder is looked for first.
    pub library_folders: Vec<PathBuf>,
    /// The library that offers LabVIEW's memory functions (DT-088 §4); without it a library that needs them does not load.
    pub memory_bridge: Option<PathBuf>,
}

#[derive(Default)]
struct Hosts {
    settings: Option<HostSettings>,
    /// The host the next Run will call.
    current: Option<Arc<HostProcess>>,
    /// The host each Run called first, alive or not.
    of_run: HashMap<u32, Arc<HostProcess>>,
}

static HOSTS: LazyLock<Mutex<Hosts>> = LazyLock::new(Mutex::default);

fn hosts() -> MutexGuard<'static, Hosts> {
    // Each change under the lock is one assignment or one operation of the map.
    HOSTS.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// Library calls go to a host started as `settings` say, from the next Run that calls one; until then this process has
/// none, and whoever makes a call makes it here.
pub fn use_host(settings: HostSettings) {
    let mut hosts = hosts();
    hosts.settings = Some(settings);
    hosts.current = None;
}

/// Changes where libraries are looked for, if a host is used, for the Runs that have not called one yet.
pub fn set_library_folders(folders: Vec<PathBuf>) {
    let mut hosts = hosts();
    if let Some(settings) = &mut hosts.settings {
        settings.library_folders = folders;
        hosts.current = None;
    }
}

/// Whether library calls go to a host.
pub fn is_used() -> bool {
    hosts().settings.is_some()
}

impl Hosts {
    /// The host of `run`: the one it called before, or the current one, started now if there is none alive.
    fn host_of(&mut self, run: u32) -> Result<Arc<HostProcess>, String> {
        if let Some(host) = self.of_run.get(&run) {
            return Ok(host.clone());
        }
        let host = match self.current.take().filter(|host| host.is_alive()) {
            Some(host) => host,
            None => Arc::new(HostProcess::start(self.settings.as_ref().ok_or("no library host was set up")?)?),
        };
        self.current = Some(host.clone());
        self.of_run.insert(run, host.clone());
        Ok(host)
    }
}

/// Makes the library call of `message` for `run` and gives its answer's message, waiting on this thread, which must be
/// always the same one for the calls of the UI thread. An error is a fault of Solder's own, never of the library.
pub fn call(run: u32, ui_thread: bool, message: Vec<u8>) -> Result<Vec<u8>, String> {
    let host = hosts().host_of(run)?;
    match host.call(run, ui_thread, message) {
        Ok(answer) if answer.kind == to_run::ANSWER => Ok(answer.body),
        Ok(refusal) => Err(String::from_utf8_lossy(&refusal.body).into_owned()),
        Err(error) => {
            host.end();
            if host.has_served() { Ok(EXTERNAL_CODE_EXCEPTION.to_le_bytes().to_vec()) } else { Err(format!("the library host ended before it served a call: {error}")) }
        }
    }
}

/// The Run `run` is over. One that leaves a call out was aborted: if the call does not return soon, its host is ended,
/// the only way to stop it.
pub fn end_run(run: u32) {
    let Some(host) = hosts().of_run.remove(&run) else { return };
    if !host.is_calling(run) {
        return;
    }
    thread::spawn(move || {
        thread::sleep(ABORT_PATIENCE);
        if host.is_calling(run) {
            host.end();
        }
    });
}
