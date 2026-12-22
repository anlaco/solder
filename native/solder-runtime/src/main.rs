//! The program a built application starts (DT-145): it runs the OVI of its folder on wasmtime and keeps its screen open,
//! another process, until the user closes it. A screen that dies is opened again and the Run does not notice; if this
//! program dies, the application does, as a LabVIEW application would.

// Started from the desktop, a console would open beside the application's window.
#![cfg_attr(windows, windows_subsystem = "windows")]

mod application;
mod screen;

use std::env;
use std::io::BufReader;
use std::path::{Path, PathBuf};
use std::process::{Child, Command, ExitCode, Stdio};
use std::sync::mpsc::{Receiver, channel};
use std::thread;
use std::time::{Duration, Instant};

use application::Application;
use screen::Screen;
use serde::Deserialize;
use solder_engine::run_host::{RunControl, start_run};
use solder_library_host::{HostSettings, use_host};
use solder_link::{Message, PROTOCOL_VERSION, to_run};

const SCREEN_PROGRAM: &str = if cfg!(windows) { "solder-screen.exe" } else { "solder-screen" };
const LIBRARY_HOST_PROGRAM: &str = if cfg!(windows) { "solder-library-host.exe" } else { "solder-library-host" };
/// Where the application brings the libraries its OVIs name with no folder.
const LIBRARIES_FOLDER: &str = "libraries";
/// The library that offers LabVIEW's memory functions to those (DT-088 §4), apart from them since its name is fixed on
/// Windows: `memoryBridgeRelativePath` (native/solder-io-node/solder-io.mjs) gives the same names.
const MEMORY_BRIDGE: &str = if cfg!(windows) { "memory-bridge/lvrt.dll" } else { "memory-bridge/libsolder_memory_bridge.so" };
/// The longest message the screen may send: an array typed into a control is the largest thing in one.
const MOST_SCREEN_BYTES: usize = 64 * 1024 * 1024;

/// A screen that dies this soon after it opened is not opened again at once.
const SHORT_LIFE: Duration = Duration::from_secs(5);
const PAUSE_AFTER_SHORT_LIFE: Duration = Duration::from_secs(1);
/// How many screens may die without one word before the application gives up starting.
const MOST_SILENT_SCREENS: u32 = 3;
/// How long a Run may take to stop when the window is closed before it is ended by force (DT-114 §5).
const ABORT_PATIENCE: Duration = Duration::from_millis(500);

/// What the screen says of itself when its page has loaded.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct Hello {
    protocol: u32,
    /// The system's, which the web engine knows by its language.
    decimal_separator: char,
}

fn main() -> ExitCode {
    match run_application() {
        Ok(()) => ExitCode::SUCCESS,
        Err(problem) => {
            say(&format!("The application cannot start: {problem}."));
            ExitCode::FAILURE
        }
    }
}

/// Tells whoever started the application what went wrong.
fn say(problem: &str) {
    eprintln!("{problem}");
    #[cfg(windows)]
    show_box_without_console(problem);
}

/// Started from the desktop, the program has nowhere to write: a box says it. Started by another program that listens,
/// a box would wait for someone who may not be there.
#[cfg(windows)]
fn show_box_without_console(problem: &str) {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::UI::WindowsAndMessaging::{MB_ICONERROR, MB_OK, MessageBoxW};
    if !std::io::stderr().as_raw_handle().is_null() {
        return;
    }
    let text: Vec<u16> = problem.encode_utf16().chain([0]).collect();
    // SAFETY: the text ends in zero and outlives the call; with no title, Windows writes its own word for an error.
    unsafe { MessageBoxW(std::ptr::null_mut(), text.as_ptr(), std::ptr::null(), MB_OK | MB_ICONERROR) };
}

/// The folder this program is in, or the one its argument names.
fn application_folder() -> Result<PathBuf, String> {
    if let Some(folder) = env::args_os().nth(1) {
        return Ok(folder.into());
    }
    let program = env::current_exe().map_err(|error| error.to_string())?;
    program.parent().map(Path::to_path_buf).ok_or_else(|| "its folder is not known".into())
}

/// Paths from the root of the disk: the system looks for a library by a relative one in other folders.
fn library_host_settings(folder: &Path) -> Result<HostSettings, String> {
    let folder = std::path::absolute(folder).map_err(|error| format!("its folder is not known: {error}"))?;
    let bridge = folder.join(MEMORY_BRIDGE);
    Ok(HostSettings { program: folder.join(LIBRARY_HOST_PROGRAM), library_folders: vec![folder.join(LIBRARIES_FOLDER)], memory_bridge: bridge.is_file().then_some(bridge) })
}

