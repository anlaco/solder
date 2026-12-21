//! The Call Library Function Node for Node (DT-080, DT-144): `libraryRequest` takes a call's message and answers a
//! promise of the answer's, made by the same executor as wasmtime's (native/solder-io/src/library_request.rs). The call
//! is made on libuv's pool, or on the library UI thread.

use napi::bindgen_prelude::{AsyncTask, Buffer};
use napi::{Env, Task};
use napi_derive::napi;
use solder_io::{LibraryRequest, default_library_caller};

pub struct LibraryRequestTask {
    /// Taken when the task runs, once.
    request: Option<LibraryRequest>,
}

impl Task for LibraryRequestTask {
    type Output = Vec<u8>;
    type JsValue = Buffer;

    fn compute(&mut self) -> napi::Result<Vec<u8>> {
        let request = self.request.take().ok_or_else(|| napi::Error::from_reason("a library request is made once"))?;
        Ok(request.answer())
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
    default_library_caller().set_folders(folders.into_iter().map(Into::into).collect());
}

/// Offers LabVIEW's memory functions to the libraries loaded from now on (DT-088 §4), from the bridge library at `path`.
#[napi]
pub fn install_memory_bridge(path: String) -> napi::Result<()> {
    solder_io::install_memory_bridge(std::path::Path::new(&path)).map_err(napi::Error::from_reason)
}
