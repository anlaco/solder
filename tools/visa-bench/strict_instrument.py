#!/usr/bin/env python3
"""A strict SCPI instrument, to check a VISA client against a peer that Solder did not write (issue #23).

It behaves like a real signal generator in the two ways that matter:
- TCPIP::host::5025::SOCKET: a command runs only when its line feed arrives; anything before it waits.
- TCPIP::host::inst0::INSTR (VXI-11, served by coburnw/python-vxi11-server): a command runs when the
  device_write that ends it carries the END flag, or ends in a line feed (IEEE 488.2's message terminators).

Every byte and every VXI-11 call is logged with repr(), so what each client really sent is visible.
Answers end in a line feed, as real instruments' do.
"""

import logging
import os
import socket
import sys
import threading
import time

# The third-party VXI-11 server is cloned beside this file by deploy.sh; it is never part of Solder's repository.
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "python-vxi11-server"))
import vxi11_server as vxi11_server_library  # noqa: E402
from vxi11_server import vxi11 as vxi11_protocol  # noqa: E402

IDENTITY = b"Solder Lab,Strict Instrument,0001,1.0\n"
# The raw socket port of most LAN instruments (Keysight, R&S, Tektronix).
SOCKET_PORT = 5025
RECEIVE_CHUNK_BYTES = 4096
# A real instrument with nothing to answer lets a read time out; this caps how long the bench sleeps for it.
LONGEST_READ_WAIT_MS = 10_000

log = logging.getLogger("strict-instrument")


def reply_to(command: bytes) -> bytes | None:
    """The reply to one complete command, or None for a command that has no reply."""
    text = command.strip().decode("latin-1")
    if text.upper() == "*IDN?":
        return IDENTITY
    if text.endswith("?"):
        # SCPI's error for a header the instrument does not know (SCPI 1999, -113).
        return b'-113,"Undefined header"\n'
    return None


# ---- raw socket ------------------------------------------------------------------------------

def serve_socket_client(connection: socket.socket, peer) -> None:
    log.info("SOCKET %s connected", peer)
    pending = b""
    with connection:
        while True:
            chunk = connection.recv(RECEIVE_CHUNK_BYTES)
            if not chunk:
                log.info("SOCKET %s closed (left unterminated: %r)", peer, pending)
                return
            log.info("SOCKET %s received %r", peer, chunk)
            pending += chunk
            while b"\n" in pending:
                command, pending = pending.split(b"\n", 1)
                reply = reply_to(command)
                log.info("SOCKET %s command %r -> %r", peer, command, reply)
                if reply:
                    connection.sendall(reply)
            if pending:
                log.info("SOCKET %s waiting for a line feed after %r", peer, pending)


def serve_socket() -> None:
    server = socket.create_server(("0.0.0.0", SOCKET_PORT), reuse_port=True)
    log.info("SOCKET listening on %d", SOCKET_PORT)
    while True:
        connection, peer = server.accept()
        threading.Thread(target=serve_socket_client, args=(connection, peer), daemon=True).start()


# ---- VXI-11 ----------------------------------------------------------------------------------

class StrictDevice(vxi11_server_library.InstrumentDevice):
    """The instrument's inst0 device: logs each call and answers as reply_to() says."""

    def device_init(self):
        self.pending_command = b""
        self.pending_output = b""

    def device_write(self, opaque_data, flags, io_timeout):
        ends_message = bool(flags & vxi11_protocol.OP_FLAG_END)
        log.info("VXI11 %s device_write %r flags=%#x END=%s io_timeout=%d",
                 self.name(), opaque_data, flags, ends_message, io_timeout)
        self.pending_command += opaque_data
        if ends_message or self.pending_command.endswith(b"\n"):
            command, self.pending_command = self.pending_command, b""
            reply = reply_to(command)
            log.info("VXI11 %s command %r -> %r", self.name(), command, reply)
            if reply:
                self.pending_output += reply
        else:
            log.info("VXI11 %s waiting for END after %r", self.name(), self.pending_command)
        return vxi11_protocol.ERR_NO_ERROR

    def device_read(self, request_size, term_char, flags, io_timeout):
        log.info("VXI11 %s device_read request_size=%d term_char=%d flags=%#x io_timeout=%d",
                 self.name(), request_size, term_char, flags, io_timeout)
        if not self.pending_output:
            time.sleep(min(io_timeout, LONGEST_READ_WAIT_MS) / 1000)
            log.info("VXI11 %s device_read -> timeout", self.name())
            return vxi11_protocol.ERR_IO_TIMEOUT, 0, b""
        data = self.pending_output[:request_size]
        self.pending_output = self.pending_output[request_size:]
        reason = vxi11_protocol.RX_REQCNT if self.pending_output else vxi11_protocol.RX_END
        log.info("VXI11 %s device_read -> %r reason=%d", self.name(), data, reason)
        return vxi11_protocol.ERR_NO_ERROR, reason, data


def serve_vxi11() -> None:
    server = vxi11_server_library.InstrumentServer(StrictDevice)
    server.listen()
    log.info("VXI11 listening (inst0)")


if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s.%(msecs)03d %(message)s", datefmt="%H:%M:%S")
    for library_logger in ("vxi11_server", "vxi11_server.instrument_server", "vxi11_server.rpc"):
        logging.getLogger(library_logger).setLevel(logging.WARNING)
    threading.Thread(target=serve_socket, daemon=True).start()
    serve_vxi11()
    while True:
        time.sleep(1)
