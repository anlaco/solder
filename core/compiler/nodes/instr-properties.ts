// The properties of a VISA session (class Instr, DT-072 §5) by number: the runtime library runs a Property Node's rows
// by them (native/solder-library/src/instr_property_node.rs), and a host answers those that are attributes of the
// session (core/runtime/instrument-io.mjs, native/solder-engine/src/native_visa.rs).

export const INSTR_PROPERTIES: Readonly<Record<string, number>> = Object.freeze({
  // The module answers these two from the resource name.
  "General Settings:Resource Name": 1,
  "General Settings:Resource Class": 2,
  "General Settings:Timeout Value": 3,
  "Message Based Settings:Termination Character": 4,
  "Message Based Settings:Termination Character Enable": 5,
  "Serial Settings:Baud Rate": 6,
  "Serial Settings:Data Bits": 7,
  "Serial Settings:Parity": 8,
  "Serial Settings:Stop Bits": 9,
  "Serial Settings:Flow Control": 10,
  "Serial Settings:End Mode for Reads": 11,
  "Serial Settings:Number of Bytes at Serial Port": 12,
});
