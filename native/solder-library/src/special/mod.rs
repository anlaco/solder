//! The mathematics of the special functions (DT-153) that xsf (../../xsf/) does not have, or has with fewer digits.

pub mod confluent;
pub mod discrete;
mod double_double;
#[cfg(target_arch = "wasm32")]
mod support;
