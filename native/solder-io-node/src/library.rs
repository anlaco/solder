//! The Call Library Function Node for Node (DT-080, DT-144): `libraryRequest` takes a call's message and answers a
//! promise of the answer's, made by the same executor as wasmtime's (native/solder-io/src/library_request.rs). The call
//! is made on libuv's pool, or on the library UI thread.

use std::path::PathBuf;

use napi::bindgen_prelude::{AsyncTask, Buffer};
use napi::{Env, Task};
use napi_derive::napi;
use solder_io::{LibraryRequest, default_library_caller};
use solder_library_host::{HostSettings, client as library_host};

pub struct LibraryRequestTask {
    /// Taken when the task runs, once.
    request: Option<LibraryRequest>,
}

impl Task for LibraryRequestTask {
    type Output = Vec<u8>;
    type JsValue = Buffer;

    fn compute(&mut self) -> napi::Result<Vec<u8>> {
        let request = self.request.take().ok_or_else(|| napi::Error::from_reason("a library request is made once"))?;
        crate::answer_of(|| request.answer())
    }

    fn resolve(&mut self, _env: Env, answer: Vec<u8>) -> napi::Result<Buffer> {
        Ok(answer.into())
    }
}

/// Makes the library call of `message` and answers its message.
#[napi]
pub fn library_request(message: Buffer) -> napi::Result<AsyncTask<LibraryRequestTask>> {
    let request = LibraryRequest::decode(&message).map_err(napi::Error::from_reason)?;
    Ok(AsyncTask::new(LibraryRequestTask { request: Some(request) }))
}

/// The folders where a library named with no folder is looked for first: the add-ons' `resource/` (DT-087, amendment of
/// 2026-11-13 §8). They are the process', for every Run on either engine.
#[napi]
pub fn set_library_folders(folders: Vec<String>) {
    let folders: Vec<PathBuf> = folders.into_iter().map(Into::into).collect();
    library_host::set_library_folders(folders.clone());
    default_library_caller().set_folders(folders);
}

/// Has the engine's Runs make their library calls in the library host, the program at `program`, instead of in this
/// process (DT-134, DT-145 §3); its libraries find LabVIEW's memory functions in the bridge at `memory_bridge`.
#[napi]
pub fn use_library_host(program: String, memory_bridge: Option<String>) {
    library_host::use_host(HostSettings { program: program.into(), library_folders: Vec::new(), memory_bridge: memory_bridge.map(Into::into) });
}

/// Offers LabVIEW's memory functions to the libraries loaded from now on (DT-088 §4), from the bridge library at `path`.
#[napi]
pub fn install_memory_bridge(path: String) -> napi::Result<()> {
    solder_io::install_memory_bridge(std::path::Path::new(&path)).map_err(napi::Error::from_reason)
}
