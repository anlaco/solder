//! The threads of a Run's pool (DT-063 §1, §9): each makes its own instance of the module over the Run's memory and
//! stays in the module's scheduler until the Run is over. What only the coordinator may do, a question to the user, it
//! asks for after parking the clump.

use std::sync::mpsc::Sender;
use std::thread;

use wasmtime::{Caller, Error, Module, Val};

use super::{Command, RunControl};
use crate::{Host, Killed};

const BLOCKING: i32 = 1;
/// What a bridged import answers a clump it parked, or for the debugger, which this host does not have.
const NO_ANSWER_YET: i32 = 0;

/// The host of an instance of the Run: the names of the imports, by their index, and the way to the coordinator.
pub(super) struct PoolHost {
    names: Vec<String>,
    commands: Sender<Command>,
}

impl PoolHost {
    pub(super) fn new(module: &Module, commands: Sender<Command>) -> PoolHost {
        PoolHost { names: module.imports().map(|import| import.name().to_owned()).collect(), commands }
    }
}

impl Host for PoolHost {
    fn call_bridge(caller: &mut Caller<'_, Self>, index: usize, args: &[Val], results: &mut [Val]) -> Result<(), Error> {
        if caller.data().names[index] == "dialog_cancel" {
            let _ = caller.data().commands.send(Command::TakeBack { record: args[0].unwrap_i32() as u32 });
            return Ok(());
        }
        let about_a_file = match caller.data().names[index].as_str() {
            "dialog_request" => Some(false),
            "file_dialog_request" => Some(true),
            // The debugger's hooks: this host never sets the debug flag, so no clump calls them.
            _ => None,
        };
        if let Some(about_a_file) = about_a_file {
            let record = args[0].unwrap_i32() as u32;
            let clump = crate::completions::park(caller)?;
            // The coordinator outlives every thread of its pool.
            let _ = caller.data().commands.send(Command::Ask { clump, record, about_a_file });
        }
        results.iter_mut().for_each(|result| *result = Val::I32(NO_ANSWER_YET));
        Ok(())
    }
}

/// Starts thread `number` of the Run `run`; it tells the coordinator when it has ended.
pub(super) fn start(control: &RunControl, run: u32, number: u32) -> std::io::Result<()> {
    let control = control.clone();
    thread::Builder::new().name(format!("solder clumps {number}")).spawn(move || {
        let ended = run_clumps(&control, run, number).map_err(|error| failure_text(&error));
        let _ = control.commands.send(Command::ThreadEnded(ended));
    })?;
    Ok(())
}

fn run_clumps(control: &RunControl, run: u32, number: u32) -> Result<(), Error> {
    let host = PoolHost::new(&control.module, control.commands.clone());
    let (mut store, instance) = crate::instantiate(&control.module, run, host, &Killed::from_handle(control.killed.clone()))?;
    instance.get_typed_func::<(i32, i32), i32>(&mut store, "run_thread")?.call(&mut store, (number as i32, BLOCKING))?;
    Ok(())
}

/// What an error says: a trap in V8's words, so that a Run fails with the same text on every engine (DT-114 §6).
pub(super) fn failure_text(error: &Error) -> String {
    crate::v8_trap_text(error).map_or_else(|| format!("{error:?}"), |text| text.message.to_owned())
}
