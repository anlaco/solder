//! VXI-11, the protocol behind VISA's `TCPIP::host::INSTR` resources (DT-084), over ONC RPC (`onc_rpc`). The
//! portmapper on port 111 says where the instrument's core channel listens; on it a link is created to a LAN device
//! name (`inst0`), and VISA Write and Read become `device_write` and `device_read` calls. Written from the VXI-11
//! specification (VXIbus Consortium, rev. 1.0), Solder's own code.

use std::time::{Duration, Instant};

use crate::onc_rpc::{RpcCall, RpcChannel, XdrWriter};
use crate::status::Status;

/// The portmapper's standard port; a test hands another (`ResourceManager::with_portmapper_port`).
pub const PORTMAPPER_PORT: u16 = 111;

const PORTMAPPER_PROGRAM: u32 = 100_000;
const PORTMAPPER_VERSION: u32 = 2;
const PORTMAPPER_GETPORT: u32 = 3;
const PROTOCOL_TCP: u32 = 6;

const CORE_PROGRAM: u32 = 0x0006_07AF;
const CORE_VERSION: u32 = 1;
const CREATE_LINK: u32 = 10;
const DEVICE_WRITE: u32 = 11;
const DEVICE_READ: u32 = 12;
const DESTROY_LINK: u32 = 23;

/// Device_Flags: the last chunk of a message (VISA's Send End Enable, on by default) and "stop at termChar".
const FLAG_END: u32 = 0x08;
const FLAG_TERMINATION_CHARACTER_SET: u32 = 0x80;
/// Device_ReadResp's reason bits: the termination character came, the message ended. The third, that the count was
/// reached (0x01), is seen in the data itself.
const REASON_TERMINATION_CHARACTER: u32 = 0x02;
const REASON_END: u32 = 0x04;

/// Device_ErrorCode values VISA has a code of its own for.
const DEVICE_ERROR_NONE: u32 = 0;
const DEVICE_ERROR_LOCKED: u32 = 11;
const DEVICE_ERROR_IO_TIMEOUT: u32 = 15;

/// The smallest maxRecvSize the specification lets a device announce; used if one announces less.
const SMALLEST_RECEIVE_SIZE: u32 = 1024;
/// How long past the io_timeout the reply of a call is waited for: the device answers a timeout itself.
const REPLY_MARGIN: Duration = Duration::from_millis(1000);
/// How long a Close waits for destroy_link before it lets the connection go.
const DESTROY_PATIENCE: Duration = Duration::from_millis(500);

/// A link to a LAN device, open until it is dropped.
pub(crate) struct Vxi11Link {
    core: RpcChannel,
    link_id: u32,
    largest_chunk: usize,
}

/// What a device_read loop ends with: the bytes and VISA's status.
pub(crate) struct LinkRead {
    pub data: Vec<u8>,
    pub status: Status,
}

/// What a device_write loop ends with: the bytes the device took and VISA's status.
pub(crate) struct LinkWrite {
    pub count: usize,
    pub status: Status,
}

impl Vxi11Link {
    /// Asks the portmapper on `host` for the core channel, and links to `device_name` on it. Any failure to
    /// reach the device is VI_ERROR_RSRC_NFOUND (unverified in LabVIEW: what NI-VISA gives for each cause).
    pub(crate) fn open(host: &str, device_name: &str, portmapper_port: u16, patience: Duration) -> Result<Vxi11Link, Status> {
        let core_port = core_channel_port(host, portmapper_port, patience).ok_or(Status::ERROR_RESOURCE_NOT_FOUND)?;
        let mut core = RpcChannel::connect(host, core_port, patience).ok_or(Status::ERROR_RESOURCE_NOT_FOUND)?;
        let mut parameters = XdrWriter::default();
        parameters.u32(0); // clientId: only echoed in device interrupts, which Solder does not ask for.
        parameters.bool(false); // lockDevice
        parameters.u32(0); // lock_timeout
        parameters.opaque(device_name.as_bytes());
        let mut reply = core.call(&core_call(CREATE_LINK, &parameters, 0), patience).map_err(|_| Status::ERROR_RESOURCE_NOT_FOUND)?;
        let error = reply.u32().ok_or(Status::ERROR_RESOURCE_NOT_FOUND)?;
        let link_id = reply.u32().ok_or(Status::ERROR_RESOURCE_NOT_FOUND)?;
        let _abort_port = reply.u32();
        let max_receive_size = reply.u32().unwrap_or(SMALLEST_RECEIVE_SIZE).max(SMALLEST_RECEIVE_SIZE);
        if error != DEVICE_ERROR_NONE {
            return Err(Status::ERROR_RESOURCE_NOT_FOUND);
        }
        Ok(Vxi11Link { core, link_id, largest_chunk: max_receive_size as usize })
    }

