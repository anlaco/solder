//! Other makers' libraries in a process of their own (DT-134, amendments of 2026-12-18 and 2026-12-21; DT-145 §3), so that
//! one that faults or hangs costs its call and not the Run. This library is both ends: [`client`] is the Run's process,
//! which starts the host at the first call, and [`server`] is the host, the program of `main.rs`.
//!
//! The call travels as the module encoded it (native/solder-io/src/library_request.rs) and so does its answer: neither the
//! client nor the connection knows what is in them.

pub mod client;
mod host_process;
mod protocol;
pub mod server;
mod transport;

pub use client::{HostSettings, call, end_run, use_host};
