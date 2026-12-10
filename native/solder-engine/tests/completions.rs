//! The queue of finished operations (DT-128 §2), exercised by a test operation over a small module that has the three
//! exports of the scheduler the queue calls: `park_external` counts the clumps parked and gives each its number,
//! `wake_external` writes down, for each clump, the thread, the answer and what its outputs held when it was woken, and
//! `redimensionar` gives every block one fixed place. The import runs on one thread's instance and the drain on
//! another's, over one shared memory, as on a pool.
//!
//! The waits on channels are only guards against a test that hangs: no result depends on how long anything took.

use std::sync::mpsc::{channel, Receiver, Sender};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use solder_engine::completions::{self, Completion, Output};
use wasmtime::{Caller, Instance, Linker, Module, SharedMemory, Store};

/// Where the module keeps a block's bytes, and where it writes down what each woken clump saw.
const BLOCK_ADDRESS: u32 = 256;
const OUTPUT_ADDRESS: u32 = 64;
const BLOCK_CELL: u32 = 128;
const WOKEN_RECORDS: u32 = 1024;
const WOKEN_RECORD_BYTES: u32 = 16;
/// The thread whose deque the coordinator wakes clumps on.
const COORDINATOR: i32 = 3;
/// An epoch deadline these tests never reach.
const NO_EPOCH_DEADLINE: u64 = 1 << 40;
/// How long a guard waits before calling the test hung.
const HANG_GUARD: Duration = Duration::from_secs(60);

const MODULE: &str = r#"
(module
  (import "env" "memory" (memory 1 1 shared))
  (import "prueba" "wait" (func $wait (param i32) (result i32)))
  (global $parked (mut i32) (i32.const 0))
  (func (export "park_external") (result i32)
    (global.set $parked (i32.add (global.get $parked) (i32.const 1)))
    (global.get $parked))
  (func (export "wake_external") (param $thread i32) (param $clump i32) (param $answer i32)
    (local $record i32)
    (local.set $record (i32.add (i32.const 1024) (i32.mul (local.get $clump) (i32.const 16))))
    (i32.store (local.get $record) (local.get $thread))
    (i32.store offset=4 (local.get $record) (local.get $answer))
    (i32.store offset=8 (local.get $record) (i32.load (i32.const 64)))
    (i32.store offset=12 (local.get $record) (i32.load (i32.load (i32.const 128)))))
  (func (export "redimensionar") (param $cell i32) (param $bytes i32) (result i32)
    (i32.store (local.get $cell) (i32.const 256))
    (i32.const 256))
  (func (export "call_wait") (param $which i32) (result i32) (call $wait (local.get $which)))
  (func (export "parked") (result i32) (global.get $parked)))
"#;

type Operation = Box<dyn FnOnce() -> Completion + Send>;

/// One Run of the test module: its memory's id, and the operations its import starts, by the number it is called with.
struct TestRun {
    id: u32,
    memory: SharedMemory,
    module: Module,
    operations: Arc<Mutex<Vec<Option<Operation>>>>,
    notified: Receiver<()>,
}

impl TestRun {
    fn new(operations: Vec<Operation>) -> Self {
        let id = solder_engine::new_memory(1, 1).expect("a memory of one page");
        let memory = solder_engine::memory(id).expect("the memory just made");
        let module = Module::new(solder_engine::engine(), wat::parse_str(MODULE).expect("the test module")).expect("it compiles");
        let (tell, notified) = channel();
        let tell = Mutex::new(tell);
        completions::open_queue(id, Arc::new(move || tell.lock().unwrap().send(()).unwrap_or(())));
        Self { id, memory, module, operations: Arc::new(Mutex::new(operations.into_iter().map(Some).collect())), notified }
    }

    /// An instance in a store of its own, its import starting this Run's operations.
    fn instantiate(&self) -> (Store<()>, Instance) {
        let mut store = Store::new(solder_engine::engine(), ());
        // The engine checks epochs for the abort of last resort (DT-114 §5); nothing here kills a Run.
        store.set_epoch_deadline(NO_EPOCH_DEADLINE);
        let mut linker = Linker::new(solder_engine::engine());
        linker.define(&store, "env", "memory", self.memory.clone()).unwrap();
        let (run, operations) = (self.id, self.operations.clone());
        linker
            .func_wrap("prueba", "wait", move |mut caller: Caller<'_, ()>, which: i32| {
                let operation = operations.lock().unwrap()[which as usize].take().expect("each operation starts once");
                completions::start_external(&mut caller, run, operation)?;
                Ok(0)
            })
            .unwrap();
        let instance = linker.instantiate(&mut store, &self.module).unwrap();
        (store, instance)
    }

    /// Calls the import with `which` on a thread of its own, as a thread of the pool would, and answers how many clumps
    /// its instance had parked when the import returned.
    fn start_on_a_thread(&self, which: i32) -> i32 {
        let store_and_instance = self.instantiate();
        let (tell_parked, parked) = channel();
        std::thread::spawn(move || {
            let (mut store, instance) = store_and_instance;
            instance.get_typed_func::<i32, i32>(&mut store, "call_wait").unwrap().call(&mut store, which).unwrap();
            let parked = instance.get_typed_func::<(), i32>(&mut store, "parked").unwrap().call(&mut store, ()).unwrap();
            tell_parked.send(parked).unwrap();
        });
        parked.recv_timeout(HANG_GUARD).expect("the import returned while its operation still waits")
    }

    fn wait_for_notice(&self) {
        self.notified.recv_timeout(HANG_GUARD).expect("the driver was told of a finished operation");
    }

    fn word(&self, address: u32) -> u32 {
        let cells = &self.memory.data()[address as usize..address as usize + 4];
        u32::from_le_bytes(std::array::from_fn(|index| unsafe { *cells[index].get() }))
    }

    /// What clump `clump` saw when it was woken: thread, answer, the word at the output address, the block's count.
    fn woken(&self, clump: u32) -> [u32; 4] {
        let record = WOKEN_RECORDS + clump * WOKEN_RECORD_BYTES;
        std::array::from_fn(|field| self.word(record + 4 * field as u32))
    }
}

