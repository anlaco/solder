//! The library host with libraries that behave badly (DT-134, amendments of 2026-12-18 and 2026-12-21): what faults or
//! hangs there costs its call, never this process.

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::atomic::{AtomicU32, Ordering};
use std::sync::{Mutex, MutexGuard, OnceLock};
use std::thread;
use std::time::{Duration, Instant};

use solder_library_host::{HostSettings, call, end_run, use_host};

const I32: u8 = 2;
const U32: u8 = 6;
const U64: u8 = 7;
const BUFFER: u8 = 10;
const NOTHING: u8 = 20;
const ANY_THREAD: bool = false;
const UI_THREAD: bool = true;
const EXTERNAL_CODE_EXCEPTION: [u8; 4] = 1097i32.to_le_bytes();
/// Far more than anything here takes, so that a test fails instead of hanging.
const LONG: Duration = Duration::from_secs(20);

/// The host is one for the whole process, so the tests take turns.
fn turn() -> MutexGuard<'static, ()> {
    static TURN: Mutex<()> = Mutex::new(());
    let turn = TURN.lock().unwrap_or_else(|poisoned| poisoned.into_inner());
    use_host(settings());
    turn
}

fn settings() -> HostSettings {
    let fixture = fixture_library();
    HostSettings { program: env!("CARGO_BIN_EXE_solder-library-host").into(), library_folders: vec![fixture.parent().unwrap().into()], memory_bridge: None }
}

/// The badly behaved library, compiled once.
fn fixture_library() -> &'static Path {
    static LIBRARY: OnceLock<PathBuf> = OnceLock::new();
    LIBRARY.get_or_init(|| {
        let source = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("tests/fixtures/bad_manners.rs");
        let folder = PathBuf::from(env!("CARGO_TARGET_TMPDIR")).join("bad-manners");
        std::fs::create_dir_all(&folder).unwrap();
        let output = folder.join(format!("{}bad_manners.{}", std::env::consts::DLL_PREFIX, std::env::consts::DLL_EXTENSION));
        let status = Command::new("rustc").args(["--edition", "2024", "--crate-type", "cdylib", "--crate-name", "bad_manners"]).arg(&source).arg("-o").arg(&output).status();
        assert!(status.expect("rustc runs").success());
        output
    })
}

fn new_run() -> u32 {
    static LAST: AtomicU32 = AtomicU32::new(0);
    LAST.fetch_add(1, Ordering::Relaxed) + 1
}

/// A call's message (native/solder-io/src/library_request.rs), the library named with no folder.
fn message(function: &str, returns: u8, ui_thread: bool, arguments: &[(u8, &[u8])]) -> Vec<u8> {
    let mut message = Vec::new();
    for name in ["bad_manners.*", function] {
        message.extend((name.len() as u16).to_le_bytes());
        message.extend(name.as_bytes());
    }
    message.extend([returns, ui_thread.into()]);
    message.extend((arguments.len() as u16).to_le_bytes());
    for (kind, bytes) in arguments {
        message.push(*kind);
        message.extend((bytes.len() as u32).to_le_bytes());
        message.extend(*bytes);
    }
    message
}

fn answer_of(run: u32, function: &str, returns: u8, ui_thread: bool, arguments: &[(u8, &[u8])]) -> Vec<u8> {
    call(run, message(function, returns, ui_thread, arguments)).expect("the call is made")
}

/// The number a function returned, read from its answer: the status, the length and the bytes.
fn number(answer: &[u8]) -> u64 {
    assert_eq!(answer[..4], [0; 4], "no error");
    let mut word = [0; 8];
    let returned = &answer[8..8 + usize::from(answer[4])];
    word[..returned.len()].copy_from_slice(returned);
    u64::from_le_bytes(word)
}

fn count_up(run: u32) -> u64 {
    number(&answer_of(run, "count_up", I32, ANY_THREAD, &[]))
}

/// Makes a call of `run` that takes `milliseconds`, on a thread of its own, once the library is in it.
fn start_waiting(run: u32, milliseconds: u32) -> thread::JoinHandle<Vec<u8>> {
    let call = thread::spawn(move || answer_of(run, "wait_milliseconds", NOTHING, ANY_THREAD, &[(U32, &milliseconds.to_le_bytes())]));
    wait_until("the call is out", || number(&answer_of(run, "calls_waiting", I32, ANY_THREAD, &[])) == 1);
    call
}

#[cfg(target_os = "linux")]
fn is_running(process: u64) -> bool {
    // One that ended and was not waited for yet does not run any more.
    std::fs::read_to_string(format!("/proc/{process}/stat")).is_ok_and(|text| !text.rsplit(')').next().unwrap().trim_start().starts_with('Z'))
}

fn wait_until(what: &str, mut holds: impl FnMut() -> bool) {
    let since = Instant::now();
    while !holds() {
        assert!(since.elapsed() < LONG, "{what}");
        thread::sleep(Duration::from_millis(5));
    }
}

