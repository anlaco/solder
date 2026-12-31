/* The C library functions CORE-MATH names, for a module that has no C library (DT-123). The rounding mode is always to
   nearest and there are no exception flags to raise or keep; pow's report of an unexpected worst case, which its
   authors' proofs say never happens, traps instead of printing. */
#include <fenv.h>

int fegetround(void) { return FE_TONEAREST; }
int feraiseexcept(int flags) { (void)flags; return 0; }
int fegetexceptflag(fexcept_t *saved, int flags) { (void)flags; *saved = 0; return 0; }
int fesetexceptflag(const fexcept_t *saved, int flags) { (void)saved; (void)flags; return 0; }
/* atan2 holds, tests and clears the flags only to leave them as C asks: no result depends on them. */
int feholdexcept(fenv_t *saved) { (void)saved; return 0; }
int feupdateenv(const fenv_t *saved) { (void)saved; return 0; }
int fetestexcept(int flags) { (void)flags; return 0; }
int feclearexcept(int flags) { (void)flags; return 0; }
int printf(const char *format, ...) { (void)format; return 0; }
int puts(const char *text) { (void)text; return 0; }
_Noreturn void exit(int status) { (void)status; __builtin_trap(); }
