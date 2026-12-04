//! The clocks of the module's `tiempo` imports, answered in Rust (DT-116 §10). The module's scheduler sets its
//! deadlines with `ahora` and the host arms its timer against its own clock, so these are the host's clock: the time
//! since the epoch less `clockOrigin`, or the virtual host's time in `virtualNow` while it is not NaN. The runtime
//! writes both cells as each Run starts (`core/runtime/run-clock.mjs`).

use std::sync::LazyLock;
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use wasmtime::{Error, SharedMemory};

/// `SCHEDULER + HEADER.clockOrigin` (`core/compiler/linear-memory.mjs`, `pool-scheduler.mjs`): what is taken from the
/// time since the epoch on the real clock.
const CLOCK_ORIGIN: usize = 144 + 104;
/// `SCHEDULER + HEADER.virtualNow`: the virtual host's time, or NaN on the real clock.
const VIRTUAL_NOW: usize = 144 + 112;

/// The epoch's time when the process first asked, and the monotonic instant it was: the real clock never goes back,
/// whatever is done to the system's clock while a Run waits.
static ANCHOR: LazyLock<(f64, Instant)> = LazyLock::new(|| {
    let since_epoch = SystemTime::now().duration_since(UNIX_EPOCH).map(|elapsed| elapsed.as_secs_f64() * 1000.0).unwrap_or(0.0);
    (since_epoch, Instant::now())
});

/// Milliseconds since the epoch, monotonic within the process.
fn epoch_milliseconds() -> f64 {
    let (anchor_ms, anchor_instant) = *ANCHOR;
    anchor_ms + anchor_instant.elapsed().as_secs_f64() * 1000.0
}

/// `tiempo.reloj_real`: the real clock in the host's milliseconds, which times a loop's budget; on a virtual host the
/// module times it with a clock of the Run's own instead (`budget_clock`, pool-scheduler.mjs, DT-124).
pub fn real_clock(memory: &SharedMemory) -> Result<f64, Error> {
    Ok(epoch_milliseconds() - read_f64(memory, CLOCK_ORIGIN)?)
}

/// `tiempo.ahora`: the host's time in milliseconds, virtual or real.
pub fn now(memory: &SharedMemory) -> Result<f64, Error> {
    let virtual_now = read_f64(memory, VIRTUAL_NOW)?;
    if virtual_now.is_nan() { real_clock(memory) } else { Ok(virtual_now) }
}

/// `tiempo.reloj`: Tick Count (ms), the host's time in whole milliseconds that wraps at 2³², as `Math.floor(t) >>> 0`.
pub fn millisecond_timer(memory: &SharedMemory) -> Result<i32, Error> {
    Ok(now(memory)?.floor() as i64 as u32 as i32)
}

fn read_f64(memory: &SharedMemory, address: usize) -> Result<f64, Error> {
    let cells = memory.data().get(address..address + 8).ok_or_else(|| Error::msg("a clock import reached past the end of the Run's memory"))?;
    // The runtime writes these cells before the Run's first clump and, on a virtual host, whenever its time changes,
    // always on the thread that runs the clumps: one thread, so no clump reads them half written.
    let bytes: [u8; 8] = std::array::from_fn(|index| unsafe { *cells[index].get() });
    Ok(f64::from_le_bytes(bytes))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_millisecond_timer_wraps_as_javascript_does() {
        let wrapped = |time: f64| time.floor() as i64 as u32 as i32;
        assert_eq!(wrapped(4_294_967_296.0 + 5.7), 5);
        assert_eq!(wrapped(-1.5), -2);
    }
}