impl Drop for TestRun {
    fn drop(&mut self) {
        completions::close_queue(self.id);
        solder_engine::forget_memory(self.id);
    }
}

/// An operation that waits until `gate` opens (or its sender is dropped), then gives `completion`.
fn gated(gate: Receiver<()>, completion: Completion) -> Operation {
    Box::new(move || {
        let _ = gate.recv();
        completion
    })
}

fn gate() -> (Sender<()>, Receiver<()>) {
    channel()
}

#[test]
fn the_import_returns_while_its_operation_waits_and_the_outputs_are_written_before_the_clump_wakes() {
    let (open, closed) = gate();
    let completion = Completion {
        answer: 42,
        outputs: vec![Output::Bytes { address: OUTPUT_ADDRESS, bytes: 0xABCD_1234u32.to_le_bytes().to_vec() }, Output::Block { cell: BLOCK_CELL, bytes: b"hello".to_vec() }],
    };
    let run = TestRun::new(vec![gated(closed, completion)]);
    let (mut coordinator, instance) = run.instantiate();
    assert_eq!(run.start_on_a_thread(0), 1, "the import parked its clump");
    assert_eq!(completions::drain(&mut coordinator, &instance, COORDINATOR, run.id).unwrap(), 0, "nothing has finished");
    assert_eq!(run.woken(1), [0; 4], "the clump is not woken before its operation ends");
    open.send(()).unwrap();
    run.wait_for_notice();
    assert_eq!(completions::drain(&mut coordinator, &instance, COORDINATOR, run.id).unwrap(), 1);
    assert_eq!(run.woken(1), [COORDINATOR as u32, 42, 0xABCD_1234, 5], "woken on the coordinator's deque, after its outputs");
    assert_eq!(&run.memory.data()[BLOCK_ADDRESS as usize + 4..BLOCK_ADDRESS as usize + 9].iter().map(|cell| unsafe { *cell.get() }).collect::<Vec<_>>(), b"hello");
}

#[test]
fn an_operation_that_never_ends_holds_back_no_other() {
    let (never, never_opens) = gate();
    let (open, closed) = gate();
    let run = TestRun::new(vec![gated(never_opens, Completion::default()), gated(closed, Completion { answer: 7, outputs: vec![] })]);
    let (mut coordinator, instance) = run.instantiate();
    assert_eq!(run.start_on_a_thread(0), 1);
    assert_eq!(run.start_on_a_thread(1), 1, "each thread's instance parks its own clump");
    open.send(()).unwrap();
    run.wait_for_notice();
    assert_eq!(completions::drain(&mut coordinator, &instance, COORDINATOR, run.id).unwrap(), 1);
    assert_eq!(run.woken(1)[1], 7, "the second operation finished while the first still waits");
    drop(never);
}

#[test]
fn a_run_that_ended_drops_what_finishes() {
    let run = TestRun::new(vec![Box::new(|| Completion { answer: 9, outputs: vec![] })]);
    let (mut coordinator, instance) = run.instantiate();
    run.start_on_a_thread(0);
    run.wait_for_notice();
    completions::close_queue(run.id);
    assert_eq!(completions::drain(&mut coordinator, &instance, COORDINATOR, run.id).unwrap(), 0);
    assert_eq!(run.woken(1), [0; 4]);
}

#[test]
fn an_operation_that_panics_fails_the_drain_instead_of_leaving_its_clump_parked() {
    let run = TestRun::new(vec![Box::new(|| panic!("the instrument's driver broke"))]);
    let (mut coordinator, instance) = run.instantiate();
    run.start_on_a_thread(0);
    run.wait_for_notice();
    let error = completions::drain(&mut coordinator, &instance, COORDINATOR, run.id).unwrap_err();
    assert!(error.to_string().contains("the instrument's driver broke"), "{error}");
}

#[test]
fn a_run_whose_driver_opened_no_queue_fails_the_import_instead_of_parking_for_ever() {
    let run = TestRun::new(vec![Box::new(Completion::default)]);
    completions::close_queue(run.id);
    let (mut store, instance) = run.instantiate();
    let error = instance.get_typed_func::<i32, i32>(&mut store, "call_wait").unwrap().call(&mut store, 0).unwrap_err();
    assert!(format!("{error:?}").contains("drains no finished operations"), "{error:?}");
    let parked = instance.get_typed_func::<(), i32>(&mut store, "parked").unwrap().call(&mut store, ()).unwrap();
    assert_eq!(parked, 0, "no clump was parked");
}
