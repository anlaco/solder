//! ONC RPC calls (RFC 5531) with XDR data (RFC 4506) over one TCP connection, as VXI-11 needs them (DT-084). What the
//! other end sends is never believed: a call ends by its deadline however the bytes come, and memory grows only with
//! what has arrived, up to the largest reply that was asked for.

use std::io::{ErrorKind, Read, Write};
use std::net::{TcpStream, ToSocketAddrs};
use std::time::{Duration, Instant};

use crate::status::Status;

const RPC_VERSION: u32 = 2;
const MESSAGE_CALL: u32 = 0;
const MESSAGE_REPLY: u32 = 1;
const REPLY_ACCEPTED: u32 = 0;
const ACCEPT_SUCCESS: u32 = 0;
const AUTH_NONE: u32 = 0;

/// Record marking: a fragment's header is one word, whose high bit says it is the last one of the record.
const HEADER_BYTES: usize = 4;
const LAST_FRAGMENT: u32 = 0x8000_0000;

/// More than a reply takes beside its variable data: six words, a verifier of 400 bytes at most (RFC 5531 §8.2) and the
/// few words of a procedure's results.
const REPLY_BYTES_BESIDE_DATA: usize = 1024;
/// How much is asked of the connection at a time.
const RECEIVE_CHUNK_BYTES: usize = 16 * 1024;
/// How much is given to the connection at a time: Windows takes a single write of any size at once into the system's
/// memory (measured on 2026-12-26: 64 MB in 0.19 s that the other end had not read), and the timeout would see nothing.
const SEND_CHUNK_BYTES: usize = 64 * 1024;

/// A call to a procedure of a program.
pub(crate) struct RpcCall<'a> {
    pub program: u32,
    pub version: u32,
    pub procedure: u32,
    pub arguments: &'a [u8],
    /// The most variable data its results may bring.
    pub most_data: usize,
}

/// One TCP connection that carries ONC RPC calls, each answered before the next goes.
pub(crate) struct RpcChannel {
    stream: TcpStream,
    next_transaction: u32,
    /// Kept from one call to the next: a call that gave up halfway through a record leaves the rest still to come.
    arriving: ArrivingRecord,
    /// The largest reply any call has asked for, since a late one may arrive during a later, smaller call.
    largest_reply: usize,
    /// Where a record starts is no longer known, on one side or the other: nothing more can be said on the connection.
    out_of_step: bool,
}

/// What has come of a record, which is joined from its fragments.
#[derive(Default)]
struct ArrivingRecord {
    joined: Vec<u8>,
    header: [u8; HEADER_BYTES],
    header_filled: usize,
    left_in_fragment: usize,
    in_last_fragment: bool,
}

impl RpcChannel {
    pub(crate) fn connect(host: &str, port: u16, patience: Duration) -> Option<RpcChannel> {
        let stream = (host, port).to_socket_addrs().ok()?.find_map(|candidate| TcpStream::connect_timeout(&candidate, patience).ok())?;
        stream.set_nodelay(true).ok()?;
        Some(RpcChannel { stream, next_transaction: 1, arriving: ArrivingRecord::default(), largest_reply: 0, out_of_step: false })
    }

    /// Sends one call and waits for its reply, whose results it hands back to be read: `patience` for both.
    pub(crate) fn call(&mut self, call: &RpcCall, patience: Duration) -> Result<XdrReader, Status> {
        if self.out_of_step {
            return Err(Status::ERROR_CONNECTION_LOST);
        }
        let deadline = Instant::now() + patience;
        let transaction = self.next_transaction;
        self.next_transaction = self.next_transaction.wrapping_add(1);
        self.largest_reply = self.largest_reply.max(call.most_data.saturating_add(REPLY_BYTES_BESIDE_DATA));
        self.send(&record_of(transaction, call)?, deadline)?;
        loop {
            let mut reply = XdrReader::new(self.receive_record(deadline)?);
            // A reply to an earlier call that had given up waiting is let go.
            if reply.u32() == Some(transaction) {
                return results_of(reply).ok_or(Status::ERROR_IO);
            }
        }
    }

