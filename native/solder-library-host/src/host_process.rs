//! One library host as the Run's process holds it: the program started, the way to it, and the calls each Run has out.

use std::cell::RefCell;
use std::collections::HashMap;
use std::ffi::OsString;
use std::io::{self, Write};
use std::process::{Child, Command, Stdio};
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, Instant};

use solder_link::Message;

use crate::client::HostSettings;
use crate::protocol::{ANY_LENGTH, Hello, PROTOCOL_VERSION, TOKEN_BYTES, Token, path_bytes, setup, to_host, to_run};
use crate::transport::{self, Stream};

/// How long a host may take to listen: it is a small program, but the first one is read from the disk.
const START_PATIENCE: Duration = Duration::from_secs(10);
/// How often a host just started is tried until it listens.
const TRY_EVERY: Duration = Duration::from_millis(1);
/// Enough of a random name that no two hosts share one.
const NAME_BYTES: usize = 16;

pub struct HostProcess {
    /// Tells it from every other host of this process, for the connections a thread keeps.
    number: u64,
    address: OsString,
    token: Token,
    /// The program, whose standard input stays open while this process lives; none once it was ended.
    child: Mutex<Option<Child>>,
    /// Whether it ever served a connection: one that did not is a host that cannot start, not one that failed.
    served: AtomicBool,
    /// How many calls each Run has out.
    calls: Mutex<HashMap<u32, usize>>,
}

/// A connection of this thread, to the host `host`.
struct ThreadConnection {
    host: u64,
    stream: Stream,
}

thread_local! {
    /// Each thread that calls keeps its connection, which the host serves on a thread of its own (DT-134, 2026-12-21 §4).
    /// A thread always asks for the same kind, the UI thread's or any other's.
    static CONNECTION: RefCell<Option<ThreadConnection>> = const { RefCell::new(None) };
}

fn random_bytes<const N: usize>() -> io::Result<[u8; N]> {
    let mut bytes = [0; N];
    getrandom::fill(&mut bytes).map_err(io::Error::other)?;
    Ok(bytes)
}

fn locked<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    // Every change under these locks is a single assignment or one operation of the map.
    mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

impl HostProcess {
    /// Starts the host and tells it how to work, without waiting for it to listen.
    pub fn start(settings: &HostSettings) -> Result<HostProcess, String> {
        static LAST_NUMBER: AtomicU64 = AtomicU64::new(0);
        let cannot_start = |error: io::Error| format!("the library host {} does not start: {error}", settings.program.display());
        let name: String = random_bytes::<NAME_BYTES>().map_err(cannot_start)?.iter().map(|byte| format!("{byte:02x}")).collect();
        let token = random_bytes::<TOKEN_BYTES>().map_err(cannot_start)?;
        let address = transport::new_address(&format!("solder-{name}")).map_err(cannot_start)?;
        let started = Command::new(&settings.program).stdin(Stdio::piped()).spawn();
        let mut child = started.map_err(|error| {
            transport::forget_address(&address);
            cannot_start(error)
        })?;
        // A host that ends before it has read all is found out by the first connection.
        let _ = tell_setup(child.stdin.as_mut().expect("piped"), settings, &token, &address);
        let number = LAST_NUMBER.fetch_add(1, Ordering::Relaxed);
        Ok(HostProcess { number, address, token, child: Mutex::new(Some(child)), served: AtomicBool::new(false), calls: Mutex::default() })
    }

    pub fn is_alive(&self) -> bool {
        locked(&self.child).as_mut().is_some_and(|child| matches!(child.try_wait(), Ok(None)))
    }

    pub fn has_served(&self) -> bool {
        self.served.load(Ordering::SeqCst)
    }

    /// Whether the Run `run` has a call out.
    pub fn is_calling(&self, run: u32) -> bool {
        locked(&self.calls).contains_key(&run)
    }

    /// Makes the call of `message` for `run` over this thread's connection. An error is the end of the host: a connection
    /// breaks when the host dies, and one that broke for any other reason leaves nothing to trust.
    pub fn call(&self, run: u32, ui_thread: bool, message: Vec<u8>) -> io::Result<Message> {
        *locked(&self.calls).entry(run).or_default() += 1;
        let answer = CONNECTION.with_borrow_mut(|connection| {
            let answer = self.ask(connection, ui_thread, &Message::new(to_host::CALL, message));
            if answer.is_err() {
                *connection = None;
            }
            answer
        });
        let mut calls = locked(&self.calls);
        if let Some(out) = calls.get_mut(&run) {
            *out -= 1;
            if *out == 0 {
                calls.remove(&run);
            }
        }
        answer
    }

    fn ask(&self, connection: &mut Option<ThreadConnection>, ui_thread: bool, question: &Message) -> io::Result<Message> {
        if connection.as_ref().is_none_or(|connection| connection.host != self.number) {
            *connection = Some(ThreadConnection { host: self.number, stream: self.connect(ui_thread)? });
        }
        exchange(&mut connection.as_mut().expect("just made").stream, question)
    }

    /// A new connection, served by the host once it knows who asks.
    fn connect(&self, ui_thread: bool) -> io::Result<Stream> {
        let mut stream = Stream::new(self.reach()?);
        let greeting = exchange(&mut stream, &Hello { ui_thread, token: self.token }.message())?;
        if greeting != Message::new(to_run::HELLO, [PROTOCOL_VERSION]) {
            return Err(io::Error::other("it speaks another version of the protocol"));
        }
        self.served.store(true, Ordering::SeqCst);
        Ok(stream)
    }

    /// Reaches the host, waiting for one just started to listen.
    fn reach(&self) -> io::Result<transport::Connection> {
        let deadline = Instant::now() + START_PATIENCE;
        loop {
            match transport::connect(&self.address) {
                Ok(connection) => return Ok(connection),
                Err(error) if !self.is_alive() || Instant::now() > deadline => return Err(error),
                Err(_) => thread::sleep(TRY_EVERY),
            }
        }
    }

    /// Ends the host by force: every call out answers that it broke.
    pub fn end(&self) {
        let Some(mut child) = locked(&self.child).take() else { return };
        let _ = child.kill();
        let _ = child.wait();
        transport::forget_address(&self.address);
    }
}

impl Drop for HostProcess {
    /// Nobody will call it again: it is told to leave by the end of its input, which `wait` closes, and leaves by itself.
    fn drop(&mut self) {
        if let Some(mut child) = locked(&self.child).take() {
            thread::spawn(move || child.wait());
        }
    }
}

fn tell_setup(input: &mut impl Write, settings: &HostSettings, token: &Token, address: &OsString) -> io::Result<()> {
    for folder in &settings.library_folders {
        Message::new(setup::LIBRARY_FOLDER, path_bytes(folder.as_os_str())).write_to(input)?;
    }
    if let Some(bridge) = &settings.memory_bridge {
        Message::new(setup::MEMORY_BRIDGE, path_bytes(bridge.as_os_str())).write_to(input)?;
    }
    Message::new(setup::LISTEN, [&token[..], &path_bytes(address)].concat()).write_to(input)
}

/// Says `question` and waits for what answers it.
fn exchange(stream: &mut Stream, question: &Message) -> io::Result<Message> {
    question.write_to(stream.get_mut())?;
    transport::next_message(stream, ANY_LENGTH)?.ok_or_else(|| io::ErrorKind::UnexpectedEof.into())
}