    /// VISA Write: the data in chunks the device takes, END on the last one, within `timeout`.
    pub(crate) fn write(&mut self, data: &[u8], timeout: Duration) -> LinkWrite {
        let deadline = Instant::now() + timeout;
        let mut sent = 0;
        loop {
            let chunk_end = (sent + self.largest_chunk).min(data.len());
            let last = chunk_end == data.len();
            let remaining = deadline.saturating_duration_since(Instant::now());
            let mut parameters = XdrWriter::default();
            parameters.u32(self.link_id);
            parameters.u32(milliseconds(remaining));
            parameters.u32(0); // lock_timeout
            parameters.u32(if last { FLAG_END } else { 0 });
            parameters.opaque(&data[sent..chunk_end]);
            let mut reply = match self.core.call(&core_call(DEVICE_WRITE, &parameters, 0), remaining + REPLY_MARGIN) {
                Ok(reply) => reply,
                Err(status) => return LinkWrite { count: sent, status },
            };
            let (Some(error), Some(size)) = (reply.u32(), reply.u32()) else {
                return LinkWrite { count: sent, status: Status::ERROR_IO };
            };
            sent += (size as usize).min(chunk_end - sent);
            if error != DEVICE_ERROR_NONE {
                return LinkWrite { count: sent, status: status_of_device_error(error) };
            }
            if sent == data.len() {
                return LinkWrite { count: sent, status: Status::SUCCESS };
            }
            if remaining.is_zero() {
                return LinkWrite { count: sent, status: Status::ERROR_TIMEOUT };
            }
        }
    }

    /// VISA Read: device_read until `count` bytes, the end of the message, the termination character when
    /// `stop_at` holds one, or `timeout`. END gives VI_SUCCESS, the termination character
    /// VI_SUCCESS_TERM_CHAR and the count VI_SUCCESS_MAX_COUNT, VISA's codes for each (unverified in LabVIEW).
    pub(crate) fn read(&mut self, count: usize, stop_at: Option<u8>, timeout: Duration) -> LinkRead {
        let deadline = Instant::now() + timeout;
        let mut data = Vec::new();
        while data.len() < count {
            let wanted = count - data.len();
            let remaining = deadline.saturating_duration_since(Instant::now());
            let mut parameters = XdrWriter::default();
            parameters.u32(self.link_id);
            parameters.u32(u32::try_from(wanted).unwrap_or(u32::MAX));
            parameters.u32(milliseconds(remaining));
            parameters.u32(0); // lock_timeout
            parameters.u32(if stop_at.is_some() { FLAG_TERMINATION_CHARACTER_SET } else { 0 });
            parameters.u32(u32::from(stop_at.unwrap_or(0)));
            let mut reply = match self.core.call(&core_call(DEVICE_READ, &parameters, wanted), remaining + REPLY_MARGIN) {
                Ok(reply) => reply,
                Err(status) => return LinkRead { data, status },
            };
            let (Some(error), Some(reason), Some(received)) = (reply.u32(), reply.u32(), reply.opaque()) else {
                return LinkRead { data, status: Status::ERROR_IO };
            };
            data.extend_from_slice(&received[..received.len().min(wanted)]);
            if received.len() > wanted {
                return LinkRead { data, status: Status::ERROR_IO };
            }
            if error != DEVICE_ERROR_NONE {
                return LinkRead { data, status: status_of_device_error(error) };
            }
            if reason & REASON_END != 0 {
                return LinkRead { data, status: Status::SUCCESS };
            }
            if reason & REASON_TERMINATION_CHARACTER != 0 {
                return LinkRead { data, status: Status::SUCCESS_TERM_CHAR };
            }
            // Whatever reason the device gives: one that keeps saying "the count was reached" with less than it must not
            // hold the Read past its timeout.
            if data.len() < count && remaining.is_zero() {
                return LinkRead { data, status: Status::ERROR_TIMEOUT };
            }
        }
        LinkRead { data, status: Status::SUCCESS_MAX_COUNT }
    }
}

impl Drop for Vxi11Link {
    fn drop(&mut self) {
        let mut parameters = XdrWriter::default();
        parameters.u32(self.link_id);
        // The connection closes anyway; a device that does not answer keeps nothing of ours.
        let _ = self.core.call(&core_call(DESTROY_LINK, &parameters, 0), DESTROY_PATIENCE);
    }
}

/// A call on the core channel, whose results bring up to `most_data` bytes of data.
fn core_call(procedure: u32, parameters: &XdrWriter, most_data: usize) -> RpcCall<'_> {
    RpcCall { program: CORE_PROGRAM, version: CORE_VERSION, procedure, arguments: &parameters.0, most_data }
}

fn status_of_device_error(error: u32) -> Status {
    match error {
        DEVICE_ERROR_IO_TIMEOUT => Status::ERROR_TIMEOUT,
        DEVICE_ERROR_LOCKED => Status::ERROR_RESOURCE_LOCKED,
        _ => Status::ERROR_IO,
    }
}

fn milliseconds(duration: Duration) -> u32 {
    u32::try_from(duration.as_millis()).unwrap_or(u32::MAX)
}

/// The core channel's port, as the portmapper on `host` gives it.
fn core_channel_port(host: &str, portmapper_port: u16, patience: Duration) -> Option<u16> {
    let mut portmapper = RpcChannel::connect(host, portmapper_port, patience)?;
    let mut parameters = XdrWriter::default();
    parameters.u32(CORE_PROGRAM);
    parameters.u32(CORE_VERSION);
    parameters.u32(PROTOCOL_TCP);
    parameters.u32(0);
    let call = RpcCall { program: PORTMAPPER_PROGRAM, version: PORTMAPPER_VERSION, procedure: PORTMAPPER_GETPORT, arguments: &parameters.0, most_data: 0 };
    let mut reply = portmapper.call(&call, patience).ok()?;
    let port = u16::try_from(reply.u32()?).ok()?;
    (port != 0).then_some(port)
}
