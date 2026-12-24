# CORE-MATH in Solder's runtime library

The correctly rounded binary64 functions of [CORE-MATH](https://core-math.gitlabpages.inria.fr/) (MIT, see `LICENSE`),
upstream commit `85430b3e` as vendored by the `core-math-sys` 1.4.0 crate, unchanged. Only the functions a compiled OVI
calls are here (DT-123); `atan2`, which that crate leaves out, comes from the same upstream commit (DT-151). `build.rs` compiles them to wasm32 with wasi-sdk's clang; `wasm/` holds what lets them build
without a C library: the rounding mode and exception flags WebAssembly lacks (`fenv.h`), and the few C functions
they name on paths that never run (`libc.c`).
