/* What PCRE2 asks of a C library that nothing else in the module gives (DT-156): memory is xsf/wasm/support.cpp's, and memcmp and strlen are Rust's. */
#include <stddef.h>

void *memchr(const void *bytes, int sought, size_t count) {
    const unsigned char *at = bytes;
    for (; count > 0; at++, count--) {
        if (*at == (unsigned char)sought) return (void *)at;
    }
    return NULL;
}
