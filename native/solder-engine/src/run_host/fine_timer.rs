//! The system timer's resolution while a Run goes on. Windows wakes a sleeping thread at its timer's next tick, 15.6 ms
//! apart unless a process asks for finer ones: a loop that waits 5 ms turned 65 times a second instead of 200 (measured,
//! DT-145). Linux needs nothing.

/// Asks for ticks of a millisecond for as long as it lives.
pub(super) struct FineTimer;

#[cfg(windows)]
mod system {
    /// The finest the multimedia timer gives, and LabVIEW's own unit of time.
    const PERIOD_MS: u32 = 1;

    #[link(name = "winmm")]
    unsafe extern "system" {
        fn timeBeginPeriod(period_ms: u32) -> u32;
        fn timeEndPeriod(period_ms: u32) -> u32;
    }

    pub fn begin() {
        unsafe { timeBeginPeriod(PERIOD_MS) };
    }
    pub fn end() {
        unsafe { timeEndPeriod(PERIOD_MS) };
    }
}

#[cfg(not(windows))]
mod system {
    pub fn begin() {}
    pub fn end() {}
}

impl FineTimer {
    pub(super) fn new() -> FineTimer {
        system::begin();
        FineTimer
    }
}

impl Drop for FineTimer {
    fn drop(&mut self) {
        system::end();
    }
}
