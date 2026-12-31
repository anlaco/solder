# xsf in Solder's runtime library

SciPy's special functions library, [xsf](https://github.com/scipy/xsf) (BSD-3-Clause, see `LICENSE`; what it bundles, Cephes, AMOS, Faddeeva and specfun among it, in
`LICENSES_bundled.txt`), upstream commit `d3b3d44a`, unchanged. Only the headers `bridge.cpp` needs are here (DT-153).

`bridge.cpp` gives them C names for `src/special_exports.rs`. `wasm/support.cpp` is what they ask of a C++ and a C library, which a compiled OVI does not have: CORE-MATH's functions under
C's names, the arithmetic of complex numbers and the memory of the module's heap. `../build.rs` compiles both, to wasm32 with wasi-sdk.
