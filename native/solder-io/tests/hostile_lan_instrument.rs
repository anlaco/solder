//! A VXI-11 session (DT-084) against instruments that break the protocol, by fault or on purpose: a Read and a Write
//! still end by their timeout, and memory grows only with what has arrived.

mod lan_instrument;

use std::alloc::{GlobalAlloc, Layout, System};
use std::io::{Read, Write};
use std::net::TcpStream;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::thread;
use std::time::{Duration, Instant};

use lan_instrument::{IDENTITY, LAN_DEVICE_NAME, Misconduct, REASON_END, REASON_REQUESTED_COUNT, opaque, receive_call, resource, start_hostile_instrument, words};
use solder_io::{AttributesChange, ReadResult, ResourceManager, SessionId, Status};

const TEST_TIMEOUT: Duration = Duration::from_millis(200);
/// The timeout, the second the client gives the reply past it, twice over for a loaded machine.
const LONGEST_WAIT: Duration = Duration::from_millis(2 * (200 + 1000));
const LAST_FRAGMENT: u32 = 0x8000_0000;
const GIGABYTE: u32 = 1 << 30;

/// The system's allocator, which remembers the largest block it was asked for.
struct WatchedAllocator;
static LARGEST_BLOCK: AtomicUsize = AtomicUsize::new(0);
#[global_allocator]
static ALLOCATOR: WatchedAllocator = WatchedAllocator;

// SAFETY: every call goes to the system's allocator as it came.
unsafe impl GlobalAlloc for WatchedAllocator {
    unsafe fn alloc(&self, layout: Layout) -> *mut u8 {
        LARGEST_BLOCK.fetch_max(layout.size(), Ordering::Relaxed);
        unsafe { System.alloc(layout) }
    }
    unsafe fn dealloc(&self, block: *mut u8, layout: Layout) {
        unsafe { System.dealloc(block, layout) }
    }
    unsafe fn realloc(&self, block: *mut u8, layout: Layout, new_size: usize) -> *mut u8 {
        LARGEST_BLOCK.fetch_max(new_size, Ordering::Relaxed);
        unsafe { System.realloc(block, layout, new_size) }
    }
}

fn linked_to(after_link: fn(TcpStream)) -> (ResourceManager, SessionId) {
    let instrument = start_hostile_instrument(Misconduct { max_receive_size: u32::MAX, after_link });
    let manager = ResourceManager::new().with_portmapper_port(instrument.portmapper_port);
    let session = manager.open(&resource(LAN_DEVICE_NAME)).unwrap().session;
    manager.change_attributes(session, AttributesChange { timeout: Some(TEST_TIMEOUT), ..Default::default() });
    (manager, session)
}

fn read_in_time(manager: &ResourceManager, session: SessionId, count: usize) -> ReadResult {
    let started = Instant::now();
    let read = manager.read(session, count);
    assert!(started.elapsed() < LONGEST_WAIT, "the Read took {:?}", started.elapsed());
    read
}

/// The whole record that answers a device_read.
fn read_reply(transaction: u32, reason: u32, data: &[u8]) -> Vec<u8> {
    let mut reply = words(&[transaction, 1, 0, 0, 0, 0, 0, reason]);
    reply.extend(opaque(data));
    let mut record = words(&[LAST_FRAGMENT | reply.len() as u32]);
    record.extend(reply);
    record
}

/// Sends the same bytes until the client lets go.
fn flood(mut connection: TcpStream, bytes: &[u8]) {
    let _ = receive_call(&mut connection);
    while connection.write_all(bytes).is_ok() {}
}

#[test]
fn a_count_said_to_be_reached_with_no_data_does_not_hold_the_read() {
    let (manager, session) = linked_to(|mut connection| {
        while let Some((transaction, _, _)) = receive_call(&mut connection) {
            let _ = connection.write_all(&read_reply(transaction, REASON_REQUESTED_COUNT, &[]));
        }
    });
    let read = read_in_time(&manager, session, 128);
    assert_eq!((read.data.len(), read.status), (0, Status::ERROR_TIMEOUT));
}