    /// Sends a whole record. One that fails leaves the channel out of step whatever `write` counted: on Windows a write
    /// cut by its timeout says nothing of what it had already sent, so it is not tried again either.
    fn send(&mut self, record: &[u8], deadline: Instant) -> Result<(), Status> {
        let sent = self.send_all(record, deadline);
        self.out_of_step = sent.is_err();
        sent
    }

    fn send_all(&mut self, record: &[u8], deadline: Instant) -> Result<(), Status> {
        let mut sent = 0;
        while sent < record.len() {
            self.stream.set_write_timeout(Some(time_left(deadline)?)).map_err(|_| Status::ERROR_IO)?;
            let chunk_end = record.len().min(sent + SEND_CHUNK_BYTES);
            sent += match self.stream.write(&record[sent..chunk_end]) {
                Err(error) if matches!(error.kind(), ErrorKind::WouldBlock | ErrorKind::TimedOut) => return Err(Status::ERROR_TIMEOUT),
                outcome => transferred(outcome)?,
            };
        }
        Ok(())
    }

    fn receive_record(&mut self, deadline: Instant) -> Result<Vec<u8>, Status> {
        loop {
            if self.arriving.left_in_fragment > 0 {
                self.receive_of_fragment(deadline)?;
            } else if self.arriving.in_last_fragment {
                return Ok(std::mem::take(&mut self.arriving).joined);
            } else {
                self.receive_of_header(deadline)?;
            }
        }
    }

    fn receive_of_fragment(&mut self, deadline: Instant) -> Result<(), Status> {
        let mut chunk = [0u8; RECEIVE_CHUNK_BYTES];
        let wanted = self.arriving.left_in_fragment.min(chunk.len());
        let length = receive(&mut self.stream, &mut chunk[..wanted], deadline)?;
        self.arriving.joined.extend_from_slice(&chunk[..length]);
        self.arriving.left_in_fragment -= length;
        Ok(())
    }

    fn receive_of_header(&mut self, deadline: Instant) -> Result<(), Status> {
        let arriving = &mut self.arriving;
        arriving.header_filled += receive(&mut self.stream, &mut arriving.header[arriving.header_filled..], deadline)?;
        if arriving.header_filled < HEADER_BYTES {
            return Ok(());
        }
        let header = u32::from_be_bytes(arriving.header);
        arriving.header_filled = 0;
        arriving.in_last_fragment = header & LAST_FRAGMENT != 0;
        arriving.left_in_fragment = (header & !LAST_FRAGMENT) as usize;
        if arriving.left_in_fragment > self.largest_reply.saturating_sub(arriving.joined.len()) {
            self.out_of_step = true;
            return Err(Status::ERROR_IO);
        }
        Ok(())
    }
}

/// The record that carries a call, in one fragment.
fn record_of(transaction: u32, call: &RpcCall) -> Result<Vec<u8>, Status> {
    let mut message = XdrWriter::default();
    for word in [transaction, MESSAGE_CALL, RPC_VERSION, call.program, call.version, call.procedure, AUTH_NONE, 0, AUTH_NONE, 0] {
        message.u32(word);
    }
    message.0.extend_from_slice(call.arguments);
    let length = u32::try_from(message.0.len()).ok().filter(|length| length & LAST_FRAGMENT == 0).ok_or(Status::ERROR_IO)?;
    let mut record = (LAST_FRAGMENT | length).to_be_bytes().to_vec();
    record.append(&mut message.0);
    Ok(record)
}

