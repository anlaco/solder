//! The host's side: it loads the libraries and makes the calls. Each connection has a thread that makes its calls itself,
//! but for those set to Run in UI thread, which go to the one thread that makes them (native/solder-io/src/library_ui_thread.rs).

use std::ffi::OsStr;
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;
use std::{process, thread};

use solder_io::{LibraryRequest, default_library_caller, install_memory_bridge};
use solder_link::Message;

use crate::protocol::{ANY_LENGTH, HELLO_LENGTH, PROTOCOL_VERSION, TOKEN_BYTES, Token, greets_with, path_of, setup, to_host, to_run};
use crate::transport::{self, Listener, Stream};

/// How long the libraries may take to close what they hold when the program leaves.
const LEAVING_PATIENCE: Duration = Duration::from_millis(500);
/// How long it waits to accept again after the system refused a connection (too many open files, say).
const PAUSE_AFTER_REFUSAL: Duration = Duration::from_millis(10);

/// The calls being made, on every connection.
static CALLS: AtomicUsize = AtomicUsize::new(0);

/// Serves the process that started this one, until that process ends.
pub fn serve() -> Result<(), String> {
    show_no_system_boxes();
    let mut input = io::stdin();
    let (token, address) = read_setup(&mut input).map_err(|error| format!("it is started by Solder, which tells it how to work: {error}"))?;
    let listener = Listener::new(&address).map_err(|error| format!("it cannot listen: {error}"))?;
    // The end of the input is the end of the process that holds it, however it ended. A signal at the parent's death would
    // come at the end of the parent's thread that started this process (prctl(2)), which may end long before.
    thread::spawn(move || {
        let _ = io::copy(&mut input, &mut io::sink());
        leave(&address);
    });
    accept(listener, token)
}

/// What the parent says on the standard input: the token and the address, once the libraries' settings are in place.
fn read_setup(input: &mut impl Read) -> io::Result<(Token, std::ffi::OsString)> {
    let mut folders: Vec<PathBuf> = Vec::new();
    loop {
        let Message { kind, mut body } = Message::read_from(input, ANY_LENGTH)?.ok_or(io::ErrorKind::UnexpectedEof)?;
        match kind {
            setup::LIBRARY_FOLDER => folders.push(path_of(body).into()),
            // Without the bridge the libraries that need it answer error 12, and the others still run.
            setup::MEMORY_BRIDGE => install_memory_bridge(Path::new(&path_of(body))).unwrap_or_else(|problem| eprintln!("LabVIEW's memory functions are not available to libraries: {problem}")),
            setup::LISTEN if body.len() > TOKEN_BYTES => {
                default_library_caller().set_folders(folders);
                let address = body.split_off(TOKEN_BYTES);
                return Ok((body.try_into().expect("as many bytes as were left"), path_of(address)));
            }
            _ => return Err(io::ErrorKind::InvalidData.into()),
        }
    }
}

fn accept(mut listener: Listener, token: Token) -> ! {
    loop {
        match listener.accept() {
            Ok(connection) => {
                thread::spawn(move || greet(Stream::new(connection), &token));
            }
            Err(error) => {
                eprintln!("The library host could not accept a connection: {error}");
                thread::sleep(PAUSE_AFTER_REFUSAL);
            }
        }
    }
}

/// Serves a connection whose greeting has the token; any other is closed without a word.
fn greet(mut stream: Stream, token: &Token) {
    let Ok(Some(message)) = transport::next_message(&mut stream, HELLO_LENGTH) else { return };
    if greets_with(&message, token) && Message::new(to_run::HELLO, [PROTOCOL_VERSION]).write_to(stream.get_mut()).is_ok() {
        serve_calls(stream);
    }
}

/// Makes the calls of a connection, one after another, until it is closed.
fn serve_calls(mut stream: Stream) {
    while let Ok(Some(Message { kind, body })) = transport::next_message(&mut stream, ANY_LENGTH) {
        if kind != to_host::CALL {
            return;
        }
        CALLS.fetch_add(1, Ordering::SeqCst);
        let answer = match LibraryRequest::decode(&body) {
            Ok(request) => Message::new(to_run::ANSWER, request.answer()),
            Err(problem) => Message::new(to_run::REFUSED, problem),
        };
        CALLS.fetch_sub(1, Ordering::SeqCst);
        if answer.write_to(stream.get_mut()).is_err() {
            return;
        }
    }
}

/// Leaves with whoever started it: the libraries close what they hold, unless one is in a call, which might never end.
fn leave(address: &OsStr) -> ! {
    transport::forget_address(address);
    if CALLS.load(Ordering::SeqCst) == 0 {
        thread::spawn(|| {
            thread::sleep(LEAVING_PATIENCE);
            end_at_once();
        });
        close_libraries();
    }
    end_at_once()
}

/// The libraries' own endings run as the process exits.
#[cfg(unix)]
fn close_libraries() {
    process::exit(0)
}

/// They are unloaded by hand: as a process exits, Windows ends its other threads first, and nobody would be left to end one
/// whose library does not let it go.
#[cfg(windows)]
fn close_libraries() {
    default_library_caller().unload();
}

/// Ends the process without a word to the libraries.
#[cfg(unix)]
fn end_at_once() -> ! {
    // SAFETY: it only ends the process.
    unsafe { libc::_exit(0) }
}

#[cfg(windows)]
fn end_at_once() -> ! {
    use windows_sys::Win32::System::Threading::{GetCurrentProcess, TerminateProcess};
    // SAFETY: it only ends this process.
    unsafe { TerminateProcess(GetCurrentProcess(), 0) };
    process::abort()
}

/// Windows shows a box, and waits for someone to close it, when a library needs another that is not there or faults: the
/// call has to fail at once instead, with nobody at the computer.
fn show_no_system_boxes() {
    #[cfg(windows)]
    {
        use windows_sys::Win32::System::Diagnostics::Debug::{SEM_FAILCRITICALERRORS, SEM_NOGPFAULTERRORBOX, SEM_NOOPENFILEERRORBOX, SetErrorMode};
        // SAFETY: it only sets a mode of this process.
        unsafe { SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOGPFAULTERRORBOX | SEM_NOOPENFILEERRORBOX) };
    }
}
