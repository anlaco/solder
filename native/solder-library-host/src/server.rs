//! The host's side: it loads the libraries and makes the calls. Each connection has a thread that makes its calls itself,
//! and the connection of the UI thread is served by the program's main thread, always the same, as LabVIEW's UI thread is.

use std::ffi::OsStr;
use std::io::{self, Read};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::mpsc::{Sender, channel};
use std::time::Duration;
use std::{process, thread};

use solder_io::{LibraryRequest, default_library_caller, install_memory_bridge};
use solder_link::Message;

use crate::protocol::{ANY_LENGTH, HELLO_LENGTH, Hello, PROTOCOL_VERSION, TOKEN_BYTES, Token, path_of, same_token, setup, to_host, to_run};
use crate::transport::{self, Listener, Stream};

/// How long the libraries may take to close what they hold when the program leaves.
const LEAVING_PATIENCE: Duration = Duration::from_millis(500);
/// How long it waits to accept again after the system refused a connection (too many open files, say).
const PAUSE_AFTER_REFUSAL: Duration = Duration::from_millis(10);

/// The calls being made, on every connection.
static CALLS: AtomicUsize = AtomicUsize::new(0);

/// Serves the process that started this one, until that process ends.
pub fn serve() -> Result<(), String> {
    let mut input = io::stdin();
    let (token, address) = read_setup(&mut input).map_err(|error| format!("it is started by Solder, which tells it how to work: {error}"))?;
    let listener = Listener::new(&address).map_err(|error| format!("it cannot listen: {error}"))?;
    // The end of the input is the end of the process that holds it, however it ended. A signal at the parent's death would
    // come at the end of the parent's thread that started this process (prctl(2)), which may end long before.
    thread::spawn(move || {
        let _ = io::copy(&mut input, &mut io::sink());
        leave(&address);
    });
    let (to_ui_thread, for_ui_thread) = channel();
    thread::spawn(move || accept(listener, token, to_ui_thread));
    for stream in for_ui_thread {
        serve_calls(stream);
    }
    Ok(())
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

fn accept(mut listener: Listener, token: Token, to_ui_thread: Sender<Stream>) {
    loop {
        match listener.accept() {
            Ok(connection) => {
                let to_ui_thread = to_ui_thread.clone();
                thread::spawn(move || greet(Stream::new(connection), &token, &to_ui_thread));
            }
            Err(error) => {
                eprintln!("The library host could not accept a connection: {error}");
                thread::sleep(PAUSE_AFTER_REFUSAL);
            }
        }
    }
}

/// Serves a connection whose greeting has the token; any other is closed without a word.
fn greet(mut stream: Stream, token: &Token, to_ui_thread: &Sender<Stream>) {
    let Ok(Some(message)) = transport::next_message(&mut stream, HELLO_LENGTH) else { return };
    let Some(hello) = Hello::read(&message).filter(|hello| same_token(&hello.token, token)) else { return };
    if Message::new(to_run::HELLO, [PROTOCOL_VERSION]).write_to(stream.get_mut()).is_err() {
        return;
    }
    if hello.ui_thread {
        // The main thread receives for as long as the process lives.
        let _ = to_ui_thread.send(stream);
    } else {
        serve_calls(stream);
    }
}

/// Makes the calls of a connection on this thread, one after another, until it is closed.
fn serve_calls(mut stream: Stream) {
    while let Ok(Some(Message { kind, body })) = transport::next_message(&mut stream, ANY_LENGTH) {
        if kind != to_host::CALL {
            return;
        }
        CALLS.fetch_add(1, Ordering::SeqCst);
        let answer = match LibraryRequest::decode(&body) {
            Ok(request) => Message::new(to_run::ANSWER, request.answer_here()),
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
        process::exit(0);
    }
    end_at_once()
}

/// Ends the process without a word to the libraries.
#[cfg(unix)]
fn end_at_once() -> ! {
    // SAFETY: it only ends the process.
    unsafe { libc::_exit(1) }
}

#[cfg(windows)]
fn end_at_once() -> ! {
    use windows_sys::Win32::System::Threading::{GetCurrentProcess, TerminateProcess};
    // SAFETY: it only ends this process.
    unsafe { TerminateProcess(GetCurrentProcess(), 1) };
    process::abort()
}