#[test]
fn a_call_is_made_in_another_process_and_what_it_wrote_comes_back() {
    let _turn = turn();
    let run = new_run();
    assert_ne!(number(&answer_of(run, "process_number", U32, ANY_THREAD, &[])), u64::from(std::process::id()));
    let bytes: Vec<u8> = (0..1_000_000u32).map(|index| index as u8).collect();
    let answer = answer_of(run, "invert", NOTHING, ANY_THREAD, &[(BUFFER, &bytes), (U32, &(bytes.len() as u32).to_le_bytes())]);
    // The status, nothing returned, and the buffer with its length before it.
    assert!(answer[12..12 + bytes.len()].iter().zip(&bytes).all(|(after, before)| *after == !before));
    assert_eq!(answer_of(run, "not_there", NOTHING, ANY_THREAD, &[]), 15i32.to_le_bytes());
}

#[test]
fn a_library_that_faults_is_error_1097_for_its_run_from_then_on_and_the_next_run_has_another_host() {
    let _turn = turn();
    let (faulting, other, next) = (new_run(), new_run(), new_run());
    assert_eq!((count_up(faulting), count_up(other)), (1, 2), "one host serves both");
    assert_eq!(answer_of(faulting, "write_nowhere", NOTHING, ANY_THREAD, &[]), EXTERNAL_CODE_EXCEPTION);
    for run in [faulting, other] {
        assert_eq!(answer_of(run, "count_up", I32, ANY_THREAD, &[]), EXTERNAL_CODE_EXCEPTION, "what the library kept is gone");
        assert_eq!(answer_of(run, "thread_number", U64, UI_THREAD, &[]), EXTERNAL_CODE_EXCEPTION);
    }
    assert_eq!(count_up(next), 1);
    [faulting, other, next].into_iter().for_each(end_run);
}

#[test]
fn a_call_out_when_another_threads_call_faults_is_error_1097_too() {
    let _turn = turn();
    let (waiting, faulting) = (new_run(), new_run());
    let waits = start_waiting(waiting, 60_000);
    answer_of(faulting, "write_nowhere", NOTHING, ANY_THREAD, &[]);
    let since = Instant::now();
    assert_eq!(waits.join().unwrap(), EXTERNAL_CODE_EXCEPTION);
    assert!(since.elapsed() < LONG);
}

#[test]
fn a_call_that_does_not_return_is_ended_with_its_host_when_its_run_is_over_and_one_that_does_is_not() {
    let _turn = turn();
    let (slow, hung, next) = (new_run(), new_run(), new_run());
    let process = number(&answer_of(slow, "process_number", U32, ANY_THREAD, &[]));
    let returning = start_waiting(slow, 100);
    end_run(slow);
    assert_eq!(returning.join().unwrap()[..4], [0; 4], "the call had time to return");
    let hanging = start_waiting(hung, 60_000);
    assert_eq!(number(&answer_of(hung, "process_number", U32, ANY_THREAD, &[])), process, "the host is still the first");
    let since = Instant::now();
    end_run(hung);
    assert_eq!(hanging.join().unwrap(), EXTERNAL_CODE_EXCEPTION);
    assert!(since.elapsed() < LONG);
    assert_ne!(number(&answer_of(next, "process_number", U32, ANY_THREAD, &[])), process);
}

#[test]
fn the_calls_of_the_ui_thread_are_made_on_one_thread_and_the_others_on_that_of_their_connection() {
    let _turn = turn();
    let run = new_run();
    let thread_of = move |ui_thread| number(&answer_of(run, "thread_number", U64, ui_thread, &[]));
    let ui_thread = thread::spawn(move || [thread_of(UI_THREAD), thread_of(UI_THREAD)]).join().unwrap();
    assert_eq!(ui_thread[0], ui_thread[1]);
    let others = [(); 2].map(|()| thread::spawn(move || [thread_of(ANY_THREAD), thread_of(ANY_THREAD)])).map(|calls| calls.join().unwrap());
    assert!(others.iter().all(|[first, second]| first == second && *first != ui_thread[0]));
    assert_ne!(others[0][0], others[1][0]);
}

/// Windows gives a timer's call only to a thread that attends to its messages.
#[cfg(windows)]
#[test]
fn the_ui_thread_attends_to_what_a_library_leaves_on_it_between_calls() {
    let _turn = turn();
    let run = new_run();
    answer_of(run, "start_timer", NOTHING, UI_THREAD, &[]);
    wait_until("the timer is heard", || number(&answer_of(run, "timer_calls", I32, ANY_THREAD, &[])) > 2);
    count_up(run);
}