fn run_application() -> Result<(), String> {
    let folder = application_folder()?;
    // Its process is started by the first call to a library, if there is one.
    use_host(library_host_settings(&folder)?);
    let mut session = Session { application: Some(Application::read(&folder)?), screen: Screen::default(), run: None };
    let mut silent_screens = 0;
    loop {
        let opened = Instant::now();
        match session.show(&folder)? {
            ScreenEnd::Closed => return Ok(()),
            // With the Run over there is nothing left to show again.
            ScreenEnd::Died if session.run_is_over() => return Ok(()),
            ScreenEnd::Died => {}
        }
        silent_screens = if session.run.is_some() { 0 } else { silent_screens + 1 };
        if silent_screens == MOST_SILENT_SCREENS {
            return Err(format!("{SCREEN_PROGRAM} ended {MOST_SILENT_SCREENS} times without opening its window"));
        }
        if opened.elapsed() < SHORT_LIFE {
            thread::sleep(PAUSE_AFTER_SHORT_LIFE);
        }
    }
}

enum ScreenEnd {
    Closed,
    Died,
}

/// The application while it is open.
struct Session {
    /// Until the first screen opens, which starts the Run.
    application: Option<Application>,
    screen: Screen,
    run: Option<GoingRun>,
}

/// A Run started, and what hears its end.
struct GoingRun {
    control: RunControl,
    ended: Receiver<()>,
    over: bool,
}

impl Session {
    /// Opens a screen and attends to it until it is closed or dies.
    fn show(&mut self, folder: &Path) -> Result<ScreenEnd, String> {
        let mut process = Command::new(folder.join(SCREEN_PROGRAM))
            .arg(folder)
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .spawn()
            .map_err(|error| format!("{SCREEN_PROGRAM} does not start: {error}"))?;
        let (input, output) = (process.stdin.take().expect("piped"), process.stdout.take().expect("piped"));
        self.screen.open(input);
        let end = self.attend(&mut BufReader::new(output));
        self.screen.close();
        end_process(&mut process);
        if matches!(end, Ok(ScreenEnd::Closed)) {
            self.stop_run();
        }
        end
    }

    /// What the screen says, until it says no more.
    fn attend(&mut self, output: &mut BufReader<std::process::ChildStdout>) -> Result<ScreenEnd, String> {
        // A message cut or malformed is a screen that no longer works, as one that died.
        while let Ok(Some(Message { kind, body })) = Message::read_from(output, MOST_SCREEN_BYTES) {
            match kind {
                to_run::HELLO => self.greeted(&body)?,
                to_run::WANT => self.screen.wants(body.first() == Some(&1)),
                to_run::WRITE => self.with_run(|run| run.write_controls(body)),
                to_run::ANSWER => self.screen.answered(&body),
                to_run::ABORT => self.with_run(|run| run.abort()),
                to_run::CLOSED => return Ok(ScreenEnd::Closed),
                // One opened while the Run goes on is tried again: the web engine may be being updated.
                to_run::CANNOT_OPEN if self.run.is_none() => return Err(format!("its window cannot open: {}", String::from_utf8_lossy(&body))),
                // Something a newer screen says.
                _ => {}
            }
        }
        Ok(ScreenEnd::Died)
    }

    /// The first screen that opens starts the Run, so that the user sees it from the beginning.
    fn greeted(&mut self, body: &[u8]) -> Result<(), String> {
        let hello: Hello = serde_json::from_slice(body).map_err(|error| format!("{SCREEN_PROGRAM} said something else than who it is: {error}"))?;
        if hello.protocol != PROTOCOL_VERSION {
            return Err(format!("{SCREEN_PROGRAM} speaks version {} of the protocol, and this program version {PROTOCOL_VERSION}", hello.protocol));
        }
        let Some(mut application) = self.application.take() else { return Ok(()) };
        application.start.decimal_separator = hello.decimal_separator.into();
        let (tell_end, ended) = channel();
        let screen = self.screen.clone();
        let control = start_run(&application.module, application.start, self.screen.clone(), move |how| {
            screen.ended(&how);
            let _ = tell_end.send(());
        })
        .map_err(|error| format!("its OVI does not load: {error:?}"))?;
        self.run = Some(GoingRun { control, ended, over: false });
        Ok(())
    }

    fn with_run(&self, act: impl FnOnce(&RunControl)) {
        if let Some(run) = &self.run {
            act(&run.control);
        }
    }

    fn run_is_over(&mut self) -> bool {
        self.run.as_mut().is_some_and(|run| {
            run.over |= run.ended.try_recv().is_ok();
            run.over
        })
    }

    /// The window was closed: the Run is aborted, as closing the front panel of a running top-level VI does (DT-134), by
    /// force if a clump does not give way.
    fn stop_run(&mut self) {
        if self.run_is_over() {
            return;
        }
        let Some(run) = &self.run else { return };
        run.control.abort();
        if run.ended.recv_timeout(ABORT_PATIENCE).is_err() {
            run.control.kill();
            let _ = run.ended.recv_timeout(ABORT_PATIENCE);
        }
    }
}

/// The screen has nothing more to say; one that hangs with its pipe closed is ended.
fn end_process(process: &mut Child) {
    const PATIENCE: Duration = Duration::from_secs(2);
    const LOOK_EVERY: Duration = Duration::from_millis(20);
    let since = Instant::now();
    while since.elapsed() < PATIENCE {
        if !matches!(process.try_wait(), Ok(None)) {
            return;
        }
        thread::sleep(LOOK_EVERY);
    }
    let _ = process.kill();
    let _ = process.wait();
}
