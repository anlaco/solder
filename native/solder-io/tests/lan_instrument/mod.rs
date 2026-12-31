//! A small VXI-11 instrument for the tests: a portmapper and a core channel on free local ports, written here from the
//! VXI-11 specification so the tests do not share the client's code. It answers `*IDN?` with `IDENTITY` and ends it with
//! END, or misbehaves as a test says.

// Each test binary uses its own part of this module.
#![allow(dead_code)]

use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

pub const IDENTITY: &[u8] = b"Solder,VXI-11 Test Instrument,0,1.0\n";
pub const LAN_DEVICE_NAME: &str = "inst0";

const PORTMAPPER_GETPORT: u32 = 3;
const CREATE_LINK: u32 = 10;
const DEVICE_WRITE: u32 = 11;
pub const DEVICE_READ: u32 = 12;
const DESTROY_LINK: u32 = 23;
const FLAG_END: u32 = 0x08;
pub const REASON_END: u32 = 0x04;
pub const REASON_REQUESTED_COUNT: u32 = 0x01;
const DEVICE_ERROR_NOT_ACCESSIBLE: u32 = 3;
const DEVICE_ERROR_IO_TIMEOUT: u32 = 15;
/// Small, so a long write goes in several chunks.
pub const MAX_RECEIVE_SIZE: u32 = 1024;
const LINK_ID: u32 = 42;

/// What the test instrument saw, for the tests to look at.
#[derive(Default)]
pub struct Seen {
    pub messages: Vec<Vec<u8>>,
    pub links_destroyed: usize,
}

pub struct TestInstrument {
    pub portmapper_port: u16,
    pub seen: Arc<Mutex<Seen>>,
}

/// What an instrument does with its connection once the client has its link, instead of serving it well.
#[derive(Clone, Copy)]
pub struct Misconduct {
    /// The maxRecvSize it announces.
    pub max_receive_size: u32,
    pub after_link: fn(TcpStream),
}

pub fn start_instrument() -> TestInstrument {
    start(None)
}

pub fn start_hostile_instrument(misconduct: Misconduct) -> TestInstrument {
    start(Some(misconduct))
}

fn start(misconduct: Option<Misconduct>) -> TestInstrument {
    let seen = Arc::new(Mutex::new(Seen::default()));
    let core = TcpListener::bind("127.0.0.1:0").unwrap();
    let core_port = core.local_addr().unwrap().port();
    let core_seen = seen.clone();
    thread::spawn(move || {
        for connection in core.incoming().flatten() {
            let seen = core_seen.clone();
            thread::spawn(move || serve_core(connection, seen, misconduct));
        }
    });
    let portmapper = TcpListener::bind("127.0.0.1:0").unwrap();
    let portmapper_port = portmapper.local_addr().unwrap().port();
    thread::spawn(move || {
        for mut connection in portmapper.incoming().flatten() {
            while let Some((transaction, procedure, _)) = receive_call(&mut connection) {
                assert_eq!(procedure, PORTMAPPER_GETPORT);
                send_reply(&mut connection, transaction, &words(&[u32::from(core_port)]));
            }
        }
    });
    TestInstrument { portmapper_port, seen }
}

