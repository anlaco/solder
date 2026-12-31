# PCRE2 in Solder's runtime library

[PCRE2](https://github.com/PCRE2Project/pcre2) (BSD-3-Clause with an exemption, see `LICENCE.md`), release 10.50, unchanged: the files of its 8-bit library that compiling and matching need, with its
generic `config.h` and `pcre2.h` and its default character tables, and no JIT. Match Regular Expression is LabVIEW's with PCRE (DT-156). `../build.rs` compiles it, to wasm32 with wasi-sdk;
its memory is the module's heap (`../src/special/support.rs`).
