//! VISA's completion and error codes, with the values of the VISA standard (`visa.h`): zero is
//! success, a positive code is a warning that still delivers its data, a negative one is an error.

/// The outcome of one VISA operation, as LabVIEW shows it in the error cluster's code.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Status(pub i32);

impl Status {
    pub const SUCCESS: Status = Status(0);
    /// Read stopped at the termination character (measured: 1073676293).
    pub const SUCCESS_TERM_CHAR: Status = Status(0x3FFF_0005);
    /// Read stopped because it got the byte count asked for (measured: 1073676294).
    pub const SUCCESS_MAX_COUNT: Status = Status(0x3FFF_0006);
    /// Close of a session that is not open (measured: 1073676418, VI_WARN_NULL_OBJECT).
    pub const WARNING_NULL_OBJECT: Status = Status(0x3FFF_0082);
    /// The session handed in is not open (measured: -1073807346).
    pub const ERROR_INVALID_OBJECT: Status = Status(0xBFFF_000E_u32 as i32);
    /// Nothing answers at the resource, or the string is not one (measured: -1073807343, a socket with nothing
    /// listening, and `COM1`, `ASRL1` or `ASRL::INSTR` with no port).
    pub const ERROR_RESOURCE_NOT_FOUND: Status = Status(0xBFFF_0011_u32 as i32);
    /// Another session holds a lock on the device (VI_ERROR_RSRC_LOCKED; unverified in LabVIEW).
    pub const ERROR_RESOURCE_LOCKED: Status = Status(0xBFFF_000F_u32 as i32);
    /// The session's transport has no such attribute (measured: -1073807331, Baud Rate on a TCP socket).
    pub const ERROR_ATTRIBUTE_NOT_SUPPORTED: Status = Status(0xBFFF_001D_u32 as i32);
    /// The attribute does not take that value (measured: -1073807330, a baud rate of 0 or 3 data bits).
    pub const ERROR_ATTRIBUTE_STATE_NOT_SUPPORTED: Status = Status(0xBFFF_001E_u32 as i32);
    /// The operation did not finish within the session's timeout (measured: -1073807339).
    pub const ERROR_TIMEOUT: Status = Status(0xBFFF_0015_u32 as i32);
    /// The transport failed in a way VISA has no closer code for (unverified in LabVIEW).
    pub const ERROR_IO: Status = Status(0xBFFF_003E_u32 as i32);
    /// The instrument closed the connection (unverified in LabVIEW).
    pub const ERROR_CONNECTION_LOST: Status = Status(0xBFFF_00A6_u32 as i32);

    pub fn is_error(self) -> bool {
        self.0 < 0
    }
}
