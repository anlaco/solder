//! The connections between the Run's process and the library host: a Unix socket in a folder only its user can enter, or
//! on Windows a named pipe only its user can open (DT-134, amendment of 2026-12-21 §6). One end asks and the other
//! answers, never both at once.

use std::io::{self, BufReader};
use std::time::{Duration, Instant};

use solder_link::Message;

/// How long an end looks for the other's message before it sleeps, as the I/O threads do for their next job
/// (native/solder-engine/src/io_threads.rs): in a loop of quick calls it comes within it, and waking a thread that sleeps
/// costs more than the call, on Windows several times more (measured in DT-145, "The libraries' process" and "Windows").
const SPIN: Duration = Duration::from_micros(if cfg!(windows) { 200 } else { 50 });

/// A connection as each end reads it.
pub type Stream = BufReader<Connection>;

/// The next message of `stream`, or none when the other end closed it; one longer than `most_bytes` is an error.
pub fn next_message(stream: &mut Stream, most_bytes: usize) -> io::Result<Option<Message>> {
    let deadline = Instant::now() + SPIN;
    while stream.buffer().is_empty() && !system::has_arrived(stream.get_ref()) && Instant::now() < deadline {
        std::hint::spin_loop();
    }
    Message::read_from(stream, most_bytes)
}

#[cfg(unix)]
mod system {
    use std::ffi::{OsStr, OsString};
    use std::fs::{self, DirBuilder};
    use std::io;
    use std::os::fd::AsRawFd;
    use std::os::unix::fs::DirBuilderExt;
    use std::os::unix::net::{UnixListener, UnixStream};
    use std::path::{Path, PathBuf};

    pub type Connection = UnixStream;

    const ONLY_THE_USER: u32 = 0o700;
    const SOCKET_NAME: &str = "calls";

    /// A new address, `name` being one nobody else has: a socket's path in a folder made for it. The user's own runtime
    /// folder is preferred to the shared temporary one.
    pub fn new_address(name: &str) -> io::Result<OsString> {
        let base = std::env::var_os("XDG_RUNTIME_DIR").map(PathBuf::from).filter(|folder| folder.is_dir()).unwrap_or_else(std::env::temp_dir);
        let folder = base.join(name);
        // It fails if the folder exists, so nobody can have prepared it.
        DirBuilder::new().mode(ONLY_THE_USER).create(&folder)?;
        Ok(folder.join(SOCKET_NAME).into_os_string())
    }

    /// Removes what [`new_address`] made; either end may do it, whichever is left.
    pub fn forget_address(address: &OsStr) {
        let _ = fs::remove_file(address);
        if let Some(folder) = Path::new(address).parent() {
            let _ = fs::remove_dir(folder);
        }
    }

    pub fn connect(address: &OsStr) -> io::Result<Connection> {
        UnixStream::connect(address)
    }

    /// Whether a read would answer at once, with bytes, the end or an error.
    pub fn has_arrived(connection: &Connection) -> bool {
        let mut byte = 0u8;
        // SAFETY: the socket is open and there is room for the one byte, which is looked at and left where it is.
        let count = unsafe { libc::recv(connection.as_raw_fd(), (&raw mut byte).cast(), 1, libc::MSG_PEEK | libc::MSG_DONTWAIT) };
        count >= 0 || io::Error::last_os_error().kind() != io::ErrorKind::WouldBlock
    }

    pub struct Listener(UnixListener);

    impl Listener {
        pub fn new(address: &OsStr) -> io::Result<Listener> {
            UnixListener::bind(address).map(Listener)
        }

        pub fn accept(&mut self) -> io::Result<Connection> {
            self.0.accept().map(|(connection, _)| connection)
        }
    }
}

#[cfg(windows)]
#[path = "windows_pipe.rs"]
mod system;

pub use system::{Connection, Listener, connect, forget_address, new_address};
