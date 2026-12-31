//! The program of the library host (DT-134, DT-145 §3): Solder starts it at the first call to a library of another maker.

// A console would open beside the application's window.
#![cfg_attr(windows, windows_subsystem = "windows")]

use std::process::ExitCode;

fn main() -> ExitCode {
    match solder_library_host::server::serve() {
        Ok(()) => ExitCode::SUCCESS,
        Err(problem) => {
            eprintln!("The library host stops: {problem}.");
            ExitCode::FAILURE
        }
    }
}
