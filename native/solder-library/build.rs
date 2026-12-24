//! Compiles the CORE-MATH functions (core-math/, DT-123) into the library. For wasm32 with wasi-sdk's clang, found at
//! `WASI_SDK_PATH` or `~/.local/share/wasi-sdk`, with WASI's headers and core-math/wasm/; for the host, with the
//! host's C compiler, so the library's own tests run.

use std::path::{Path, PathBuf};

const FUNCTIONS: [&str; 20] = [
    "acos", "acosh", "asin", "asinh", "atan", "atan2", "atanh", "cos", "cosh", "exp", "expm1", "log", "log1p", "log10", "log2",
    "sin", "sinh", "tan", "tanh", "pow",
];

fn wasi_sdk() -> PathBuf {
    std::env::var_os("WASI_SDK_PATH").map(PathBuf::from).unwrap_or_else(|| {
        PathBuf::from(std::env::var_os("HOME").expect("HOME is set")).join(".local/share/wasi-sdk")
    })
}

/// LLVM's installer puts clang-cl here and, by default, not on the PATH.
const LLVM_CLANG_CL: &str = r"C:\Program Files\LLVM\bin\clang-cl.exe";

/// CORE-MATH is written for GCC and Clang (`__attribute__((noinline,cold))`), which MSVC's cl refuses, so Windows'
/// host build compiles it with clang-cl: the one named by `CC`, else LLVM's installed one, else whatever is on the PATH.
fn clang_cl() -> PathBuf {
    println!("cargo:rerun-if-env-changed=CC");
    if let Some(named) = std::env::var_os("CC") {
        return PathBuf::from(named);
    }
    let installed = PathBuf::from(LLVM_CLANG_CL);
    if installed.exists() { installed } else { PathBuf::from("clang-cl") }
}

fn main() {
    let sources = Path::new("core-math");
    println!("cargo:rerun-if-changed={}", sources.display());
    println!("cargo:rerun-if-env-changed=WASI_SDK_PATH");
    let mut build = cc::Build::new();
    for function in FUNCTIONS {
        build.file(sources.join("binary64").join(function).join(format!("{function}.c")));
    }
    build.opt_level(2).warnings(false).flag_if_supported("-Wno-ignored-pragmas");
    if std::env::var("CARGO_CFG_TARGET_ENV").as_deref() == Ok("msvc") {
        build.compiler(clang_cl());
    }
    if std::env::var("CARGO_CFG_TARGET_ARCH").as_deref() == Ok("wasm32") {
        let sdk = wasi_sdk();
        build
            .compiler(sdk.join("bin/clang"))
            .archiver(sdk.join("bin/llvm-ar"))
            .include(sources.join("wasm"))
            // WASI's headers refuse any other target; the objects are plain wasm32 all the same, and call nothing of
            // WASI (core-math/wasm/libc.c gives them the little of C's library they name).
            .flag("--target=wasm32-wasip1")
            .file(sources.join("wasm/libc.c"));
    }
    build.compile("core-math");
}
