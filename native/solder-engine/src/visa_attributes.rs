//! A VISA session's attributes by the number of their property (core/compiler/nodes/instr-properties.ts), for the rows of
//! a Property Node that runs inside the module (DT-143). core/runtime/instrument-io.mjs answers the same for V8.

use std::time::Duration;

use solder_io::{AttributesChange, ResourceManager, SessionId, Status};

const TIMEOUT: u32 = 3;
const TERMINATION_CHARACTER: u32 = 4;
const TERMINATION_CHARACTER_ENABLED: u32 = 5;
const BAUD_RATE: u32 = 6;
const DATA_BITS: u32 = 7;
const PARITY: u32 = 8;
const STOP_BITS: u32 = 9;
const FLOW_CONTROL: u32 = 10;
const END_MODE_FOR_READS: u32 = 11;
const BYTES_AT_PORT: u32 = 12;

/// The attribute's value, with VISA's status: an attribute the session does not have is refused.
pub fn read(manager: &ResourceManager, session: SessionId, attribute: u32) -> (Status, usize) {
    if attribute == BYTES_AT_PORT {
        return match manager.bytes_at_port(session) {
            Ok(count) => (Status::SUCCESS, count),
            Err(status) => (status, 0),
        };
    }
    let attributes = match manager.attributes(session) {
        Ok(attributes) => attributes,
        Err(status) => return (status, 0),
    };
    let value = match attribute {
        TIMEOUT => Some(attributes.timeout.as_millis() as usize),
        TERMINATION_CHARACTER => Some(usize::from(attributes.termination_character)),
        TERMINATION_CHARACTER_ENABLED => Some(usize::from(attributes.termination_character_enabled)),
        _ => attributes.serial.and_then(|serial| match attribute {
            BAUD_RATE => Some(serial.line.baud_rate as usize),
            DATA_BITS => Some(usize::from(serial.line.data_bits)),
            PARITY => Some(serial.line.parity as usize),
            STOP_BITS => Some(serial.line.stop_bits as usize),
            FLOW_CONTROL => Some(usize::from(serial.line.flow_control.to_visa())),
            END_MODE_FOR_READS => Some(serial.end_mode_for_reads as usize),
            _ => None,
        }),
    };
    value.map_or((Status::ERROR_ATTRIBUTE_NOT_SUPPORTED, 0), |value| (Status::SUCCESS, value))
}

/// Writes the attribute and gives VISA's status.
pub fn write(manager: &ResourceManager, session: SessionId, attribute: u32, value: u32) -> Status {
    let none = AttributesChange::default();
    let change = match attribute {
        TIMEOUT => AttributesChange { timeout: Some(Duration::from_millis(u64::from(value))), ..none },
        // VISA's attribute is one byte wide.
        TERMINATION_CHARACTER => AttributesChange { termination_character: Some(value as u8), ..none },
        TERMINATION_CHARACTER_ENABLED => AttributesChange { termination_character_enabled: Some(value != 0), ..none },
        BAUD_RATE => AttributesChange { baud_rate: Some(value), ..none },
        DATA_BITS => AttributesChange { data_bits: Some(as_visa_u16(value)), ..none },
        PARITY => AttributesChange { parity: Some(as_visa_u16(value)), ..none },
        STOP_BITS => AttributesChange { stop_bits: Some(as_visa_u16(value)), ..none },
        FLOW_CONTROL => AttributesChange { flow_control: Some(as_visa_u16(value)), ..none },
        END_MODE_FOR_READS => AttributesChange { end_mode_for_reads: Some(as_visa_u16(value)), ..none },
        _ => return Status::ERROR_ATTRIBUTE_NOT_SUPPORTED,
    };
    manager.change_attributes(session, change)
}

/// VISA's 16-bit serial attributes: a larger value can be no valid one, and its low bits must not make it one.
fn as_visa_u16(value: u32) -> u16 {
    u16::try_from(value).unwrap_or(u16::MAX)
}
