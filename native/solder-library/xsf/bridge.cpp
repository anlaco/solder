// The functions of xsf that Mathematics ▸ Elementary & Special Functions uses (DT-153), under C names. Nothing is decided here: where a
// function has no value, and what it gives there, is src/special_exports.rs's.

#include "xsf/cephes/beta.h"
#include "xsf/cephes/ellie.h"
#include "xsf/cephes/ellik.h"
#include "xsf/cephes/ellpe.h"
#include "xsf/cephes/ellpj.h"
#include "xsf/cephes/ellpk.h"
#include "xsf/cephes/erfinv.h"
#include "xsf/cephes/expn.h"
#include "xsf/cephes/fresnl.h"
#include "xsf/cephes/igam.h"
#include "xsf/cephes/incbet.h"
#include "xsf/cephes/shichi.h"
#include "xsf/cephes/spence.h"
#include "xsf/cephes/struve.h"
#include "xsf/cpu/airy.h"
#include "xsf/cpu/bessel.h"
#include "xsf/cpu/sph_bessel.h"
#include "xsf/digamma.h"
#include "xsf/faddeeva.h"
#include "xsf/hyp2f1.h"
#include "xsf/sici.h"

extern "C" {

double xsf_bessel_j(double order, double x) { return xsf::cyl_bessel_j(order, x); }
double xsf_bessel_y(double order, double x) { return xsf::cyl_bessel_y(order, x); }
double xsf_bessel_i(double order, double x) { return xsf::cyl_bessel_i(order, x); }
double xsf_bessel_k(double order, double x) { return xsf::cyl_bessel_k(order, x); }
double xsf_spherical_j(int order, double x) { return xsf::sph_bessel_j(static_cast<long>(order), x); }
double xsf_spherical_y(int order, double x) { return xsf::sph_bessel_y(static_cast<long>(order), x); }
double xsf_struve_h(double order, double x) { return xsf::cephes::struve_h(order, x); }
double xsf_exponential_integral(int order, double x) { return xsf::cephes::expn(order, x); }
double xsf_gamma(double x) { return xsf::cephes::Gamma(x); }
double xsf_log_gamma(double x) { return xsf::cephes::lgam(x); }
double xsf_stirling(double x) { return xsf::cephes::detail::stirf(x); }
double xsf_digamma(double x) { return xsf::digamma(x); }
double xsf_dilogarithm(double x) { return xsf::cephes::spence(x); }
double xsf_erf(double x) { return xsf::cephes::erf(x); }
double xsf_erfc(double x) { return xsf::cephes::erfc(x); }
double xsf_scaled_erfc(double x) { return Faddeeva::erfcx(x); }
double xsf_inverse_erf(double x) { return xsf::cephes::erfinv(x); }
double xsf_inverse_erfc(double x) { return xsf::cephes::erfcinv(x); }
double xsf_dawson(double x) { return Faddeeva::Dawson(x); }
double xsf_gamma_lower(double a, double x) { return xsf::cephes::igam(a, x); }
double xsf_gamma_upper(double a, double x) { return xsf::cephes::igamc(a, x); }
double xsf_beta(double a, double b) { return xsf::cephes::beta(a, b); }
double xsf_incomplete_beta(double a, double b, double x) { return xsf::cephes::incbet(a, b, x); }
double xsf_gauss(double a, double b, double c, double x) { return xsf::hyp2f1(a, b, c, std::complex<double>(x, 0.0)).real(); }
double xsf_elliptic_k(double m) { return xsf::cephes::ellpk(1.0 - m); }
double xsf_elliptic_e(double m) { return xsf::cephes::ellpe(m); }
double xsf_elliptic_f(double amplitude, double m) { return xsf::cephes::ellik(amplitude, m); }
double xsf_elliptic_e_incomplete(double amplitude, double m) { return xsf::cephes::ellie(amplitude, m); }

void xsf_airy(double x, double &ai, double &bi) {
    double ai_derivative, bi_derivative;
    xsf::airy(x, ai, ai_derivative, bi, bi_derivative);
}

void xsf_sine_cosine_integrals(double x, double &sine, double &cosine) { xsf::sici(x, sine, cosine); }
void xsf_hyperbolic_integrals(double x, double &sine, double &cosine) { xsf::shichi(x, sine, cosine); }
void xsf_fresnel(double x, double &sine, double &cosine) { xsf::cephes::fresnl(x, &sine, &cosine); }
void xsf_jacobi(double x, double m, double &sn, double &cn, double &dn, double &phi) { xsf::cephes::ellpj(x, m, &sn, &cn, &dn, &phi); }

}