#[test]
fn fragments_with_nothing_in_them_do_not_hold_the_read() {
    let (manager, session) = linked_to(|connection| flood(connection, &words(&[0; 256])));
    assert_eq!(read_in_time(&manager, session, 128).status, Status::ERROR_TIMEOUT);
}

#[test]
fn replies_to_calls_never_made_do_not_hold_the_read() {
    let (manager, session) = linked_to(|connection| flood(connection, &read_reply(u32::MAX, REASON_END, IDENTITY)));
    assert_eq!(read_in_time(&manager, session, 128).status, Status::ERROR_TIMEOUT);
}

#[test]
fn a_reply_larger_than_any_asked_for_ends_the_session() {
    let (manager, session) = linked_to(|mut connection| {
        let _ = receive_call(&mut connection);
        let _ = connection.write_all(&words(&[LAST_FRAGMENT | GIGABYTE]));
        let _ = connection.read(&mut [0]);
    });
    assert_eq!(read_in_time(&manager, session, 128).status, Status::ERROR_IO);
    assert_eq!(manager.read(session, 128).status, Status::ERROR_CONNECTION_LOST);
}

#[test]
fn memory_grows_with_what_arrives_and_not_with_what_is_announced() {
    let (manager, session) = linked_to(|mut connection| {
        let _ = receive_call(&mut connection);
        let _ = connection.write_all(&words(&[LAST_FRAGMENT | GIGABYTE]));
        let _ = connection.read(&mut [0]);
    });
    assert_eq!(read_in_time(&manager, session, 2 * GIGABYTE as usize).status, Status::ERROR_TIMEOUT);
    // The slow reader's test, in this same process, writes a block of SLOW_WRITE_BYTES.
    assert!(LARGEST_BLOCK.load(Ordering::Relaxed) < GIGABYTE as usize / 2);
}

#[test]
fn more_data_than_asked_for_is_not_handed_on() {
    let (manager, session) = linked_to(|mut connection| {
        while let Some((transaction, _, _)) = receive_call(&mut connection) {
            let _ = connection.write_all(&read_reply(transaction, REASON_END, IDENTITY));
        }
    });
    let read = read_in_time(&manager, session, 6);
    assert_eq!((read.data.as_slice(), read.status), (&IDENTITY[..6], Status::ERROR_IO));
}

#[test]
fn a_reply_cut_by_the_timeout_leaves_the_next_read_in_step() {
    let (manager, session) = linked_to(|mut connection| {
        let (first, _, _) = receive_call(&mut connection).unwrap();
        let late = read_reply(first, REASON_END, b"an answer that came late");
        // Cut inside a word of the reply. The rest goes when the client, having given up, asks again.
        connection.write_all(&late[..10]).unwrap();
        let (second, _, _) = receive_call(&mut connection).unwrap();
        connection.write_all(&late[10..]).unwrap();
        connection.write_all(&read_reply(second, REASON_END, IDENTITY)).unwrap();
        let _ = connection.read(&mut [0]);
    });
    assert_eq!(read_in_time(&manager, session, 128).status, Status::ERROR_TIMEOUT);
    let second = read_in_time(&manager, session, 128);
    assert_eq!((second.data.as_slice(), second.status), (IDENTITY, Status::SUCCESS));
}

#[test]
fn an_instrument_that_takes_a_write_by_drops_does_not_hold_it() {
    const SLOW_WRITE_BYTES: usize = 64 << 20;
    let (manager, session) = linked_to(|mut connection| {
        let mut drop_of_data = vec![0; 64 << 10];
        while connection.read(&mut drop_of_data).is_ok_and(|length| length > 0) {
            thread::sleep(Duration::from_millis(20));
        }
    });
    let started = Instant::now();
    let written = manager.write(session, &vec![b'A'; SLOW_WRITE_BYTES]);
    assert!(started.elapsed() < LONGEST_WAIT, "the Write took {:?}", started.elapsed());
    assert_eq!((written.count, written.status), (0, Status::ERROR_TIMEOUT));
    assert_eq!(manager.write(session, b"*IDN?").status, Status::ERROR_CONNECTION_LOST);
}