#[test]
fn a_host_that_cannot_start_is_a_fault_of_solder_and_says_which() {
    let _turn = turn();
    use_host(HostSettings { program: "/no/such/program".into(), ..settings() });
    let problem = call(new_run(), message("count_up", I32, ANY_THREAD, &[])).unwrap_err();
    assert!(problem.contains("/no/such/program"), "{problem}");
    // A program that ends without listening is not a library that failed.
    use_host(HostSettings { program: if cfg!(windows) { "whoami.exe" } else { "false" }.into(), ..settings() });
    let problem = call(new_run(), message("count_up", I32, ANY_THREAD, &[])).unwrap_err();
    assert!(problem.contains("before it served a call"), "{problem}");
}

#[test]
fn a_message_that_is_not_a_call_is_refused_and_the_host_goes_on() {
    let _turn = turn();
    let run = new_run();
    count_up(run);
    assert!(call(run, vec![1, 2, 3]).is_err());
    assert_eq!(count_up(run), 2);
}

#[cfg(target_os = "linux")]
#[test]
fn a_host_nobody_will_call_again_leaves() {
    let _turn = turn();
    let run = new_run();
    let process = number(&answer_of(run, "process_number", U32, ANY_THREAD, &[]));
    use_host(settings());
    assert_eq!(number(&answer_of(run, "process_number", U32, ANY_THREAD, &[])), process, "its Run still has it");
    end_run(run);
    wait_until("the host leaves", || !is_running(process));
}

/// The host started by hand, as the client starts it, to be spoken to without the client.
#[cfg(target_os = "linux")]
mod by_hand {
    use std::io::{Read, Write};
    use std::os::unix::fs::DirBuilderExt;
    use std::os::unix::net::UnixStream;
    use std::process::{Child, Stdio};

    use super::*;

    const TOKEN: [u8; 32] = [9; 32];

    /// A message of the connection: its length, its kind and its body.
    fn framed(kind: u8, body: &[u8]) -> Vec<u8> {
        [&(body.len() as u32 + 1).to_le_bytes()[..], &[kind], body].concat()
    }

    fn start(name: &str) -> (Child, PathBuf) {
        let folder = std::env::temp_dir().join(format!("solder-host-by-hand-{name}-{}", std::process::id()));
        std::fs::DirBuilder::new().mode(0o700).create(&folder).unwrap();
        let address = folder.join("calls");
        let mut child = Command::new(env!("CARGO_BIN_EXE_solder-library-host")).stdin(Stdio::piped()).spawn().unwrap();
        child.stdin.as_mut().unwrap().write_all(&framed(3, &[&TOKEN, address.as_os_str().as_encoded_bytes()].concat())).unwrap();
        wait_until("the host listens", || address.exists());
        (child, address)
    }

    /// What the host says to a connection that greets with `token` and then asks for a call.
    fn said_to(address: &Path, token: &[u8]) -> Vec<u8> {
        let mut connection = UnixStream::connect(address).unwrap();
        connection.set_read_timeout(Some(Duration::from_millis(500))).unwrap();
        connection.write_all(&framed(1, &[&[1], token].concat())).unwrap();
        // The host may have closed it already.
        let _ = connection.write_all(&framed(2, &message("no_function", NOTHING, false, &[])));
        let mut said = Vec::new();
        let _ = connection.read_to_end(&mut said);
        said
    }

    #[test]
    fn only_who_has_the_token_is_served() {
        let (mut child, address) = start("token");
        let mut nearly = TOKEN;
        nearly[31] ^= 1;
        assert_eq!(said_to(&address, &nearly), []);
        assert_eq!(said_to(&address, &TOKEN[..31]), []);
        assert_eq!(said_to(&address, &TOKEN), [framed(1, &[1]), framed(2, &7i32.to_le_bytes())].concat(), "the library is in no folder it knows");
        drop(child.stdin.take());
        child.wait().unwrap();
    }

    #[test]
    fn it_leaves_with_the_process_that_started_it_even_in_a_call_and_its_folder_with_it() {
        for in_a_call in [false, true] {
            let (mut child, address) = start(if in_a_call { "leaves-calling" } else { "leaves" });
            let mut connection = UnixStream::connect(&address).unwrap();
            if in_a_call {
                let mut call = message("sleep", NOTHING, false, &[(U32, &60u32.to_le_bytes())]);
                call.splice(0..2 + "bad_manners.*".len(), [&9u16.to_le_bytes()[..], b"libc.so.6"].concat());
                connection.write_all(&[framed(1, &[&[1], &TOKEN[..]].concat()), framed(2, &call)].concat()).unwrap();
                connection.read_exact(&mut [0; 6]).unwrap();
                thread::sleep(Duration::from_millis(100));
            }
            drop(child.stdin.take());
            let since = Instant::now();
            wait_until("the host leaves", || child.try_wait().unwrap().is_some());
            assert!(since.elapsed() < Duration::from_secs(5));
            assert!(!address.parent().unwrap().exists());
        }
    }
}
