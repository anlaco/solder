//! The folder of a built application (DT-145 §6): `application.json` says what is in it and what the Run starts from,
//! `application.wasm` is the OVI. It is written by application/build/application-files.ts.

use std::collections::BTreeMap;
use std::fmt::Write;
use std::fs;
use std::path::Path;

use serde::Deserialize;
use sha2::{Digest, Sha256};
use solder_engine::run_host::{GlobalItem, RunStart};

/// The version of the folder's form this program reads; it refuses any other.
const FORMAT: u32 = 1;
const MANIFEST: &str = "application.json";
const MODULE: &str = "application.wasm";

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Manifest {
    format: u32,
    host_contract: u32,
    /// The SHA-256 of the application's own files, by their path in the folder. Solder's programs are not among them: they
    /// may be replaced by newer ones (DT-145 §5), and the manifest only says which it was built with.
    files: BTreeMap<String, String>,
    start: Start,
}

/// [`RunStart`] as the builder writes it; bytes are hexadecimal.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Start {
    memory_pages: u32,
    maximum_pages: u32,
    outbox_cell: u32,
    inbox_cell: u32,
    words_before: Vec<(u32, i32)>,
    control_values: String,
    indicator_values: String,
    words_after: Vec<(u32, i32)>,
    strings: Vec<(u32, String)>,
    globals: Vec<Global>,
    clump_counts: Vec<u32>,
}

#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Global {
    global: String,
    signature: String,
    slot_cell: u32,
}

/// An application read and checked: its module and what its Run starts from.
pub struct Application {
    pub module: Vec<u8>,
    pub start: RunStart,
}

impl Application {
    /// Reads the application in `folder`; what is wrong with it, said to whoever installed it.
    pub fn read(folder: &Path) -> Result<Application, String> {
        let text = fs::read_to_string(folder.join(MANIFEST)).map_err(|error| format!("{MANIFEST} cannot be read: {error}"))?;
        // The version is looked at first: a newer form may have anything else in it.
        let version: serde_json::Value = serde_json::from_str(&text).map_err(|error| format!("{MANIFEST} is not valid: {error}"))?;
        if version["format"] != FORMAT {
            return Err(format!("{MANIFEST} has form {}, and this program reads form {FORMAT}", version["format"]));
        }
        let manifest: Manifest = serde_json::from_value(version).map_err(|error| format!("{MANIFEST} is not valid: {error}"))?;
        debug_assert_eq!(manifest.format, FORMAT);
        if !(solder_engine::OLDEST_HOST_CONTRACT..=solder_engine::HOST_CONTRACT_VERSION).contains(&manifest.host_contract) {
            return Err(format!("the application was compiled for host contract {}, and this program answers contracts {} to {}", manifest.host_contract, solder_engine::OLDEST_HOST_CONTRACT, solder_engine::HOST_CONTRACT_VERSION));
        }
        check_files(folder, &manifest.files)?;
        let module = fs::read(folder.join(MODULE)).map_err(|error| format!("{MODULE} cannot be read: {error}"))?;
        Ok(Application { module, start: run_start(manifest.start)? })
    }
}

/// Every file is what the builder wrote. It finds a damaged or incomplete copy; it does not stop whoever can also change
/// the manifest, which takes a signature.
fn check_files(folder: &Path, files: &BTreeMap<String, String>) -> Result<(), String> {
    if !files.contains_key(MODULE) {
        return Err(format!("{MANIFEST} does not name {MODULE}"));
    }
    for (name, expected) in files {
        let bytes = fs::read(folder.join(name)).map_err(|error| format!("{name} cannot be read: {error}"))?;
        if hexadecimal(&Sha256::digest(&bytes)) != *expected {
            return Err(format!("{name} is not the file the application was built with"));
        }
    }
    Ok(())
}

pub fn hexadecimal(bytes: &[u8]) -> String {
    bytes.iter().fold(String::new(), |mut text, byte| {
        write!(text, "{byte:02x}").expect("writing to a string does not fail");
        text
    })
}

pub fn bytes_of(hexadecimal: &str) -> Result<Vec<u8>, String> {
    let digits = hexadecimal.as_bytes();
    if digits.len() % 2 != 0 || !digits.iter().all(u8::is_ascii_hexdigit) {
        return Err(format!("{MANIFEST} has bytes that are not hexadecimal"));
    }
    let digit = |byte: u8| (byte as char).to_digit(16).expect("checked above") as u8;
    Ok(digits.chunks_exact(2).map(|pair| digit(pair[0]) << 4 | digit(pair[1])).collect())
}

fn run_start(start: Start) -> Result<RunStart, String> {
    Ok(RunStart {
        memory_pages: start.memory_pages,
        maximum_pages: start.maximum_pages,
        outbox_cell: start.outbox_cell,
        inbox_cell: start.inbox_cell,
        words_before: start.words_before,
        control_values: bytes_of(&start.control_values)?,
        indicator_values: bytes_of(&start.indicator_values)?,
        words_after: start.words_after,
        strings: start.strings.into_iter().map(|(cell, bytes)| Ok((cell, bytes_of(&bytes)?))).collect::<Result<_, String>>()?,
        globals: start.globals.into_iter().map(|item| GlobalItem { global: item.global, signature: item.signature, slot_cell: item.slot_cell }).collect(),
        clump_counts: start.clump_counts,
        threads: std::thread::available_parallelism().map_or(1, |threads| threads.get() as u32),
        windows_paths: cfg!(windows),
        // The screen says the system's when it opens.
        decimal_separator: '.' as u32,
        ..RunStart::default()
    })
}
