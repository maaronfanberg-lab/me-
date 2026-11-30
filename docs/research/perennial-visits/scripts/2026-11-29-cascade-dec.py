# Independent check of the cascade numbers (visit 2026-11-29). Shares no code with engine.py.
# The cascade lies on the real axis, so everything here is real 50-digit Decimal arithmetic.
# r_n = 1/|m_n'(centre)|, and dc/dlambda at the doubling root = 1/m_n'(c_-), where m_n(c)
# is the multiplier of the period-2^n cycle and c_- solves m_n(c) = -1.
# Usage: python3 2026-11-29-cascade-dec.py nmin nmax
import sys, math
from decimal import Decimal as D, getcontext
getcontext().prec = 50
H = D(10) ** -22

def orbit0(c, P):
    z, dz = D(0), D(0)
    for _ in range(P):
        dz, z = 2 * z * dz + 1, z * z + c
    return z, dz

def centre(c, P):
    for _ in range(60):
        z, dz = orbit0(c, P)
        s = z / dz; c -= s
        if abs(s) < D(10) ** -40: return c
    raise RuntimeError("centre")

def cycle(c, P, x):
    """Periodic point near x and its multiplier, by Newton on f^P(x)-x."""
    for _ in range(60):
        z, a = x, D(1)
        for _ in range(P):
            a, z = 2 * z * a, z * z + c
        s = (z - x) / (a - 1); x -= s
        if abs(s) < D(10) ** -40: break
    z, a = x, D(1)
    for _ in range(P):
        a, z = 2 * z * a, z * z + c
    return x, a

def mprime(c, P, x):
    _, ap = cycle(c + H, P, x); _, am = cycle(c - H, P, x)
    return (ap - am) / (2 * H)

def root_minus1(c0, P):
    """Walk from the centre (multiplier 0) to multiplier -1, keeping the cycle point warm."""
    x, c = D(0), c0
    for lam in [D(-k) / 16 for k in range(1, 17)]:
        for _ in range(60):
            x, m = cycle(c, P, x)
            s = (m - lam) / mprime(c, P, x); c -= s
            if abs(s) < D(10) ** -38: break
    return c, x

guess = {1: D(-1)}
cs, rs, Ds = {}, {}, {}
nmin, nmax = int(sys.argv[1]), int(sys.argv[2])
c = D(-1); prev = D(0)
for n in range(1, nmax + 2):
    P = 2 ** n
    c = centre(c, P)
    if n >= nmin:
        r = 1 / abs(mprime(c, P, D(0)))
        rs[n] = r
        if n <= nmax:
            cr, x = root_minus1(c, P)
            Ds[n] = (r * abs(mprime(cr, P, x))).ln()
    cs[n] = c
    nxt = c + (c - prev) / D("4.6692") if n > 1 else D("-1.3107")
    prev, c = c, nxt
for n in range(nmin, nmax + 1):
    S = (4 * rs[n + 1] / rs[n]).ln() + Ds[n]
    print("n=%-2d period %-5d c=%s r=%.10e D=%+.10f S_child(n+1)=%+.10f" % (n, 2 ** n, str(cs[n])[:22], rs[n], Ds[n], S))