fn serve_core(mut connection: TcpStream, seen: Arc<Mutex<Seen>>, misconduct: Option<Misconduct>) {
    let mut message = Vec::new();
    let mut answer: Vec<u8> = Vec::new();
    while let Some((transaction, procedure, arguments)) = receive_call(&mut connection) {
        let mut arguments = Words::new(arguments);
        let results = match procedure {
            CREATE_LINK => {
                let (_client, _lock, _lock_timeout) = (arguments.u32(), arguments.u32(), arguments.u32());
                let device_name = arguments.opaque();
                let error = if device_name == LAN_DEVICE_NAME.as_bytes() { 0 } else { DEVICE_ERROR_NOT_ACCESSIBLE };
                let max_receive_size = misconduct.map_or(MAX_RECEIVE_SIZE, |misconduct| misconduct.max_receive_size);
                words(&[error, LINK_ID, 0, max_receive_size])
            }
            DEVICE_WRITE => {
                let (_link, _io_timeout, _lock_timeout, flags) = (arguments.u32(), arguments.u32(), arguments.u32(), arguments.u32());
                let data = arguments.opaque();
                message.extend_from_slice(&data);
                if flags & FLAG_END != 0 {
                    if message == b"*IDN?" || message == b"*IDN?\n" {
                        answer.extend_from_slice(IDENTITY);
                    }
                    seen.lock().unwrap().messages.push(std::mem::take(&mut message));
                }
                words(&[0, data.len() as u32])
            }
            DEVICE_READ => {
                let (_link, request_size, io_timeout) = (arguments.u32(), arguments.u32() as usize, arguments.u32());
                if answer.is_empty() {
                    thread::sleep(Duration::from_millis(u64::from(io_timeout)));
                    let mut results = words(&[DEVICE_ERROR_IO_TIMEOUT, 0]);
                    results.extend(opaque(&[]));
                    results
                } else {
                    let taken: Vec<u8> = answer.drain(..request_size.min(answer.len())).collect();
                    let reason = if answer.is_empty() { REASON_END } else { REASON_REQUESTED_COUNT };
                    let mut results = words(&[0, reason]);
                    results.extend(opaque(&taken));
                    results
                }
            }
            DESTROY_LINK => {
                seen.lock().unwrap().links_destroyed += 1;
                words(&[0])
            }
            other => panic!("procedure {other} not expected"),
        };
        send_reply(&mut connection, transaction, &results);
        if let Some(misconduct) = misconduct.filter(|_| procedure == CREATE_LINK) {
            return (misconduct.after_link)(connection);
        }
    }
}

/// One RPC call: its transaction, its procedure and its arguments.
pub fn receive_call(connection: &mut TcpStream) -> Option<(u32, u32, Vec<u8>)> {
    let mut header = [0u8; 4];
    connection.read_exact(&mut header).ok()?;
    let length = (u32::from_be_bytes(header) & 0x7FFF_FFFF) as usize;
    let mut record = vec![0u8; length];
    connection.read_exact(&mut record).ok()?;
    let mut call = Words::new(record);
    let transaction = call.u32();
    let (_message_type, _rpc_version, _program, _version) = (call.u32(), call.u32(), call.u32(), call.u32());
    let procedure = call.u32();
    let (_credential, _verifier) = ((call.u32(), call.opaque()), (call.u32(), call.opaque()));
    Some((transaction, procedure, call.rest()))
}

pub fn send_reply(connection: &mut TcpStream, transaction: u32, results: &[u8]) {
    let mut reply = words(&[transaction, 1, 0, 0, 0, 0]);
    reply.extend_from_slice(results);
    let mut record = (0x8000_0000 | reply.len() as u32).to_be_bytes().to_vec();
    record.extend(reply);
    let _ = connection.write_all(&record);
}

pub fn words(values: &[u32]) -> Vec<u8> {
    values.iter().flat_map(|value| value.to_be_bytes()).collect()
}

pub fn opaque(data: &[u8]) -> Vec<u8> {
    let mut bytes = words(&[data.len() as u32]);
    bytes.extend_from_slice(data);
    bytes.resize(bytes.len() + (4 - data.len() % 4) % 4, 0);
    bytes
}

struct Words {
    bytes: Vec<u8>,
    position: usize,
}

impl Words {
    fn new(bytes: Vec<u8>) -> Words {
        Words { bytes, position: 0 }
    }

    fn u32(&mut self) -> u32 {
        let word = u32::from_be_bytes(self.bytes[self.position..self.position + 4].try_into().unwrap());
        self.position += 4;
        word
    }

    fn opaque(&mut self) -> Vec<u8> {
        let length = self.u32() as usize;
        let data = self.bytes[self.position..self.position + length].to_vec();
        self.position += length + (4 - length % 4) % 4;
        data
    }

    fn rest(self) -> Vec<u8> {
        self.bytes[self.position..].to_vec()
    }
}

pub fn resource(device_name: &str) -> String {
    format!("TCPIP0::127.0.0.1::{device_name}::INSTR")
}
