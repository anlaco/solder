// What xsf asks of a C and a C++ library, for a module that has neither (DT-153): the functions of <math.h> are CORE-MATH's, the same a
// diagram's own nodes call; the few it lacks, and the memory, are src/special/support.rs's.

#include <complex>
#include <cstddef>
#include <new>

extern "C" {

#define CORRECTLY_ROUNDED(name) \
    double cr_##name(double); \
    double name(double x) { return cr_##name(x); }

CORRECTLY_ROUNDED(acos)
CORRECTLY_ROUNDED(asin)
CORRECTLY_ROUNDED(asinh)
CORRECTLY_ROUNDED(atan)
CORRECTLY_ROUNDED(cos)
CORRECTLY_ROUNDED(cosh)
CORRECTLY_ROUNDED(exp)
CORRECTLY_ROUNDED(expm1)
CORRECTLY_ROUNDED(log)
CORRECTLY_ROUNDED(log1p)
CORRECTLY_ROUNDED(sin)
CORRECTLY_ROUNDED(sinh)
CORRECTLY_ROUNDED(tan)
CORRECTLY_ROUNDED(tanh)

double cr_atan2(double, double);
double atan2(double y, double x) { return cr_atan2(y, x); }
double cr_pow(double, double);
double pow(double base, double exponent) { return cr_pow(base, exponent); }
double exp2(double exponent) { return cr_pow(2.0, exponent); }

void *special_allocate(std::size_t bytes);
void special_free(void *address);
void *malloc(std::size_t bytes) { return special_allocate(bytes); }
void free(void *address) { special_free(address); }

/* The products and quotients of complex numbers, without C's recovery of infinities from a NaN, which no function here relies on. */
double _Complex __muldc3(double a, double b, double c, double d) {
    double _Complex product;
    __real__ product = a * c - b * d;
    __imag__ product = a * d + b * c;
    return product;
}

/* Smith's division, which does not overflow where the quotient fits. */
double _Complex __divdc3(double a, double b, double c, double d) {
    double _Complex quotient;
    if (__builtin_fabs(c) >= __builtin_fabs(d)) {
        const double ratio = d / c, divisor = c + d * ratio;
        __real__ quotient = (a + b * ratio) / divisor;
        __imag__ quotient = (b - a * ratio) / divisor;
    } else {
        const double ratio = c / d, divisor = c * ratio + d;
        __real__ quotient = (a * ratio + b) / divisor;
        __imag__ quotient = (b * ratio - a) / divisor;
    }
    return quotient;
}

}

const std::nothrow_t std::nothrow{};
void *operator new[](std::size_t bytes, const std::nothrow_t &) noexcept { return special_allocate(bytes); }
void operator delete[](void *address) noexcept { special_free(address); }
