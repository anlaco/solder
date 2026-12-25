//! Time stamps and dates (DT-097, DT-158), as LabVIEW 2026 Q3 has them (labview-captures/reports/2026-11-16-time-stamp.md, 2026-12-25-time-and-compare.md §2): the exact arithmetic of a time
//! stamp, a date taken apart and put together, and its texts.

pub mod civil;
#[cfg(target_arch = "wasm32")]
pub mod host;
pub mod stamp;
pub mod texts;