/// A reply read up to its results, or `None` if the call was not accepted and done.
fn results_of(mut reply: XdrReader) -> Option<XdrReader> {
    let accepted = reply.u32()? == MESSAGE_REPLY && reply.u32()? == REPLY_ACCEPTED;
    if !accepted {
        return None;
    }
    let _verifier_flavor = reply.u32()?;
    reply.opaque()?;
    (reply.u32()? == ACCEPT_SUCCESS).then_some(reply)
}

/// What comes next into `buffer`, which may be only a part of it, or nothing yet.
fn receive(stream: &mut TcpStream, buffer: &mut [u8], deadline: Instant) -> Result<usize, Status> {
    stream.set_read_timeout(Some(time_left(deadline)?)).map_err(|_| Status::ERROR_IO)?;
    transferred(stream.read(buffer))
}

fn time_left(deadline: Instant) -> Result<Duration, Status> {
    let remaining = deadline.saturating_duration_since(Instant::now());
    if remaining.is_zero() { Err(Status::ERROR_TIMEOUT) } else { Ok(remaining) }
}

/// How many bytes a read or a write moved: none when it was only cut short, since the deadline decides.
fn transferred(outcome: std::io::Result<usize>) -> Result<usize, Status> {
    match outcome {
        Ok(0) => Err(Status::ERROR_CONNECTION_LOST),
        Ok(length) => Ok(length),
        Err(error) => match error.kind() {
            ErrorKind::Interrupted | ErrorKind::WouldBlock | ErrorKind::TimedOut => Ok(0),
            ErrorKind::ConnectionReset | ErrorKind::ConnectionAborted | ErrorKind::BrokenPipe => Err(Status::ERROR_CONNECTION_LOST),
            _ => Err(Status::ERROR_IO),
        },
    }
}

/// XDR encoding: big-endian words, variable-length data with its length first and padded to four bytes.
#[derive(Default)]
pub(crate) struct XdrWriter(pub(crate) Vec<u8>);

impl XdrWriter {
    pub(crate) fn u32(&mut self, value: u32) {
        self.0.extend_from_slice(&value.to_be_bytes());
    }

    pub(crate) fn bool(&mut self, value: bool) {
        self.u32(u32::from(value));
    }

    pub(crate) fn opaque(&mut self, data: &[u8]) {
        self.u32(u32::try_from(data.len()).unwrap_or(u32::MAX));
        self.0.extend_from_slice(data);
        self.0.resize(self.0.len() + padding(data.len()), 0);
    }
}

pub(crate) struct XdrReader {
    bytes: Vec<u8>,
    position: usize,
}

impl XdrReader {
    fn new(bytes: Vec<u8>) -> XdrReader {
        XdrReader { bytes, position: 0 }
    }

    pub(crate) fn u32(&mut self) -> Option<u32> {
        let word = self.bytes.get(self.position..self.position + 4)?;
        self.position += 4;
        Some(u32::from_be_bytes(word.try_into().ok()?))
    }

    pub(crate) fn opaque(&mut self) -> Option<&[u8]> {
        let length = self.u32()? as usize;
        let start = self.position;
        let end = start.checked_add(length)?;
        if end > self.bytes.len() {
            return None;
        }
        self.position = end + padding(length);
        Some(&self.bytes[start..end])
    }
}

fn padding(length: usize) -> usize {
    (4 - length % 4) % 4
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn variable_data_is_padded_to_four_bytes_and_read_back() {
        let mut writer = XdrWriter::default();
        writer.opaque(b"inst0");
        writer.u32(7);
        assert_eq!(writer.0.len(), 4 + 8 + 4);
        let mut reader = XdrReader::new(writer.0);
        assert_eq!(reader.opaque(), Some(&b"inst0"[..]));
        assert_eq!(reader.u32(), Some(7));
        assert_eq!(reader.u32(), None);
    }

    #[test]
    fn a_length_beyond_the_data_is_not_read() {
        let mut reader = XdrReader::new(vec![0, 0, 0, 9, b'a']);
        assert_eq!(reader.opaque(), None);
    }
}
