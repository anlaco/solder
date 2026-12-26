//! A VXI-11 session (`TCPIP::host::INSTR`, DT-084) against a small instrument started by each test.

mod lan_instrument;

use std::net::TcpListener;
use std::thread;
use std::time::{Duration, Instant};

use lan_instrument::{IDENTITY, LAN_DEVICE_NAME, MAX_RECEIVE_SIZE, resource, start_instrument};
use solder_io::{AttributesChange, ResourceManager, Status};

/// Short, so the reads that wait for it keep the tests fast.
const TEST_TIMEOUT: Duration = Duration::from_millis(200);

#[test]
fn the_users_identification_query_works_as_written() {
    // The OVI a user sent (2026-11-07): Open, Write `*IDN?\n`, Read 128, Close.
    let instrument = start_instrument();
    let manager = ResourceManager::new().with_portmapper_port(instrument.portmapper_port);
    let opened = manager.open(&resource(LAN_DEVICE_NAME)).unwrap();
    assert_eq!(opened.name_out, "TCPIP0::127.0.0.1::inst0::INSTR");
    assert_eq!(manager.write(opened.session, b"*IDN?\n").count, 6);
    let started = Instant::now();
    let read = manager.read(opened.session, 128);
    assert!(started.elapsed() < TEST_TIMEOUT, "END ends the read at once");
    assert_eq!(read.status, Status::SUCCESS);
    assert_eq!(read.data, IDENTITY);
    assert_eq!(manager.close(opened.session), Status::SUCCESS);
    thread::sleep(Duration::from_millis(50));
    assert_eq!(instrument.seen.lock().unwrap().links_destroyed, 1);
}

#[test]
fn the_device_name_may_be_left_out() {
    let instrument = start_instrument();
    let manager = ResourceManager::new().with_portmapper_port(instrument.portmapper_port);
    let opened = manager.open("tcpip::127.0.0.1::instr").unwrap();
    assert_eq!(opened.name_out, "TCPIP0::127.0.0.1::inst0::INSTR");
}

#[test]
fn a_device_name_the_instrument_does_not_have_is_not_found() {
    let instrument = start_instrument();
    let manager = ResourceManager::new().with_portmapper_port(instrument.portmapper_port);
    assert_eq!(manager.open(&resource("inst7")), Err(Status::ERROR_RESOURCE_NOT_FOUND));
}

#[test]
fn a_host_with_no_portmapper_is_not_found() {
    // The port is kept for the whole test, closing every connection unanswered: a port merely found free and let go
    // could be handed by the system to another test's instrument started meanwhile, whose portmapper then answered
    // (seen once on Windows on 2026-12-09).
    let silent = TcpListener::bind("127.0.0.1:0").unwrap();
    let silent_port = silent.local_addr().unwrap().port();
    thread::spawn(move || silent.incoming().for_each(drop));
    let manager = ResourceManager::new().with_portmapper_port(silent_port);
    assert_eq!(manager.open(&resource(LAN_DEVICE_NAME)), Err(Status::ERROR_RESOURCE_NOT_FOUND));
}

#[test]
fn a_long_write_goes_in_chunks_and_arrives_as_one_message() {
    let instrument = start_instrument();
    let manager = ResourceManager::new().with_portmapper_port(instrument.portmapper_port);
    let session = manager.open(&resource(LAN_DEVICE_NAME)).unwrap().session;
    let long_message = vec![b'A'; MAX_RECEIVE_SIZE as usize * 2 + 10];
    let written = manager.write(session, &long_message);
    assert_eq!((written.count, written.status), (long_message.len(), Status::SUCCESS));
    assert_eq!(instrument.seen.lock().unwrap().messages, vec![long_message]);
}

#[test]
fn a_read_shorter_than_the_answer_stops_at_the_count_and_the_rest_comes_next() {
    let instrument = start_instrument();
    let manager = ResourceManager::new().with_portmapper_port(instrument.portmapper_port);
    let session = manager.open(&resource(LAN_DEVICE_NAME)).unwrap().session;
    manager.write(session, b"*IDN?");
    let first = manager.read(session, 6);
    assert_eq!((first.data.as_slice(), first.status), (&IDENTITY[..6], Status::SUCCESS_MAX_COUNT));
    let rest = manager.read(session, 128);
    assert_eq!((rest.data.as_slice(), rest.status), (&IDENTITY[6..], Status::SUCCESS));
}

#[test]
fn a_read_with_nothing_to_answer_gives_the_timeout() {
    let instrument = start_instrument();
    let manager = ResourceManager::new().with_portmapper_port(instrument.portmapper_port);
    let session = manager.open(&resource(LAN_DEVICE_NAME)).unwrap().session;
    let change = AttributesChange { timeout: Some(TEST_TIMEOUT), ..Default::default() };
    assert_eq!(manager.change_attributes(session, change), Status::SUCCESS);
    let read = manager.read(session, 128);
    assert_eq!((read.data.len(), read.status), (0, Status::ERROR_TIMEOUT));
}

#[test]
fn a_lan_instrument_has_no_serial_settings() {
    let instrument = start_instrument();
    let manager = ResourceManager::new().with_portmapper_port(instrument.portmapper_port);
    let session = manager.open(&resource(LAN_DEVICE_NAME)).unwrap().session;
    assert!(manager.attributes(session).unwrap().serial.is_none());
    let change = AttributesChange { baud_rate: Some(9600), ..Default::default() };
    assert_eq!(manager.change_attributes(session, change), Status::ERROR_ATTRIBUTE_NOT_SUPPORTED);
}
