//! What the Run and the screen of a built application say to each other (DT-145 §3), in messages whose form the library
//! host uses too (native/solder-library-host/src/protocol.rs). The Run starts the screen and holds its pipes, so nobody
//! else can be at the other end and there is no name or port to connect to.
//!
//! A message is its length (4 bytes, little-endian, of what follows), its kind (1 byte) and its body. The bodies are
//! data, never HTML: the blocks of the module's outbox and inbox as they are (DT-126 §6, DT-127 §5), or JSON. A kind the
//! reader does not know is skipped by its length, so that a newer end can say more to an older one.

use std::io::{self, Read, Write};

/// The protocol's version, which each end says first. It is raised when a message changes its meaning or its form, never
/// when one is added.
pub const PROTOCOL_VERSION: u32 = 1;

/// What the Run says to the screen.
pub mod to_screen {
    /// JSON: `{ "protocol": n }`.
    pub const HELLO: u8 = 1;
    /// What changed on the panel, or all of it: a block of the outbox. It answers one [`super::to_run::WANT`].
    pub const PANEL: u8 = 2;
    /// JSON: a question to the user, with its `question` number.
    pub const QUESTION: u8 = 3;
    /// JSON: the Run has ended, and how.
    pub const ENDED: u8 = 4;
    /// The user asked the window to close, which the window's own process tells its page: the Run never says it. The page
    /// asks the Run with a [`super::to_run::WRITE`].
    pub const CLOSE_ASKED: u8 = 5;
    /// JSON: `{ "question": n }`, one the Run takes back (DT-189): its dialog closes and nobody waits for its answer.
    pub const QUESTION_CLOSED: u8 = 6;
}

/// What the screen says to the Run.
pub mod to_run {
    /// JSON: `{ "protocol": n }`.
    pub const HELLO: u8 = 1;
    /// The screen is ready for more of the panel: one byte, 1 for all of it and 0 for what changes.
    pub const WANT: u8 = 2;
    /// What the user did to the controls: a block of the inbox.
    pub const WRITE: u8 = 3;
    /// JSON: the answer to a question, with its number.
    pub const ANSWER: u8 = 4;
    /// The user closed the window.
    pub const CLOSED: u8 = 5;
    /// The user pressed Abort.
    pub const ABORT: u8 = 6;
    /// Text: the window cannot open, and why. It is the last thing it says.
    pub const CANNOT_OPEN: u8 = 7;
}

const LENGTH_BYTES: usize = 4;
const KIND_BYTES: usize = 1;

/// A message: its kind and its body.
#[derive(Debug, Clone, PartialEq)]
pub struct Message {
    pub kind: u8,
    pub body: Vec<u8>,
}

impl Message {
    pub fn new(kind: u8, body: impl Into<Vec<u8>>) -> Message {
        Message { kind, body: body.into() }
    }

    pub fn write_to(&self, writer: &mut impl Write) -> io::Result<()> {
        let length = u32::try_from(self.body.len() + KIND_BYTES).map_err(|_| io::Error::new(io::ErrorKind::InvalidInput, "a message of more than 4 GB"))?;
        let mut bytes = Vec::with_capacity(LENGTH_BYTES + KIND_BYTES + self.body.len());
        bytes.extend(length.to_le_bytes());
        bytes.push(self.kind);
        bytes.extend(&self.body);
        writer.write_all(&bytes)?;
        writer.flush()
    }

    /// The next message, or `None` when the other end closed the pipe between two. One longer than `most_bytes`, or with no
    /// kind, is an error, and nothing after it can be read.
    pub fn read_from(reader: &mut impl Read, most_bytes: usize) -> io::Result<Option<Message>> {
        let mut length = [0; LENGTH_BYTES];
        let mut read = 0;
        while read < LENGTH_BYTES {
            match reader.read(&mut length[read..])? {
                0 if read == 0 => return Ok(None),
                0 => return Err(io::ErrorKind::UnexpectedEof.into()),
                count => read += count,
            }
        }
        let length = u32::from_le_bytes(length) as usize;
        if length < KIND_BYTES || length > most_bytes {
            return Err(io::Error::new(io::ErrorKind::InvalidData, format!("a message of {length} bytes")));
        }
        let mut bytes = vec![0; length];
        reader.read_exact(&mut bytes)?;
        let body = bytes.split_off(KIND_BYTES);
        Ok(Some(Message { kind: bytes[0], body }))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn bytes_of(messages: &[Message]) -> Vec<u8> {
        let mut bytes = Vec::new();
        messages.iter().for_each(|message| message.write_to(&mut bytes).unwrap());
        bytes
    }

    #[test]
    fn messages_come_out_as_they_went_in_one_after_another() {
        let messages = [Message::new(to_screen::PANEL, vec![1, 2, 3]), Message::new(to_run::CLOSED, [])];
        let mut reader = &bytes_of(&messages)[..];
        assert_eq!(Message::read_from(&mut reader, 100).unwrap().as_ref(), Some(&messages[0]));
        assert_eq!(Message::read_from(&mut reader, 100).unwrap().as_ref(), Some(&messages[1]));
        assert_eq!(Message::read_from(&mut reader, 100).unwrap(), None);
    }

    #[test]
    fn a_message_cut_too_long_or_without_a_kind_is_an_error_and_never_a_message() {
        let whole = bytes_of(&[Message::new(1, vec![7; 10])]);
        for cut in 1..whole.len() {
            assert!(Message::read_from(&mut &whole[..cut], 100).is_err(), "cut at {cut}");
        }
        assert!(Message::read_from(&mut &whole[..], 10).is_err());
        assert!(Message::read_from(&mut &u32::MAX.to_le_bytes()[..], 100).is_err());
        assert!(Message::read_from(&mut &0u32.to_le_bytes()[..], 100).is_err());
    }
}
