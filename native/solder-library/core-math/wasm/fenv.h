/* WebAssembly rounds to nearest and keeps no exception flags, so WASI's <fenv.h> defines only FE_TONEAREST. CORE-MATH
   names the other modes and flags: they get distinct values here, and the branches that test them never run. */
#include_next <fenv.h>
#ifndef FE_DOWNWARD
#define FE_DOWNWARD 0x400
#endif
#ifndef FE_UPWARD
#define FE_UPWARD 0x800
#endif
#ifndef FE_TOWARDZERO
#define FE_TOWARDZERO 0xc00
#endif
#ifndef FE_INVALID
#define FE_INVALID 0x01
#endif
#ifndef FE_DIVBYZERO
#define FE_DIVBYZERO 0x04
#endif
#ifndef FE_OVERFLOW
#define FE_OVERFLOW 0x08
#endif
#ifndef FE_UNDERFLOW
#define FE_UNDERFLOW 0x10
#endif
#ifndef FE_INEXACT
#define FE_INEXACT 0x20
#endif
